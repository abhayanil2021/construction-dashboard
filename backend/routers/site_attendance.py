from datetime import datetime
import sqlite3
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response

from core.config import DATABASE_PATH
from core.security import verify_site_attendance_role

router = APIRouter()

@router.post("/site-attendance/submit")
async def submit_site_attendance(
    request: Request,
    attendance_date: str = Form(...),
    slot: str = Form(...),
    engineer_name: str = Form(""),
    taken_at: str = Form(...),
    photo: UploadFile = File(...)
):
    claims = verify_site_attendance_role(request, "site_engineer")
    if slot not in ("morning", "evening"):
        raise HTTPException(status_code=400, detail="Choose the morning or evening slot.")

    try:
        datetime.strptime(attendance_date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Attendance date must use YYYY-MM-DD.")

    content_type = (photo.content_type or "").lower().split(";", 1)[0].strip()
    allowed_types = {"image/jpeg", "image/png", "image/webp"}
    if content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Please upload a JPG, PNG, or WebP photo.")

    image_bytes = await photo.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="The selected photo is empty.")
    if len(image_bytes) > 12 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Photo must be 12 MB or smaller.")

    image_signatures = {
        "image/jpeg": image_bytes.startswith(b"\\xff\\xd8\\xff"),
        "image/png": image_bytes.startswith(b"\\x89PNG\\r\\n\\x1a\\n"),
        "image/webp": (
            len(image_bytes) >= 12
            and image_bytes.startswith(b"RIFF")
            and image_bytes[8:12] == b"WEBP"
        ),
    }
    if not image_signatures.get(content_type, False):
        raise HTTPException(status_code=400, detail="The file content does not match a supported photo format (JPG, PNG, or WebP).")

    conn = sqlite3.connect(DATABASE_PATH)
    try:
        conn.execute("""
            INSERT INTO site_attendance (
                attendance_date, slot, engineer_name, taken_at,
                photo_data, content_type
            )
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(attendance_date, slot) DO UPDATE SET
                engineer_name = excluded.engineer_name,
                taken_at = excluded.taken_at,
                photo_data = excluded.photo_data,
                content_type = excluded.content_type,
                created_at = CURRENT_TIMESTAMP
        """, (
            attendance_date,
            slot,
            str(claims.get("name") or "Site Engineer")[:120],
            taken_at,
            sqlite3.Binary(image_bytes),
            content_type
        ))
        conn.commit()
        row = conn.execute(
            "SELECT id FROM site_attendance WHERE attendance_date = ? AND slot = ?",
            (attendance_date, slot)
        ).fetchone()
        return {
            "success": True,
            "message": "Attendance photo uploaded to the office dashboard.",
            "id": row[0],
            "attendance_date": attendance_date,
            "slot": slot
        }
    except sqlite3.Error as error:
        conn.rollback()
        raise HTTPException(status_code=500, detail="Could not save the attendance photo.")
    finally:
        conn.close()

@router.get("/site-attendance")
def get_site_attendance(request: Request):
    verify_site_attendance_role(request, "office_staff")
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute("""
            SELECT id, attendance_date, slot, engineer_name, taken_at, created_at
            FROM site_attendance
            ORDER BY attendance_date DESC, slot
        """).fetchall()
        return [dict(row) for row in rows]
    except sqlite3.Error:
        raise HTTPException(status_code=500, detail="Could not load site attendance.")
    finally:
        conn.close()

@router.delete("/site-attendance/{photo_id}")
def delete_site_attendance_photo(photo_id: int, request: Request):
    verify_site_attendance_role(request, "office_staff")
    conn = sqlite3.connect(DATABASE_PATH)
    try:
        cursor = conn.execute("DELETE FROM site_attendance WHERE id = ?", (photo_id,))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Attendance photo not found.")
        return {"success": True, "message": "Attendance photo deleted. The engineer can submit this slot again."}
    except sqlite3.Error:
        conn.rollback()
        raise HTTPException(status_code=500, detail="Could not delete the attendance photo.")
    finally:
        conn.close()


@router.get("/site-attendance/photo/{photo_id}")
def get_site_attendance_photo(photo_id: int, request: Request):
    verify_site_attendance_role(request, "office_staff")
    conn = sqlite3.connect(DATABASE_PATH)
    try:
        row = conn.execute(
            "SELECT photo_data, content_type FROM site_attendance WHERE id = ?",
            (photo_id,)
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Attendance photo not found.")
        return Response(
            content=row[0],
            media_type=row[1],
            headers={"Cache-Control": "private, no-store"}
        )
    finally:
        conn.close()
