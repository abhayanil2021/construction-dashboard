import os
import sqlite3
from fastapi import APIRouter, Request

from core.config import DATABASE_PATH, UPLOAD_FOLDER
from core.security import verify_admin_role

router = APIRouter()

@router.get("/debug/approved-work-orders")
def debug_approved_work_orders(request: Request):
    verify_admin_role(request)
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
@router.get("/debug/work-order-items")
def debug_work_order_items(request: Request):
    verify_admin_role(request)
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
@router.get("/debug/excel-records")
def debug_excel_records(
    project_id: str,
    from_date: str,
    to_date: str,
    request: Request,
):
    verify_admin_role(request)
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
@router.get("/debug/project-records-check")
def project_records_check(request: Request):
    verify_admin_role(request)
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
@router.get("/debug/projects")
def debug_projects(request: Request):
    verify_admin_role(request)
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



@router.get("/admin/diagnostics/database-storage")
def admin_database_storage_diagnostics(request: Request):
    verify_admin_role(request)

    database_path = os.path.abspath(DATABASE_PATH)
    upload_folder = os.path.abspath(UPLOAD_FOLDER)
    database_exists = os.path.isfile(database_path)
    database_size_bytes = (
        os.path.getsize(database_path) if database_exists else 0
    )

    table_counts = {}
    database_error = None

    if database_exists:
        try:
            conn = sqlite3.connect(
                f"file:{database_path}?mode=ro",
                uri=True,
                timeout=10,
            )
            try:
                cursor = conn.cursor()
                cursor.execute("""
                    SELECT name
                    FROM sqlite_master
                    WHERE type = 'table'
                      AND name NOT LIKE 'sqlite_%'
                    ORDER BY name
                """)
                table_names = [row[0] for row in cursor.fetchall()]

                for table_name in table_names:
                    safe_table_name = table_name.replace('"', '""')
                    cursor.execute(
                        f'SELECT COUNT(*) FROM "{safe_table_name}"'
                    )
                    table_counts[table_name] = cursor.fetchone()[0]
            finally:
                conn.close()
        except sqlite3.Error as exc:
            database_error = str(exc)

    disk_mount_path = os.getenv("RENDER_DISK_PATH")
    if not disk_mount_path:
        disk_mount_path = "/var/data" if os.path.isdir("/var/data") else None

    database_on_detected_mount = False
    uploads_on_detected_mount = False

    if disk_mount_path:
        mount_path = os.path.abspath(disk_mount_path)
        try:
            database_on_detected_mount = (
                os.path.commonpath([database_path, mount_path]) == mount_path
            )
            uploads_on_detected_mount = (
                os.path.commonpath([upload_folder, mount_path]) == mount_path
            )
        except ValueError:
            pass

    return {
        "database": {
            "path": database_path,
            "exists": database_exists,
            "size_bytes": database_size_bytes,
            "size_mb": round(database_size_bytes / (1024 * 1024), 2),
            "error": database_error,
        },
        "uploads": {
            "path": upload_folder,
            "exists": os.path.isdir(upload_folder),
        },
        "render": {
            "is_render": bool(os.getenv("RENDER")),
            "detected_disk_mount_path": disk_mount_path,
            "database_inside_detected_disk_mount": database_on_detected_mount,
            "uploads_inside_detected_disk_mount": uploads_on_detected_mount,
            "note": (
                "A path inside a mount directory is only an indicator. "
                "Confirm that the persistent disk is attached to this service "
                "in the Render dashboard."
            ),
        },
        "table_counts": table_counts,
    }
