from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Request
import sqlite3
import bcrypt
import jwt
import secrets
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
import pdfplumber
import re
import os
import time
import logging
import pandas as pd
import numpy as np
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment
from datetime import datetime, timedelta
from fastapi.responses import FileResponse, Response
import shutil

from core.config import (
    BASE_DIR,
    DATABASE_PATH,
    SITE_ATTENDANCE_JWT_SECRET,
    UPLOAD_FOLDER,
    logger,
)
from core.database import init_db
from core.security import verify_site_attendance_role
from schemas.auth import LoginRequest
from schemas.material import (
    MaterialAllocation,
    MaterialConsumptionRequest,
    MaterialCreate,
    MaterialUpdate,
)
from schemas.project import ProjectRequest
from schemas.ra_bill import RABillItemUpdate, RABillRequest, UpdateRABillRequest
from schemas.work_order import (
    ApproveWorkOrderRequest,
    GeneratedWorkOrderItem,
    GeneratedWorkOrderMaterial,
    GenerateWorkOrderRequest,
    RejectWorkOrderRequest,
    SiteEngineerMaterialAllocationRequest,
)
from services.boq_parser import (
    _boq_choose_primary_sheet,
    _boq_list_files,
    _boq_make_xls_readable,
    _boq_parse_dataframe,
    _boq_project_folder,
    _boq_read_excel,
    _boq_safe_filename,
)
from services.pdf_parser import ordinal
from routers import auth as auth_router
from routers import admin as admin_router
from routers import projects as projects_router
from routers import boq as boq_router
from routers import pdf as pdf_router
from routers import work_orders as work_orders_router
from routers import generated_work_orders as generated_work_orders_router
from routers import site_engineer as site_engineer_router
from routers import materials as materials_router

init_db()

app = FastAPI()


@app.middleware("http")
async def log_slow_requests(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000
    if elapsed_ms >= 1500:
        logger.warning(
            "Slow API request: method=%s path=%s status=%s duration_ms=%.0f",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )
    response.headers["X-Response-Time-ms"] = f"{elapsed_ms:.0f}"
    return response

@app.get("/health")
def health_check():
    return {"status": "ok"}

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://localhost:5176",
        "https://construction-dashboard-ashy.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)




@app.get("/debug/approved-work-orders")
def debug_approved_work_orders():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            project_id,
            contractor_name,
            status,
            created_at,
            approved_at
        FROM generated_work_orders
        ORDER BY id DESC
    """)

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]
@app.get("/debug/work-order-items")
def debug_work_order_items():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            gwo.id AS work_order_id,
            gwo.project_id,
            gwo.contractor_name,
            gwo.status,
            gwo.approved_at,
            COUNT(gwi.id) AS item_count
        FROM generated_work_orders gwo
        LEFT JOIN generated_work_order_items gwi
            ON gwi.generated_work_order_id = gwo.id
        WHERE gwo.status = 'Approved'
        GROUP BY gwo.id
        ORDER BY gwo.id DESC
    """)

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]
@app.get("/debug/excel-records")
def debug_excel_records(
    project_id: str,
    from_date: str,
    to_date: str
):
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            project_id,
            contractor_name,
            status,
            created_at,
            approved_at
        FROM generated_work_orders
        ORDER BY id DESC
    """)

    rows = cursor.fetchall()

    conn.close()

    return {
        "database_path": DATABASE_PATH,
        "requested_project": project_id,
        "requested_from_date": from_date,
        "requested_to_date": to_date,
        "total_records": len(rows),
        "records": [dict(row) for row in rows]
    }
@app.get("/debug/project-records-check")
def project_records_check():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            project_id,
            contractor_name,
            status,
            created_at,
            approved_at
        FROM generated_work_orders
        ORDER BY id DESC
    """)

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]
@app.get("/debug/projects")
def debug_projects():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            project_id,
            project_name,
            location
        FROM project_master
        ORDER BY project_id
    """)

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]

@app.get("/")
def home():
    return {"message": "THIS IS MY EDITED BACKEND"}










@app.post("/ra-bills")
def create_ra_bill(data: RABillRequest):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    cursor.execute(
        "SELECT id FROM work_orders WHERE id=?",
        (data.work_order_id,)
    )

    if cursor.fetchone() is None:
        conn.close()
        raise HTTPException(
            status_code=404,
            detail="Work Order not found"
        )

    cursor.execute(
        "SELECT id FROM ra_bills WHERE bill_number=?",
        (data.bill_number,)
    )

    if cursor.fetchone():
        conn.close()
        raise HTTPException(
            status_code=400,
            detail="Bill Number already exists"
        )

    cursor.execute("""
        INSERT INTO ra_bills(
            work_order_id,
            bill_number,
            bill_date,
            status,
            total_amount,
            remarks
        )
        VALUES (?,?,?,?,?,?)
    """, (
        data.work_order_id,
        data.bill_number,
        data.bill_date,
        "Draft",
        0,
        data.remarks
    ))

    ra_bill_id = cursor.lastrowid

    cursor.execute("""
        SELECT
            id,
            qty,
            rate
        FROM work_order_items
        WHERE work_order_id=?
    """, (data.work_order_id,))

    work_order_items = cursor.fetchall()

    for item in work_order_items:

        work_order_item_id = item[0]
        work_order_qty = item[1]
        rate = item[2]

        cursor.execute("""
            SELECT cumulative_qty
            FROM ra_bill_items

            JOIN ra_bills
            ON ra_bill_items.ra_bill_id = ra_bills.id

            WHERE
                ra_bills.work_order_id=?
                AND
                ra_bill_items.work_order_item_id=?

            ORDER BY ra_bills.id DESC

            LIMIT 1
        """, (
            data.work_order_id,
            work_order_item_id
        ))

        previous = cursor.fetchone()

        if previous:
            previous_qty = previous[0]
        else:
            previous_qty = 0

        cumulative_qty = previous_qty
        balance_qty = work_order_qty - previous_qty

        cursor.execute("""
            INSERT INTO ra_bill_items(
                ra_bill_id,
                work_order_item_id,
                previous_qty,
                current_qty,
                cumulative_qty,
                balance_qty,
                rate,
                amount
            )
            VALUES(?,?,?,?,?,?,?,?)
        """, (
            ra_bill_id,
            work_order_item_id,
            previous_qty,
            0,
            cumulative_qty,
            balance_qty,
            rate,
            0
        ))

    conn.commit()
    conn.close()

    return {
        "message": "RA Bill Created",
        "ra_bill_id": ra_bill_id
    }
@app.delete("/ra-bill/{ra_bill_id}")
def delete_ra_bill(ra_bill_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        DELETE FROM ra_bill_items
        WHERE ra_bill_id=?
    """, (ra_bill_id,))

    cursor.execute("""
        DELETE FROM ra_bills
        WHERE id=?
    """, (ra_bill_id,))

    conn.commit()
    conn.close()

    return {
        "message": "Running Bill deleted successfully"
    }
