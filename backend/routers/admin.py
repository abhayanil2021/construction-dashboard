import os
import shutil
import sqlite3
from fastapi import APIRouter, HTTPException, Request

from core.config import DATABASE_PATH, UPLOAD_FOLDER
from core.security import verify_admin_role

router = APIRouter()

@router.post("/admin/reset-company-data")
def reset_company_data(request: Request):
    verify_admin_role(request)
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    def table_exists(table_name):
        cursor.execute(
            """
            SELECT 1
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
            """,
            (table_name,),
        )
        return cursor.fetchone() is not None

    try:
        allocations = []

        if table_exists("generated_work_order_materials"):
            cursor.execute(
                """
                SELECT
                    material_id,
                    SUM(quantity) AS total_allocated
                FROM generated_work_order_materials
                GROUP BY material_id
                """
            )
            allocations = cursor.fetchall()

        if table_exists("materials"):
            for allocation in allocations:
                cursor.execute(
                    """
                    UPDATE materials
                    SET quantity = quantity + ?
                    WHERE id = ?
                    """,
                    (
                        allocation["total_allocated"] or 0,
                        allocation["material_id"],
                    ),
                )

        tables_to_clear = [
            "generated_work_area_progress",
            "generated_material_consumption",
            "generated_work_order_materials",
            "generated_work_order_items",
            "generated_work_orders",
            "material_consumption",
            "work_order_items",
            "work_orders",
            "project_master",
        ]

        for table_name in tables_to_clear:
            if table_exists(table_name):
                cursor.execute(f"DELETE FROM {table_name}")

        if table_exists("sqlite_sequence"):
            sequence_tables = [
                table_name
                for table_name in tables_to_clear
                if table_exists(table_name)
            ]

            if sequence_tables:
                placeholders = ",".join(
                    "?" for _ in sequence_tables
                )

                cursor.execute(
                    f"""
                    DELETE FROM sqlite_sequence
                    WHERE name IN ({placeholders})
                    """,
                    sequence_tables,
                )

        conn.commit()

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:
        conn.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Reset failed: {str(e)}",
        )

    finally:
        conn.close()

    boq_folder = os.path.join(UPLOAD_FOLDER, "boq")

    try:
        if os.path.exists(boq_folder):
            shutil.rmtree(boq_folder)

        os.makedirs(boq_folder, exist_ok=True)

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=(
                "Database reset completed, but BOQ file cleanup failed: "
                f"{str(e)}"
            ),
        )

    return {
        "message": (
            "Company data reset successfully. "
            "Material quantities have been restored."
        )
    }
