from datetime import datetime
import os
import re
import sqlite3
import pdfplumber
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font

from core.config import BASE_DIR, DATABASE_PATH, logger

router = APIRouter()

@router.get("/work-records/{project_id}/download")
def download_work_records(
    project_id: str,
    from_date: str,
    to_date: str
):

    try:
        start_date = datetime.strptime(
            from_date, "%Y-%m-%d"
        ).date()

        end_date = datetime.strptime(
            to_date, "%Y-%m-%d"
        ).date()

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Dates must be in YYYY-MM-DD format"
        )

    if start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="From Date cannot be after To Date"
        )

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:

        cursor.execute("""
            SELECT
                project_id,
                project_name,
                location
            FROM project_master
            WHERE project_id = ?
        """, (project_id,))

        project = cursor.fetchone()

        if not project:
            raise HTTPException(
                status_code=404,
                detail="Project not found"
            )

        cursor.execute("""
            SELECT
                gwo.id AS work_order_id,
                gwo.project_id,
                gwo.contractor_name,
                gwo.skilled_workers,
                gwo.unskilled_workers,
                gwo.semi_skilled_workers,
                gwo.start_date,
                gwo.end_date,

                gwi.id AS item_id,
                gwi.sl_no,
                gwi.description,
                gwi.unit,
                gwi.quantity AS boq_quantity,

                p.id AS progress_id,
                p.entry_date AS progress_date,
                p.area_covered AS quantity_completed,
                p.remarks AS boq_remark

            FROM generated_work_orders gwo

            JOIN generated_work_order_items gwi
                ON gwi.generated_work_order_id = gwo.id

            LEFT JOIN generated_work_area_progress p
                ON p.generated_work_order_id = gwo.id
                AND p.generated_work_order_item_id = gwi.id
                AND date(p.entry_date) BETWEEN ? AND ?

            WHERE gwo.project_id = ?
                AND gwo.status = 'Approved'
                AND date(gwo.start_date) <= ?
                AND date(gwo.end_date) >= ?

            ORDER BY
                date(gwo.start_date),
                gwo.id,
                gwi.id,
                date(p.entry_date),
                p.id
        """, (
            from_date,
            to_date,
            project_id,
            to_date,
            from_date
        ))

        records = cursor.fetchall()

        if not records:
            raise HTTPException(
                status_code=404,
                detail=(
                    "No approved work records found "
                    "for the selected project and date range."
                )
            )

        excel_folder = os.path.join(
            BASE_DIR,
            "generated_excels"
        )

        os.makedirs(
            excel_folder,
            exist_ok=True
        )

        safe_project_name = "".join(
            character
            if character.isalnum()
            or character in (" ", "-", "_")
            else "_"
            for character in str(project["project_name"])
        ).strip()

        if not safe_project_name:
            safe_project_name = project_id

        filename = (
            f"{safe_project_name}_"
            f"{from_date}_to_{to_date}_"
            f"Work_Records.xlsx"
        )

        excel_path = os.path.join(
            excel_folder,
            filename
        )

        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Work Records"

        headers = [
            "BOQ NO.",
            "DATE RANGE",
            "SITE",
            "CONTRACTOR NAME",
            "TYPE OF WORK",
            "SKILLED",
            "UNSKILLED",
            "SEMI-SKILLED",
            "BOQ QUANTITY",
            "PROGRESS DATE",
            "QUANTITY COMPLETED",
            "REMARK"
        ]

        sheet.append(headers)

        for cell in sheet[1]:
            cell.font = Font(bold=True)
            cell.alignment = Alignment(
                horizontal="center",
                vertical="center",
                wrap_text=True
            )

        column_widths = {
            "A": 12,
            "B": 24,
            "C": 25,
            "D": 25,
            "E": 50,
            "F": 12,
            "G": 12,
            "H": 18,
            "I": 20,
            "J": 18,
            "K": 24,
            "L": 45
        }

        for column, width in column_widths.items():
            sheet.column_dimensions[column].width = width

        def format_quantity(value, unit=""):
            if value is None or value == "":
                return ""

            number = float(value)

            if number.is_integer():
                number_text = str(int(number))
            else:
                number_text = f"{number:.2f}".rstrip("0").rstrip(".")

            unit = str(unit or "").strip()

            return f"{number_text} {unit}".strip()

        site = (
            project["location"]
            or project["project_name"]
            or project_id
        )

        for record in records:
            boq_no = str(
                record["sl_no"] or "BOQ"
            ).strip()

            def format_date(value):
                if not value:
                    return ""

                value = str(value).strip()

                try:
                    return datetime.strptime(
                        value[:10], "%Y-%m-%d"
                    ).strftime("%d-%m-%Y")
                except ValueError:
                    return value

            formatted_start = format_date(
                record["start_date"]
            )

            formatted_end = format_date(
                record["end_date"]
            )

            if formatted_start and formatted_end:
                date_range = (
                    f"{formatted_start} to {formatted_end}"
                )
            else:
                date_range = formatted_start or formatted_end

            boq_quantity = format_quantity(
                record["boq_quantity"],
                record["unit"]
            )

            progress_date = format_date(
                record["progress_date"]
            )

            quantity_completed = format_quantity(
                record["quantity_completed"],
                record["unit"]
            )

            boq_remark = (
                record["boq_remark"] or ""
            ).strip()

            sheet.append([
                boq_no,
                date_range,
                site,
                record["contractor_name"] or "",
                record["description"] or "",
                record["skilled_workers"] or 0,
                record["unskilled_workers"] or 0,
                record["semi_skilled_workers"] or 0,
                boq_quantity,
                progress_date,
                quantity_completed,
                boq_remark
            ])

        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        sheet.row_dimensions[1].height = 32

        for row in sheet.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(
                    vertical="top",
                    wrap_text=True
                )

        workbook.save(excel_path)

        return FileResponse(
            path=excel_path,
            filename=filename,
            media_type=(
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            )
        )

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=(
                f"Could not generate Work Records Excel: {str(e)}"
            )
        )

    finally:
        conn.close()

