import os
import shutil
import sqlite3
from fastapi import APIRouter, HTTPException, Request

from core.config import BASE_DIR, DATABASE_PATH, UPLOAD_FOLDER
from core.security import verify_admin_role

router = APIRouter()


@router.post("/admin/reset-company-data")
def reset_company_data(request: Request):
    verify_admin_role(request)

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    deleted_rows = {}

    try:
        # Keep login accounts intact, but clear every other application table.
        # Disable FK enforcement for this connection so legacy tables without
        # consistent cascade rules can still be cleared in one transaction.
        cursor.execute("PRAGMA foreign_keys = OFF")
        cursor.execute("BEGIN IMMEDIATE")

        cursor.execute(
            """
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
              AND name <> 'users'
            ORDER BY name
            """
        )
        tables_to_clear = [row["name"] for row in cursor.fetchall()]

        for table_name in tables_to_clear:
            # Table names come only from sqlite_master, not from user input.
            cursor.execute(f'DELETE FROM "{table_name.replace(chr(34), chr(34) + chr(34))}"')
            deleted_rows[table_name] = cursor.rowcount

        cursor.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'"
        )
        if tables_to_clear and cursor.fetchone():
            placeholders = ",".join("?" for _ in tables_to_clear)
            cursor.execute(
                f"""
                DELETE FROM sqlite_sequence
                WHERE name IN ({placeholders})
                """,
                tables_to_clear,
            )

        conn.commit()

    except Exception as error:
        conn.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Company data reset failed. No database changes were committed: {error}",
        )

    finally:
        conn.close()

    # Remove company uploads and generated exports after the database commit.
    # Preserve the upload directory itself so the application can keep using it.
    cleanup_paths = {
        os.path.join(UPLOAD_FOLDER, "boq"),
        os.path.join(UPLOAD_FOLDER, "work_orders"),
        os.path.join(BASE_DIR, "uploads", "work_orders"),
        os.path.join(BASE_DIR, "generated_excels"),
    }

    cleanup_errors = []
    for path in cleanup_paths:
        try:
            if os.path.isdir(path):
                shutil.rmtree(path)
            elif os.path.isfile(path):
                os.remove(path)
        except OSError as error:
            cleanup_errors.append(f"{path}: {error}")

    try:
        os.makedirs(UPLOAD_FOLDER, exist_ok=True)
    except OSError as error:
        cleanup_errors.append(f"{UPLOAD_FOLDER}: {error}")

    total_deleted = sum(max(count, 0) for count in deleted_rows.values())
    result = {
        "message": (
            "Company data reset completed. All application data tables were "
            "cleared except user login accounts."
        ),
        "preserved": ["users (admin and staff login accounts)"],
        "cleared_tables": tables_to_clear,
        "deleted_rows": deleted_rows,
        "total_deleted_rows": total_deleted,
        "uploaded_files_and_exports_cleared": not cleanup_errors,
    }

    if cleanup_errors:
        result["warning"] = (
            "Database data was reset, but some uploaded files or generated "
            "exports could not be removed."
        )
        result["cleanup_errors"] = cleanup_errors

    return result