@app.get("/ra-bills/{work_order_id}")
def get_ra_bills(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row

    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            bill_number,
            bill_date,
            status,
            total_amount,
            remarks
        FROM ra_bills
        WHERE work_order_id = ?
        ORDER BY id DESC
    """, (work_order_id,))

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]
@app.get("/ra-bill/{ra_bill_id}")
def get_ra_bill(ra_bill_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row

    cursor = conn.cursor()

    cursor.execute("""
        SELECT *
        FROM ra_bills
        WHERE id=?
    """, (ra_bill_id,))

    header = cursor.fetchone()

    if header is None:
        conn.close()

        raise HTTPException(
            status_code=404,
            detail="RA Bill not found"
        )
    cursor.execute("""
        SELECT

            ra_bill_items.id,

    ra_bill_items.work_order_item_id,

    work_order_items.sl_no,
work_order_items.task_name,

            work_order_items.qty AS work_order_qty,

            ra_bill_items.previous_qty,

            ra_bill_items.current_qty,

            ra_bill_items.cumulative_qty,

            ra_bill_items.balance_qty,

            ra_bill_items.rate,

            ra_bill_items.amount

        FROM ra_bill_items

        JOIN work_order_items

        ON ra_bill_items.work_order_item_id = work_order_items.id

        WHERE ra_bill_items.ra_bill_id = ?

        ORDER BY work_order_items.sl_no

    """, (ra_bill_id,))
    items = cursor.fetchall()

    conn.close()

    return {

        "header": dict(header),

        "items": [dict(item) for item in items]

    }
@app.put("/ra-bill/{ra_bill_id}")
def update_ra_bill(ra_bill_id: int, data: UpdateRABillRequest):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    total_amount = 0

    for item in data.items:

        cursor.execute("""
            UPDATE ra_bill_items
            SET
                current_qty=?,
                cumulative_qty=?,
                balance_qty=?,
                amount=?
            WHERE id=?
        """, (
            item.current_qty,
            item.cumulative_qty,
            item.balance_qty,
            item.amount,
            item.id
        ))

        total_amount += item.amount

    cursor.execute("""
    UPDATE ra_bills
    SET
        total_amount=?,
        status=?
    WHERE id=?
""",    (
    total_amount,
    "Submitted",
    ra_bill_id
    ))

    conn.commit()
    conn.close()

    return {
        "message": "Running Bill updated successfully"
    }








@app.get("/debug/routes")
def debug_registered_routes():
    """Temporary helper to verify which routes this app has registered."""
    all_routes = []
    for route in app.routes:
        if hasattr(route, "path"):
            all_routes.append(route)
        elif hasattr(route, "original_router"):
            all_routes.extend(r for r in route.original_router.routes if hasattr(r, "path"))
    routes = [
        {
            "path": route.path,
            "methods": sorted(getattr(route, "methods", []) or []),
        }
        for route in all_routes
    ]
    return sorted(routes, key=lambda item: (item["path"], item["methods"]))




@app.post("/site-attendance/submit")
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

@app.get("/site-attendance")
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

@app.delete("/site-attendance/{photo_id}")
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


@app.get("/site-attendance/photo/{photo_id}")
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

app.include_router(auth_router.router)
app.include_router(admin_router.router)
app.include_router(projects_router.router)
app.include_router(boq_router.router)
app.include_router(pdf_router.router)
app.include_router(work_orders_router.router)
app.include_router(generated_work_orders_router.router)
app.include_router(site_engineer_router.router)
app.include_router(materials_router.router)