@router.delete("/work-order/{work_order_id}")
def delete_work_order(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute(
            "SELECT id FROM work_orders WHERE id = ?",
            (work_order_id,)
        )

        work_order = cursor.fetchone()

        if not work_order:
            raise HTTPException(
                status_code=404,
                detail="Work order not found"
            )

        cursor.execute(
            """
            DELETE FROM material_consumption
            WHERE work_order_id = ?
            """,
            (work_order_id,)
        )

        cursor.execute(
            """
            DELETE FROM work_order_items
            WHERE work_order_id = ?
            """,
            (work_order_id,)
        )

        cursor.execute(
            """
            DELETE FROM work_orders
            WHERE id = ?
            """,
            (work_order_id,)
        )

        conn.commit()

        return {
            "message": "Work order deleted successfully"
        }

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:
        conn.rollback()
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        conn.close()

@router.post("/upload-work-order/{project_id}")
async def upload_work_order(
    project_id: str,
    file: UploadFile = File(...)
):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:

        cursor.execute(
            """
            SELECT project_id, project_name
            FROM project_master
            WHERE project_id = ?
            """,
            (project_id,)
        )

        project = cursor.fetchone()

        if not project:
            raise HTTPException(
                status_code=404,
                detail=f"Project {project_id} does not exist"
            )

        db_project_id = project["project_id"]
        db_project_name = project["project_name"]

        file_name = os.path.basename(file.filename)

        folder = os.path.join(
            "uploads",
            "work_orders",
            db_project_id
        )

        os.makedirs(folder, exist_ok=True)

        path = os.path.join(folder, file_name)

        file_bytes = await file.read()

        with open(path, "wb") as buffer:
            buffer.write(file_bytes)

        extracted_text = ""

        try:
            with pdfplumber.open(path) as pdf:
                for page in pdf.pages:

                    text = page.extract_text()

                    if text:
                        extracted_text += text + "\n"

        except Exception as e:

            if os.path.exists(path):
                os.remove(path)

            raise HTTPException(
                status_code=400,
                detail=f"Could not read PDF: {str(e)}"
            )

        with open(
            "work_order_debug.txt",
            "w",
            encoding="utf-8"
        ) as f:
            f.write(extracted_text)

        work_order_number = ""

        wo_match = re.search(
            r"Work Order:\s*(WO-[\d-]+)",
            extracted_text
        )

        if wo_match:
            work_order_number = wo_match.group(1).strip()

        if not work_order_number:

            if os.path.exists(path):
                os.remove(path)

            raise HTTPException(
                status_code=400,
                detail="Could not find Work Order number in PDF"
            )

        pdf_project_name = ""

        project_match = re.search(
            r"Project:\s*(.+)",
            extracted_text
        )

        if project_match:
            pdf_project_name = project_match.group(1).strip()

        status = ""

        status_match = re.search(
            r"\(Version\s+\d+\)\s+([A-Za-z]+)",
            extracted_text
        )

        if status_match:
            status = status_match.group(1).strip()

        work_order_date = ""

        date_match = re.search(
            r"Created on:\s*([\d]{2}\s+[A-Za-z]{3},\s+\d{4})",
            extracted_text
        )

        if date_match:
            work_order_date = date_match.group(1).strip()

        contractor = ""

        contractor_match = re.search(
            r"Name:\s*(.*?)\s+Srusti Engineers",
            extracted_text,
            re.IGNORECASE
        )

        if contractor_match:
            contractor = contractor_match.group(1).strip()

        phone = ""

        phone_match = re.search(
            r"\b(\d{10})\b",
            extracted_text
        )

        if phone_match:
            phone = phone_match.group(1)

        total_amount = 0

        amount_match = re.search(
            r"Total Contract Amount\s*₹\s*([\d,]+\.\d+)",
            extracted_text
        )

        if amount_match:

            total_amount = float(
                amount_match.group(1).replace(",", "")
            )

        items = []

        table_text = extracted_text.split(
            "SI Task Name"
        )[-1]

        table_text = table_text.split(
            "Contract Summary"
        )[0]

        lines = [
            line.strip()
            for line in table_text.split("\n")
            if line.strip()
        ]

        i = 0

        while i < len(lines):

            line = lines[i]

            if re.match(r"^\d+\s", line):

                m = re.match(
                    r"^(\d+)\s+(.+?)\s+›\s+([\d.]+)\s+([A-Za-z]+)$",
                    line
                )

                if m and i + 1 < len(lines):

                    next_line = lines[i + 1]

                    money = re.search(
                        r"₹([\d.]+)/[A-Za-z]+\s+₹([\d,]+\.\d+)\s+₹([\d,]+\.\d+)",
                        next_line
                    )

                    if money:

                        items.append({

                            "sl_no": int(m.group(1)),

                            "task_name": m.group(2),

                            "qty": float(m.group(3)),

                            "unit": m.group(4),

                            "rate": float(money.group(1)),

                            "taxable_amount": float(
                                money.group(2).replace(",", "")
                            ),

                            "total_amount": float(
                                money.group(3).replace(",", "")
                            )

                        })

                        i += 2
                        continue

            i += 1

        cursor.execute(
            """
            SELECT id
            FROM work_orders
            WHERE project_id = ?
            AND work_order_number = ?
            """,
            (
                db_project_id,
                work_order_number
            )
        )

        existing = cursor.fetchone()

        if existing:

            if os.path.exists(path):
                os.remove(path)

            raise HTTPException(
                status_code=400,
                detail=(
                    f"Work Order {work_order_number} "
                    f"already exists in project {db_project_id}"
                )
            )

        cursor.execute(
            """
            INSERT INTO work_orders(
                project_id,
                project_name,
                work_order_number,
                contractor,
                phone,
                status,
                work_order_date,
                total_amount,
                pdf_name,
                uploaded_at
            )
            VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now')
            )
            """,
            (
                db_project_id,
                db_project_name,
                work_order_number,
                contractor,
                phone,
                status,
                work_order_date,
                total_amount,
                file_name
            )
        )

        work_order_id = cursor.lastrowid

        for item in items:

            cursor.execute(
                """
                INSERT INTO work_order_items(
                    work_order_id,
                    sl_no,
                    task_name,
                    qty,
                    unit,
                    rate,
                    taxable_amount,
                    total_amount
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    work_order_id,
                    item["sl_no"],
                    item["task_name"],
                    item["qty"],
                    item["unit"],
                    item["rate"],
                    item["taxable_amount"],
                    item["total_amount"]
                )
            )

        conn.commit()

        return {
            "message": "Uploaded Successfully",
            "work_order_id": work_order_id,
            "project_id": db_project_id,
            "project_name": db_project_name,
            "work_order_number": work_order_number
        }

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:

        conn.rollback()

        if os.path.exists(path):
            os.remove(path)

        logger.exception("Work order upload failed")

        raise HTTPException(
            status_code=500,
            detail=f"Failed to upload work order: {str(e)}"
        )

    finally:
        conn.close()
@router.get("/work-orders/{project_id}")
def get_work_orders(project_id: str):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row

    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT *
        FROM work_orders
        WHERE project_id = ?
        ORDER BY id DESC
        """,
        (project_id,)
    )

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]
@router.get("/work-order/{work_order_id}")
def get_work_order(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)

    conn.row_factory = sqlite3.Row

    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT *
        FROM work_orders
        WHERE id = ?
        """,
        (work_order_id,)
    )

    header = cursor.fetchone()

    if header is None:

        conn.close()

        raise HTTPException(
            status_code=404,
            detail="Work Order not found"
        )

    cursor.execute(
        """
        SELECT
            id,
            sl_no,
            task_name,
            qty,
            unit,
            rate,
            taxable_amount,
            total_amount
        FROM work_order_items
        WHERE work_order_id = ?
        ORDER BY sl_no
        """,
        (work_order_id,)
    )

    items = cursor.fetchall()

    conn.close()

    return {
        "header": dict(header),
        "items": [dict(item) for item in items]
    }

@router.delete("/work-orders/{work_order_id}")
def delete_work_order(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row

    cursor = conn.cursor()

    cursor.execute(
        "SELECT * FROM work_orders WHERE id=?",
        (work_order_id,)
    )

    work_order = cursor.fetchone()

    if not work_order:
        conn.close()
        raise HTTPException(
            status_code=404,
            detail="Work Order not found"
        )

    pdf_path = os.path.join(
        "uploads",
        "work_orders",
        work_order["project_id"],
        work_order["pdf_name"]
    )

    if os.path.exists(pdf_path):
        os.remove(pdf_path)
    cursor.execute(
    """
    DELETE FROM material_consumption
    WHERE work_order_id=?
    """,
    (work_order_id,)
    )
    cursor.execute(
    """
    DELETE FROM work_order_items
    WHERE work_order_id=?
    """,
    (work_order_id,)
    )
    cursor.execute(
    """
    DELETE FROM work_orders
    WHERE id=?
    """,
    (work_order_id,)
    )

    conn.commit()
    conn.close()

    return {
        "message": "Work Order deleted successfully"
    }
