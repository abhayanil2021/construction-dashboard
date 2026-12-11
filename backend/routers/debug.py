    verify_admin_role(request)
    verify_admin_role(request)
    verify_admin_role(request)
    verify_admin_role(request)
import sqlite3
from fastapi import APIRouter, Request

from core.config import DATABASE_PATH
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
