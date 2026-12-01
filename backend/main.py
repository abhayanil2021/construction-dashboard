from fastapi import FastAPI, UploadFile, File, HTTPException
import sqlite3
import bcrypt
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
import pdfplumber
import re
import os
import subprocess
import pandas as pd
import numpy as np
import shutil
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment
from datetime import datetime
from fastapi.responses import FileResponse
import shutil
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_PATH = os.path.join(
    BASE_DIR,
    "..",
    "database",
    "database.db"
)
os.makedirs(os.path.dirname(DATABASE_PATH), exist_ok=True)
def create_users_table():
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            user_id TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL
        )
    """)

    conn.commit()
    conn.close()


create_users_table()
def create_default_users():
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    users = [
        ("Admin User", "admin01", os.getenv("ADMIN_PASSWORD"), "admin"),
        ("Site Engineer", "eng01", os.getenv("ENGINEER_PASSWORD"), "site_engineer"),
        ("Office Staff", "office01", os.getenv("OFFICE_PASSWORD"), "office_staff")
    ]

    try:
        for name, user_id, password, role in users:
            if not password:
                raise RuntimeError(f"Missing password environment variable for {user_id}")

            cursor.execute("""
                SELECT id FROM users WHERE user_id = ?
            """, (user_id,))

            if cursor.fetchone():
                continue

            password_hash = bcrypt.hashpw(
                password.encode(),
                bcrypt.gensalt()
            ).decode()

            cursor.execute("""
                INSERT INTO users (name, user_id, password_hash, role)
                VALUES (?, ?, ?, ?)
            """, (name, user_id, password_hash, role))

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


create_default_users()
class ProjectRequest(BaseModel):
    project_id: str
    project_name: str
    client_name: str
    location: str
    status: str
class MaterialAllocation(BaseModel):
    material_id: int
    quantity: float


class ApproveWorkOrderRequest(BaseModel):
    skilled_workers: int = 0
    unskilled_workers: int = 0
    semi_skilled_workers: int = 0
    remark: str = ""
    materials: list[MaterialAllocation] = []
class MaterialConsumptionRequest(BaseModel):
    work_order_item_id: int
    entry_date: str
    work_done_qty: float
    cement: float
    steel: float
    sand: float
    aggregate: float
    remarks: str = ""

class MaterialCreate(BaseModel):
    name: str
class MaterialUpdate(BaseModel):
    name: str
    unit: str
    quantity: float
class RejectWorkOrderRequest(BaseModel):
    reason: str
def create_generated_work_order_tables():

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS generated_work_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id TEXT NOT NULL,
            contractor_name TEXT NOT NULL,
            rate REAL DEFAULT 0,
            approved_rate REAL DEFAULT 0,
            start_date TEXT,
            end_date TEXT,
            duration TEXT,
            status TEXT DEFAULT 'Pending Approval',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            skilled_workers INTEGER DEFAULT 0,
            unskilled_workers INTEGER DEFAULT 0,
            semi_skilled_workers INTEGER DEFAULT 0,
            remark TEXT DEFAULT '',
            approved_at TEXT
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS generated_work_order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            generated_work_order_id INTEGER NOT NULL,
            sl_no TEXT,
            boq_row_id TEXT,
            description TEXT,
            unit TEXT,
            quantity REAL DEFAULT 0,
            boq_rate REAL DEFAULT 0,
            negotiable_rate REAL DEFAULT 0,
            approved_rate REAL DEFAULT 0,
            amount REAL DEFAULT 0,

            FOREIGN KEY (generated_work_order_id)
                REFERENCES generated_work_orders(id)
                ON DELETE CASCADE
        )
    """)


    cursor.execute("""
        CREATE TABLE IF NOT EXISTS generated_work_order_materials (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            generated_work_order_id INTEGER NOT NULL,
            material_id INTEGER NOT NULL,
            quantity REAL NOT NULL DEFAULT 0,

            FOREIGN KEY (generated_work_order_id)
                REFERENCES generated_work_orders(id)
                ON DELETE CASCADE,

            FOREIGN KEY (material_id)
                REFERENCES materials(id)
                ON DELETE CASCADE
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS generated_material_consumption (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            generated_work_order_id INTEGER NOT NULL,
            material_id INTEGER NOT NULL,
            entry_date TEXT NOT NULL,
            material_consumed_qty REAL NOT NULL DEFAULT 0,
            remarks TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (generated_work_order_id)
                REFERENCES generated_work_orders(id)
                ON DELETE CASCADE,

            FOREIGN KEY (material_id)
                REFERENCES materials(id)
                ON DELETE CASCADE
        )
    """)

    cursor.execute("""
CREATE TABLE IF NOT EXISTS generated_work_area_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    generated_work_order_id INTEGER NOT NULL,
    generated_work_order_item_id INTEGER NOT NULL,
    entry_date TEXT NOT NULL,
    area_covered REAL NOT NULL,
    remarks TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (generated_work_order_id)
        REFERENCES generated_work_orders(id)
        ON DELETE CASCADE,

    FOREIGN KEY (generated_work_order_item_id)
        REFERENCES generated_work_order_items(id)
        ON DELETE CASCADE
)
""")

    conn.commit()
    conn.close()
    

def ensure_generated_work_order_columns():

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        PRAGMA table_info(generated_work_orders)
    """)

    existing_columns = {
        row[1]
        for row in cursor.fetchall()
    }

    columns_to_add = {
        "skilled_workers": "INTEGER DEFAULT 0",
        "unskilled_workers": "INTEGER DEFAULT 0",
        "semi_skilled_workers": "INTEGER DEFAULT 0",
        "remark": "TEXT DEFAULT ''",
        "approved_at": "TEXT",
        "approved_rate": "REAL DEFAULT 0"
    }

    for column_name, column_definition in columns_to_add.items():

        if column_name not in existing_columns:

            cursor.execute(
                f"""
                ALTER TABLE generated_work_orders
                ADD COLUMN {column_name} {column_definition}
                """
            )

    conn.commit()
    conn.close()
create_generated_work_order_tables()
ensure_generated_work_order_columns()


def ensure_generated_work_order_item_identity_column():
    """Add a stable BOQ row identity to generated work-order items."""
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    try:
        cursor.execute("PRAGMA table_info(generated_work_order_items)")
        columns = {row[1] for row in cursor.fetchall()}

                                                                         
        if columns and "boq_row_id" not in columns:
            cursor.execute(
                "ALTER TABLE generated_work_order_items ADD COLUMN boq_row_id TEXT"
            )
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_generated_wo_items_boq_row_id
                ON generated_work_order_items(boq_row_id)
            """)
            conn.commit()
    finally:
        conn.close()


ensure_generated_work_order_item_identity_column()


def ensure_generated_work_order_item_rate_columns():
    """Persist the rates entered for each BOQ row in Generate Work Order."""
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    try:
        cursor.execute("PRAGMA table_info(generated_work_order_items)")
        columns = {row[1] for row in cursor.fetchall()}

        if not columns:
            return

        if "negotiable_rate" not in columns:
            cursor.execute(
                "ALTER TABLE generated_work_order_items "
                "ADD COLUMN negotiable_rate REAL NOT NULL DEFAULT 0"
            )

        if "approved_rate" not in columns:
            cursor.execute(
                "ALTER TABLE generated_work_order_items "
                "ADD COLUMN approved_rate REAL NOT NULL DEFAULT 0"
            )

        if "amount" not in columns:
            cursor.execute(
                "ALTER TABLE generated_work_order_items "
                "ADD COLUMN amount REAL NOT NULL DEFAULT 0"
            )

        conn.commit()
    finally:
        conn.close()


ensure_generated_work_order_item_rate_columns()

print(">>> LOADED:", __file__)
print(">>> DATABASE:", os.path.abspath(DATABASE_PATH))

app = FastAPI()

print("THIS IS THE CORRECT MAIN.PY")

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

UPLOAD_FOLDER = "backend/uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
@app.post("/admin/reset-company-data")
def reset_company_data():

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:

                                                               
                                        
                                                               
                                                        
                                       
         
                                                       
                                                 

        cursor.execute("""
            SELECT
                material_id,
                SUM(quantity) AS total_allocated
            FROM generated_work_order_materials
            GROUP BY material_id
        """)

        allocations = cursor.fetchall()

        for allocation in allocations:

            material_id = allocation["material_id"]
            total_allocated = allocation["total_allocated"] or 0

            cursor.execute("""
                UPDATE materials
                SET quantity = quantity + ?
                WHERE id = ?
            """, (
                total_allocated,
                material_id
            ))

                                                               
                                       
                                                               

        cursor.execute("""
            DELETE FROM generated_work_area_progress
        """)

                                                               
                                                  
                                                               

        cursor.execute("""
            DELETE FROM generated_material_consumption
        """)

                                                               
                                                  
                                                               

        cursor.execute("""
            DELETE FROM generated_work_order_materials
        """)

                                                               
                                              
                                                               

        cursor.execute("""
            DELETE FROM generated_work_order_items
        """)

                                                               
                                         
                                                               

        cursor.execute("""
            DELETE FROM generated_work_orders
        """)

                                                               
                                 
                                                               

        cursor.execute("""
            DELETE FROM ra_bill_items
        """)

                                                               
                            
                                                               

        cursor.execute("""
            DELETE FROM ra_bills
        """)
                                                           
        cursor.execute("""
        SELECT name
        FROM sqlite_master
        WHERE type='table'
        AND name='material_consumption'
        """)
        if cursor.fetchone():
            cursor.execute("DELETE FROM material_consumption")

                                                               
                                        
                                                               

        cursor.execute("""
            DELETE FROM work_order_items
        """)

                                                               
                                    
                                                               

        cursor.execute("""
            DELETE FROM work_orders
        """)

                                                               
                             
                                                               

        cursor.execute("""
            DELETE FROM project_master
        """)

                                                               
                              
                                                               

        cursor.execute("""
            DELETE FROM materials
        """)

        cursor.execute("""
            DELETE FROM sqlite_sequence
            WHERE name IN (
                'generated_work_order_materials',
                'generated_material_consumption',
                'generated_work_area_progress',
                'generated_work_order_items',
                'generated_work_orders',
                'ra_bill_items',
                'ra_bills',
                'work_order_items',
                'work_orders',
                'project_master',
                'materials'
            )
        """)

                                                               
                           
                                                               

        # Clear all uploaded BOQ workbooks when company data is reset.
        # This matches the directory used by _boq_project_folder().
        boq_folder = os.path.join("uploads", "boq")
        if os.path.exists(boq_folder):
            shutil.rmtree(boq_folder)
        os.makedirs(boq_folder, exist_ok=True)

        conn.commit()

        return {
            "message": (
                "Company data reset successfully. "
                "Material quantities have been restored."
            )
        }

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:
        conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Reset failed: {str(e)}"
        )

    finally:
        conn.close()

                                                       
                   
                                                       

def _boq_clean_text(value):
    if value is None:
        return ""
    if isinstance(value, float) and pd.isna(value):
        return ""
    text = str(value).replace("\xa0", " ").strip()
    return re.sub(r"\s+", " ", text)


def _boq_normalize_header(value):
    text = _boq_clean_text(value).lower()
    text = text.replace(".", "").replace(":", "")
    return re.sub(r"[\s_\-]+", " ", text)


def _boq_format_identifier(value):
    text = _boq_clean_text(value)

    if not text:
        return ""

    if re.fullmatch(r"-?\d+\.0+", text):
        return text.split(".")[0]

    return text


def _boq_find_header(df):
    aliases = {
        "sl_no": [
            r"^sl\s*no$",
            r"^sl$",
            r"^sn$",
            r"^item\s*no$",
            r"^item$",
            r"^serial\s*no$",
        ],
        "description": [
            r"description",
            r"^description of work$",
            r"^descriptions?$",
        ],
        "unit": [
            r"^unit$",
            r"^units?$",
        ],
        "qty": [
            r"^qty$",
            r"^quantity$",
            r"^qnty$",
        ],
        "rate": [
            r"^rate$",
            r"^unit rate$",
        ],
        "amount": [
            r"^amount$",
            r"^total amount$",
        ],
    }

    best = None

    for row_index, row in df.iterrows():

        values = [
            _boq_normalize_header(value)
            for value in row.tolist()
        ]

        score = 0
        positions = {}

        for field, patterns in aliases.items():

            for column_index, value in enumerate(values):

                if any(
                    re.search(pattern, value)
                    for pattern in patterns
                ):
                    score += 1
                    positions[field] = column_index
                    break

        if "description" not in positions:
            continue

        if score < 3:
            continue

        adjusted_score = score

        if (
            "sl_no" in positions
            and positions["sl_no"] < positions["description"]
        ):
            adjusted_score += 1

        if (
            "unit" in positions
            and positions["unit"] > positions["description"]
        ):
            adjusted_score += 1

        candidate = (
            adjusted_score,
            row_index,
            positions,
        )

        if best is None or candidate[0] > best[0]:
            best = candidate

    return best


def _boq_is_numeric_identifier(value):
    return bool(
        re.fullmatch(
            r"\d+(?:\.\d+)*",
            _boq_clean_text(value),
        )
    )


def _boq_is_lower_letter_identifier(value):
    return bool(
        re.fullmatch(
            r"[a-z]",
            _boq_clean_text(value),
        )
    )


def _boq_is_upper_letter_identifier(value):
    return bool(
        re.fullmatch(
            r"[A-Z]",
            _boq_clean_text(value),
        )
    )


def _boq_is_location_label(value):
    text = _boq_clean_text(value).lower()

    keywords = [
        "ground floor",
        "first floor",
        "second floor",
        "third floor",
        "fourth floor",
        "basement",
        "terrace",
        "roof",
        "floor",
        "steps",
        "staircase",
        "lobby",
        "hall inside",
        "inside",
        "ground",
        "first",
        "second",
        "third",
    ]

    return (
        len(text) <= 60
        and any(
            keyword in text
            for keyword in keywords
        )
    )


def _boq_has_billable_data(
    unit,
    quantity,
    rate,
    amount,
):
    def meaningful(value):
        text = _boq_clean_text(value)

        if not text:
            return False

        if text in {
            ".",
            "-",
            "—",
            "_",
            "N/A",
            "NA",
        }:
            return False

        return True

    if any(
        meaningful(value)
        for value in (
            unit,
            quantity,
            rate,
        )
    ):
        return True

    amount_text = _boq_clean_text(amount)

    return (
        meaningful(amount_text)
        and amount_text not in {
            "0",
            "0.0",
            "0.00",
            "0.000",
        }
    )


def _boq_is_final_row(all_text):
    upper = all_text.upper().strip()

    return (
        bool(
            re.search(
                r"\bTOTAL\s+AMOUNT\b",
                upper,
            )
        )
        or upper.startswith("( RUPEES")
        or upper.startswith("RUPEES ")
        or upper.startswith("NOTE")
        or upper.startswith("GST EXTRA")
    )


def _boq_parse_dataframe(df):
    """
    Converts different BOQ layouts into one canonical structure.

    Supported source patterns include:
    - Sl No / Description of Work / Unit / Qty / Rate / Amount
    - SL.NO / DESCRIPTION / UNIT / QUANTITY / RATE / AMOUNT
    - SN / Description / Unit / Qty / Rate / Amount
    - Item No / Description / ...

    The parser never converts BOQ identifiers into numbers.
    It preserves source identifiers such as:
        1
        1.1
        2.3
        A
        B
    """

    df = df.copy()

    df = df.replace(
        [np.inf, -np.inf],
        "",
    )

    header = _boq_find_header(df)

    if header is None:
        return {
            "columns": [],
            "rows": [],
            "warnings": [
                "Could not identify the BOQ header row."
            ],
        }

    _, header_row, positions = header

    rows = []
    warnings = []

    current_parent = None

    for source_row_index in range(
        header_row + 1,
        len(df),
    ):

        source_values = df.iloc[
            source_row_index
        ].tolist()

        if not any(
            _boq_clean_text(value)
            for value in source_values
        ):
            continue

        def get_value(field):
            column_index = positions.get(field)

            if (
                column_index is None
                or column_index >= len(source_values)
            ):
                return ""

            return source_values[column_index]

        source_sl_no = _boq_format_identifier(
            get_value("sl_no")
        )

        description = _boq_clean_text(
            get_value("description")
        )

        unit = _boq_clean_text(
            get_value("unit")
        )

        quantity = _boq_clean_text(
            get_value("qty")
        )

        rate = _boq_clean_text(
            get_value("rate")
        )

        amount = _boq_clean_text(
            get_value("amount")
        )

        all_text = " ".join(
            _boq_clean_text(value)
            for value in source_values
            if _boq_clean_text(value)
        )

        if _boq_is_final_row(all_text):
            break

        upper_all = all_text.upper()

                                 
                            
                            
         
                                                             
        if re.search(
            r"\bTOTAL\s+FOR\b",
            upper_all,
        ):
            current_parent = None
            continue

        if re.search(
            r"\bTOTAL\s+QUANTITY\b",
            upper_all,
        ):
            continue

                                   
                            
                            
        if (
            _boq_is_upper_letter_identifier(
                source_sl_no
            )
            and description
            and not _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            )
        ):
            current_parent = None
            continue

                                                           
                          
                                                           
        if (
            _boq_is_numeric_identifier(
                source_sl_no
            )
            and description
        ):

            has_data = _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            )

                                                       
                                  
             
                                 
                                                  
             
                                                          
                                                   
            if (
                current_parent
                and source_sl_no
                == current_parent["id"]
                and _boq_is_location_label(
                    description
                )
                and has_data
            ):
                rows.append({
                    "Sl.No.": source_sl_no,
                    "Descriptions": (
                        f'{current_parent["description"]}'
                        f" — {description}"
                    ),
                    "Unit": unit,
                    "Qty": quantity,
                    "Rate": rate,
                    "Amount": amount,
                })

                continue

            if has_data:
                rows.append({
                    "Sl.No.": source_sl_no,
                    "Descriptions": description,
                    "Unit": unit,
                    "Qty": quantity,
                    "Rate": rate,
                    "Amount": amount,
                })

                                                            
                                                             
            current_parent = {
                "id": source_sl_no,
                "description": description,
            }

            continue

                                                           
                                                 
                                                           
        if (
            source_sl_no
            and _boq_is_lower_letter_identifier(
                source_sl_no
            )
            and current_parent
        ):

            if _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            ):
                detail_description = description

                if detail_description:
                    combined_description = (
                        f'{current_parent["description"]}'
                        f" — {detail_description}"
                    )
                else:
                    combined_description = (
                        current_parent["description"]
                    )

                rows.append({
                    "Sl.No.": current_parent["id"],
                    "Descriptions": combined_description,
                    "Unit": unit,
                    "Qty": quantity,
                    "Rate": rate,
                    "Amount": amount,
                })

            continue

                                                           
                                                  
                                                           
        if (
            source_sl_no
            and _boq_is_upper_letter_identifier(
                source_sl_no
            )
            and _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            )
        ):
            rows.append({
                "Sl.No.": source_sl_no,
                "Descriptions": description,
                "Unit": unit,
                "Qty": quantity,
                "Rate": rate,
                "Amount": amount,
            })

            current_parent = {
                "id": source_sl_no,
                "description": description,
            }

            continue

                                                           
                                     
                                                           
        if (
            not source_sl_no
            and current_parent
            and _boq_has_billable_data(
                unit,
                quantity,
                rate,
                amount,
            )
        ):

            if description:
                combined_description = (
                    f'{current_parent["description"]}'
                    f" — {description}"
                )
            else:
                combined_description = (
                    current_parent["description"]
                )

            rows.append({
                "Sl.No.": current_parent["id"],
                "Descriptions": combined_description,
                "Unit": unit,
                "Qty": quantity,
                "Rate": rate,
                "Amount": amount,
            })

    if not rows:
        warnings.append(
            "No billable BOQ rows were detected."
        )

    return {
        "columns": [
            "Sl.No.",
            "Descriptions",
            "Unit",
            "Qty",
            "Rate",
            "Amount",
        ],
        "rows": rows,
        "warnings": warnings,
    }


def _boq_project_folder(project_id: str):
    return os.path.join("uploads", "boq", str(project_id))


def _boq_safe_filename(filename: str):
    name = os.path.basename(str(filename or "")).strip()
    if not name:
        raise HTTPException(status_code=400, detail="BOQ filename is required")

    if not name.lower().endswith((".xlsx", ".xls", ".xlsm")):
        raise HTTPException(
            status_code=400,
            detail="Only Excel BOQ files (.xlsx, .xls, .xlsm) are supported"
        )

    return name


def _boq_list_files(project_id: str):
    project_folder = _boq_project_folder(project_id)

    if not os.path.isdir(project_folder):
        return []

    files = []
    for name in os.listdir(project_folder):
        path = os.path.join(project_folder, name)
        if (
            os.path.isfile(path)
            and name.lower().endswith((".xlsx", ".xls", ".xlsm"))
        ):
            files.append(name)

    return sorted(files, key=lambda name: name.lower())


def _boq_make_xls_readable(file_path: str) -> str:
    """
    Make legacy .xls BOQs readable without requiring xlrd.

    Pandas/openpyxl can read .xlsx directly, but legacy .xls files need
    xlrd. If xlrd is unavailable, fall back to LibreOffice/soffice when
    available and convert the workbook to .xlsx.
    """
    if not file_path.lower().endswith(".xls") or file_path.lower().endswith(".xlsx"):
        return file_path

                                                                        
                                
    try:
        with pd.ExcelFile(file_path) as _:
            return file_path
    except Exception:
        pass

    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        raise RuntimeError(
            "This is a legacy .xls workbook and neither xlrd nor LibreOffice "
            "is available to read it."
        )

    source_dir = os.path.dirname(os.path.abspath(file_path))
    source_name = os.path.basename(file_path)
    stem = os.path.splitext(source_name)[0]
    converted_name = f"{stem}.xlsx"
    converted_path = os.path.join(source_dir, converted_name)

                                                            
    if os.path.exists(converted_path):
        os.remove(converted_path)

    result = subprocess.run(
        [
            soffice,
            "--headless",
            "--convert-to",
            "xlsx",
            "--outdir",
            source_dir,
            file_path,
        ],
        capture_output=True,
        text=True,
        timeout=120,
    )

    if result.returncode != 0 or not os.path.exists(converted_path):
        raise RuntimeError(
            "Could not convert the .xls workbook to .xlsx. "
            f"LibreOffice output: {result.stdout or result.stderr}"
        )

    os.remove(file_path)
    return converted_path


def _boq_choose_primary_sheet(file_path: str, sheet_names: list[str]):
    """Choose the sheet containing the BOQ even if it is not named BOQ."""
    if not sheet_names:
        return None

    exact = {name.strip().lower(): name for name in sheet_names}
    if "boq" in exact:
        return exact["boq"]

    for name in sheet_names:
        if "boq" in name.lower():
            return name

    for name in sheet_names:
        try:
            preview = pd.read_excel(file_path, sheet_name=name, header=None, nrows=40)
            if _boq_find_header(preview) is not None:
                return name
        except Exception:
            continue

    return sheet_names[0]


@app.post("/upload-boq/{project_id}")
async def upload_boq(project_id: str, file: UploadFile = File(...)):

    project_folder = _boq_project_folder(project_id)
    os.makedirs(project_folder, exist_ok=True)

    safe_filename = _boq_safe_filename(file.filename)
    file_path = os.path.join(project_folder, safe_filename)

                                                          
    for existing_name in _boq_list_files(project_id):
        try:
            os.remove(os.path.join(project_folder, existing_name))
        except OSError:
            pass

    with open(file_path, "wb") as buffer:
        buffer.write(await file.read())

    original_filename = safe_filename

    try:
                                                                     
                                                                        
                                                        
        file_path = _boq_make_xls_readable(file_path)
        stored_filename = os.path.basename(file_path)

        with pd.ExcelFile(file_path) as excel_file:
            sheet_names = excel_file.sheet_names
        primary_sheet = _boq_choose_primary_sheet(file_path, sheet_names)
    except Exception as exc:
        try:
            if os.path.exists(file_path):
                os.remove(file_path)
        except OSError:
            pass
        raise HTTPException(
            status_code=400,
            detail=(
                "The uploaded BOQ could not be opened as an Excel workbook. "
                f"Original file: {original_filename}. Error: {exc}"
            ),
        )

    return {
        "message": f"BOQ uploaded successfully for {project_id}",
        "filename": original_filename,
        "stored_filename": stored_filename,
        "sheets": sheet_names,
        "boq_sheet": primary_sheet,
    }



@app.get("/work-records/{project_id}/download")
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
@app.put("/site-engineer/work-orders/{work_order_id}/reject")
def reject_generated_work_order(
    work_order_id: int,
    data: RejectWorkOrderRequest
):

    if not data.reason.strip():
        raise HTTPException(
            status_code=400,
            detail="Rejection reason is required"
        )

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:

        cursor.execute("""
            SELECT status
            FROM generated_work_orders
            WHERE id = ?
        """, (work_order_id,))

        work_order = cursor.fetchone()

        if not work_order:
            raise HTTPException(
                status_code=404,
                detail="Work Order not found"
            )


        cursor.execute("""
            UPDATE generated_work_orders
            SET status = ?
            WHERE id = ?
        """, (
            "Rejected",
            work_order_id
        ))

        conn.commit()

        return {
            "message": "Work Order rejected",
            "reason": data.reason.strip()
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
@app.delete("/work-order/{work_order_id}")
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
@app.delete("/generated-work-order/{work_order_id}")
def delete_generated_work_order(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            SELECT id
            FROM generated_work_orders
            WHERE id = ?
            """,
            (work_order_id,)
        )

        if not cursor.fetchone():
            raise HTTPException(
                status_code=404,
                detail="Work order not found"
            )

        cursor.execute(
            """
            DELETE FROM generated_material_consumption
            WHERE generated_work_order_id = ?
            """,
            (work_order_id,)
        )

        cursor.execute(
            """
            DELETE FROM generated_work_order_materials
            WHERE generated_work_order_id = ?
            """,
            (work_order_id,)
        )

        cursor.execute(
            """
            DELETE FROM generated_work_order_items
            WHERE generated_work_order_id = ?
            """,
            (work_order_id,)
        )

        cursor.execute(
            """
            DELETE FROM generated_work_orders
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
@app.get("/generated-work-order/{work_order_id}/materials")
def get_generated_work_order_materials(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:

        cursor.execute("""
            SELECT
                generated_work_order_materials.id,
                generated_work_order_materials.generated_work_order_id,
                generated_work_order_materials.material_id,
                materials.name AS material_name,
                materials.unit AS unit,
                generated_work_order_materials.quantity
            FROM generated_work_order_materials
            JOIN materials
                ON materials.id =
                   generated_work_order_materials.material_id
            WHERE generated_work_order_materials.generated_work_order_id = ?
            ORDER BY generated_work_order_materials.id
        """, (work_order_id,))

        materials = cursor.fetchall()

        return [dict(material) for material in materials]

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=f"Could not load allocated materials: {str(e)}"
        )

    finally:

        conn.close()
@app.get("/boq-sheets/{project_id}")
def get_boq_sheets(project_id: str):

    project_folder = _boq_project_folder(project_id)
    files = _boq_list_files(project_id)

    if not files:
        if not os.path.exists(project_folder):
            return {"error": "No project folder"}
        return {"error": "No BOQ"}

                                 
    filename = files[0]
    file_path = os.path.join(project_folder, filename)

    try:
        with pd.ExcelFile(file_path) as excel:
            sheet_names = excel.sheet_names
        primary_sheet = _boq_choose_primary_sheet(file_path, sheet_names)
    except Exception as exc:
        return {
            "error": f"Could not open BOQ: {exc}",
            "filename": filename,
        }

    return {
        "filename": filename,
        "sheets": sheet_names,
        "boq_sheet": primary_sheet,
    }


@app.get("/boq-sheet/{project_id}/{sheet_name}")
def get_boq_sheet(
    project_id: str,
    sheet_name: str,
    boq_id: str | None = None,
):

    project_folder = _boq_project_folder(project_id)
    files = _boq_list_files(project_id)

    if not files:
        raise HTTPException(
            status_code=404,
            detail="No BOQ file found"
        )

    if boq_id:
        safe_filename = _boq_safe_filename(boq_id)
        if safe_filename not in files:
            raise HTTPException(
                status_code=404,
                detail="BOQ not found"
            )
    else:
                                                                        
        safe_filename = files[0]

    file_path = os.path.join(project_folder, safe_filename)

    try:
        with pd.ExcelFile(file_path) as excel_file:
            if sheet_name not in excel_file.sheet_names:
                raise HTTPException(
                    status_code=404,
                    detail="Sheet not found"
                )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Could not open BOQ: {exc}"
        )

    df = pd.read_excel(
        file_path,
        sheet_name=sheet_name,
        header=None
    )

    df = df.dropna(how="all").reset_index(drop=True)

    def attach_metadata(result):
        result = dict(result)
        result["boq_id"] = safe_filename
        result["filename"] = safe_filename
        result["sheet_name"] = sheet_name
        result["rows"] = [
            {
                **row,
                "boq_id": safe_filename,
                "boq_filename": safe_filename,
                                                                       
                                                                                
                "_boq_row_id": f"{safe_filename}::{sheet_name}::{index}",
            }
            for index, row in enumerate(result.get("rows", []))
        ]
        return result

                                                           
             
                                                           

    if sheet_name.lower() == "summary":

        header_row = None

        for i, row in df.iterrows():

            values = [
                str(x).strip().lower()
                for x in row
            ]

            if (
                any("sl" in v for v in values)
                and any("description" in v for v in values)
            ):
                header_row = i
                break

        if header_row is None:
            header_row = 0

        df.columns = df.iloc[header_row]

        df = df.iloc[
            header_row + 1:
        ].reset_index(drop=True)

        df = df.replace(
            [np.inf, -np.inf],
            ""
        )

        df = df.fillna("")

        return attach_metadata({
            "columns": list(df.columns),
            "rows": df.to_dict(
                orient="records"
            )
        })

                                                           
                       
                                                           
    elif sheet_name.lower() == "measurement sheet":
        header_row = None
        for i, row in df.iterrows():
            values = [
                str(x).strip().lower()
                for x in row
            ]
            has_sl = any(
                "sl" in v
                for v in values
            )
            has_description = any(
                "description" in v
                for v in values
            )
            has_unit = any(
                "unit" in v
                for v in values
            )
            if (
                has_sl
                and has_description
                and has_unit
            ):
                header_row = i
                break
        if header_row is None:
            header_row = 0
        df.columns = df.iloc[header_row]
        df = df.iloc[
            header_row + 1:
        ].reset_index(drop=True)
        columns = []
        seen = {}
        for col in df.columns:
            col = str(col).strip()
            if col in seen:
                seen[col] += 1
                col = f"{col}_{seen[col]}"
            else:
                seen[col] = 0
            columns.append(col)
        df.columns = columns
        df = df.replace([np.inf, -np.inf], "")
        df = df.fillna("")
        description_col = None
        for col in columns:
            if "description" in col.lower():
                description_col = col
                break
        if description_col:
            total_index = None
            for i, value in enumerate(df[description_col].astype(str)):
                if value.strip().upper() == "TOTAL":
                    total_index = i
                    break
            if total_index is not None:
                df = df.iloc[:total_index]
        return attach_metadata({
            "columns": columns,
            "rows": df.to_dict(
                orient="records"
            )
        })

                                                           
         
                                                           

    parsed = _boq_parse_dataframe(df)
    return attach_metadata(parsed)


class LoginRequest(BaseModel):
    user_id: str
    password: str
class RABillRequest(BaseModel):
    work_order_id: int
    bill_number: str
    bill_date: str
    remarks: str = ""
class RABillItemUpdate(BaseModel):
    id: int
    current_qty: float
    cumulative_qty: float
    balance_qty: float
    amount: float
class UpdateRABillRequest(BaseModel):
    items: list[RABillItemUpdate]
def ordinal(n):
    if 10 <= n % 100 <= 20:
        suffix = "th"
    else:
        suffix = {
            1: "st",
            2: "nd",
            3: "rd"
        }.get(n % 10, "th")

    return f"{n}{suffix}"


@app.get("/")
def home():
    return {"message": "THIS IS MY EDITED BACKEND"}

@app.post("/projects", status_code=201)
def create_project(project: ProjectRequest):
    """Create a project using the existing project_master table."""
    project_id = project.project_id.strip()
    project_name = project.project_name.strip()
    client_name = project.client_name.strip()
    location = project.location.strip()
    status = project.status.strip() or "Active"

    if not project_id:
        raise HTTPException(status_code=400, detail="Project ID is required")
    if not project_name:
        raise HTTPException(status_code=400, detail="Project name is required")
    if not client_name:
        raise HTTPException(status_code=400, detail="Client name is required")
    if not location:
        raise HTTPException(status_code=400, detail="Location is required")

    conn = sqlite3.connect(DATABASE_PATH)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO project_master
                (project_id, project_name, client_name, location, status)
            VALUES (?, ?, ?, ?, ?)
            """,
            (project_id, project_name, client_name, location, status),
        )
        conn.commit()
        return {
            "message": "Project created successfully",
            "project_id": project_id,
        }
    except sqlite3.IntegrityError as error:
        conn.rollback()
        message = str(error)
        if "UNIQUE" in message.upper() or "PRIMARY KEY" in message.upper():
            raise HTTPException(status_code=409, detail="A project with this Project ID already exists")
        raise HTTPException(status_code=400, detail=f"Could not create project: {message}")
    except sqlite3.OperationalError as error:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Project table/columns error: {error}")
    finally:
        conn.close()


@app.put("/projects/{project_id}")
def update_project(project_id: str, project: ProjectRequest):
    """Update a project; the URL project ID is the record to update."""
    project_name = project.project_name.strip()
    client_name = project.client_name.strip()
    location = project.location.strip()
    status = project.status.strip() or "Active"

    if not project_name or not client_name or not location:
        raise HTTPException(
            status_code=400,
            detail="Project name, client name, and location are required",
        )

    conn = sqlite3.connect(DATABASE_PATH)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE project_master
            SET project_name = ?, client_name = ?, location = ?, status = ?
            WHERE project_id = ?
            """,
            (project_name, client_name, location, status, project_id),
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Project not found")
        conn.commit()
        return {"message": "Project updated successfully", "project_id": project_id}
    except HTTPException:
        conn.rollback()
        raise
    except sqlite3.IntegrityError as error:
        conn.rollback()
        raise HTTPException(status_code=400, detail=f"Could not update project: {error}")
    except sqlite3.OperationalError as error:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Project table/columns error: {error}")
    finally:
        conn.close()


@app.delete("/projects/{project_id}")
def delete_project(project_id: str):
    """Delete a project by its ID."""
    conn = sqlite3.connect(DATABASE_PATH)
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM project_master WHERE project_id = ?", (project_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Project not found")
        conn.commit()
        return {"message": "Project deleted successfully", "project_id": project_id}
    except HTTPException:
        conn.rollback()
        raise
    except sqlite3.IntegrityError as error:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"This project is linked to existing records and cannot be deleted: {error}",
        )
    except sqlite3.OperationalError as error:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Project table/columns error: {error}")
    finally:
        conn.close()


@app.get("/projects")
def get_projects():
    print("CURRENT DIRECTORY:", os.getcwd())
    print("DB PATH:", os.path.abspath(DATABASE_PATH))

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row

    cursor = conn.cursor()

    cursor.execute("SELECT * FROM project_master")
    rows = cursor.fetchall()
    print("PROJECTS:", [dict(row) for row in rows])
    projects = [dict(row) for row in rows]

    conn.close()

    return projects
@app.get("/projects/{project_id}")
def get_project(project_id: str):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row

    cursor = conn.cursor()

    cursor.execute("""
        SELECT *
        FROM project_master
        WHERE project_id = ?
    """, (project_id,))

    project = cursor.fetchone()

    conn.close()

    if project:
        return dict(project)

    return {"error": "Project not found"}


@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    print("UPLOAD HIT")

                       
    file_path = os.path.join(UPLOAD_FOLDER, file.filename)

    with open(file_path, "wb") as buffer:
        buffer.write(await file.read())

                           
    extracted_text = ""

    with pdfplumber.open(file_path) as pdf:
        for page in pdf.pages:
            text = page.extract_text()

            if text:
                extracted_text += text + "\n"
    with open("debug.txt", "w", encoding="utf-8") as f:
        f.write(extracted_text)
        report_type = "unknown"
    text_upper = extracted_text.upper()
    if "DAILY PROGRESS REPORT" in text_upper:
        report_type = "daily"
    elif re.search(
        r"DAILY REPORT\s*-\s*\d{1,2}\s+[A-Z]{3}",
        text_upper
    ):
        report_type = "monthly"
    print("REPORT TYPE:", report_type)
    total_labours_match = re.search(
        r"Total Labours on-site\s+(\d+)",
        extracted_text,
        re.IGNORECASE
    )
    monthly_total_labours = 0
    if total_labours_match:
        monthly_total_labours = int(
            total_labours_match.group(1)
        )
    print(
        "MONTHLY TOTAL LABOURS:",
        monthly_total_labours
    )

          
    lines = [
    line.strip()
    for line in extracted_text.split("\n")
    if line.strip()
    ]
    site = "Unknown Site"
                                  
    for i, line in enumerate(lines):
        if "DAILY PROGRESS REPORT" in line.upper():
            if i + 1 < len(lines):
                site = lines[i + 1]
            break
                             
    if site == "Unknown Site" and report_type == "monthly":
        for i, line in enumerate(lines):
            if "DAILY REPORT" in line.upper():
                if i + 1 < len(lines):
                    site = lines[i + 1].strip()
                break
    print("LINES 0-10:")
    for x in lines[:10]:
        print(repr(x))
    print("SITE FOUND:", site)

                
    contractors = re.findall(
    r"([A-Za-z0-9& ]+?)\(Count wise\)",
    extracted_text
    )
    contractors = [
        c.strip()
        for c in contractors
        ]
    print("CONTRACTORS:")
    print(contractors)
    contractor_daily_labour = {}
    contractor_daily_skilled = {}
    contractor_daily_unskilled = {}
    contractor_labour = {}

                    
    for idx, contractor in enumerate(contractors):
        vendor_match = re.search(
            rf"Vendor:\s*{re.escape(contractor)}.*?Labour \(By count\)",
            extracted_text,
            re.IGNORECASE | re.DOTALL
        )
        start = vendor_match.start() if vendor_match else -1
        current_vendor_end = start + len(f"Vendor: {contractor}")
        next_vendor = re.search(
            r"Vendor:",
            extracted_text[current_vendor_end:],
            re.IGNORECASE
        )
        print("CONTRACTOR:", contractor)
        print("START:", start)
        print(extracted_text[start:start+100])
        if next_vendor:
            print("NEXT VENDOR FOUND AT:", next_vendor.start())
            end=start + 1 + next_vendor.start()
            section=extracted_text[start:end]
        else:
            section = extracted_text[start:]
        skilled = 0
        unskilled = 0
        daily_attendance = {}
                             
        skilled_section = re.search(
        r"Skilled Labour(.*?)Unskilled Labour",
        section,
        re.DOTALL | re.IGNORECASE
        )
        if skilled_section:
            skilled = sum(
                int(x)
                for x in re.findall(
                    r"[A-Za-z ]+\s+(\d+)",
                skilled_section.group(1)
                )
            )
        unskilled_section = re.search(
            r"Unskilled Labour(.*?)(?:\d{1,2}(?:st|nd|rd|th)\s+[A-Za-z]+\s+\d{4}|$)",
            section,
            re.DOTALL | re.IGNORECASE
        )
        if unskilled_section:
            unskilled = sum(
                int(x)
                for x in re.findall(
                    r"[A-Za-z ]+\s+(\d+)",
                    unskilled_section.group(1)
                )
            ) 
                              
        if report_type == "monthly":
            skilled = 0
            unskilled = 0

                      
            mason_match = re.search(
                r"(?m)^Mason\s+(\d+)\s*P",
                section,
                re.IGNORECASE
            )
            helper_match = re.search(
                r"(?m)^Helper\s+(\d+)\s*P",
                section,
                re.IGNORECASE
            )
            if mason_match:
                skilled += int(mason_match.group(1))
            if helper_match:
                unskilled += int(helper_match.group(1))

                      
            skilled_match = re.search(
                r"(?m)^Skilled\s+(\d+)\s*P",
                section,
                re.IGNORECASE

            )
            unskilled_match = re.search(
                r"(?m)^Unskilled\s+(\d+)\s*P",
                section,
                re.IGNORECASE
            )
            if skilled_match:
                skilled += int(skilled_match.group(1))
            if unskilled_match:
                unskilled += int(unskilled_match.group(1))
            print("SKILLED MATCH:", skilled_match.group(1) if skilled_match else None)
            print("UNSKILLED MATCH:", unskilled_match.group(1) if unskilled_match else None)

                      
            daily_wages_match = re.search(
                r"Daily wages\s+(\d+)\s*P",
                section,
                re.IGNORECASE
            )
            if (
                daily_wages_match
                and skilled == 0
                and unskilled == 0
            ):
                skilled = int(
                    daily_wages_match.group(1)
                )
        print("SECTION TEXT:")
        print(section[:1000])
        print("CONTRACTOR:", contractor)
     
        print("SKILLED:", skilled)
        print("UNSKILLED:", unskilled)
        print("=" * 50)
        daily_records_match = re.search(
            r"Daily Records(.*?)(?:Work Updates|$)",
            section,
            re.DOTALL | re.IGNORECASE
        )
        if daily_records_match:
            daily_text = daily_records_match.group(1)
            blocks = re.split(
                r"(?=Labour\s+(?:Total\s+)?\d+\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC))",
                daily_text,
                flags=re.IGNORECASE
            )
        else:
             blocks = []
        contractor_daily_labour[contractor] = {}
        contractor_daily_skilled[contractor] = {}
        contractor_daily_unskilled[contractor] = {}
        for block in blocks:
            attendance_part = block.split("INVENTORY")[0]
            dates = re.findall(
                r"(\d+)\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)",
                attendance_part,
                re.IGNORECASE
            )
            week_dates = [
                (int(day), month.upper())
                for day, month in dates
            ]
            print("CONTRACTOR:", contractor)
            print(attendance_part[:1000])
            if "Daily wages" in attendance_part:
                print("FOUND DAILY WAGES")
            print(attendance_part)
            attendance_rows = []
            for line in attendance_part.splitlines():
                line = re.sub(r"\s+", " ", line.strip())
                if not line:
                    continue
                match_with_p = re.match(
                    r"^([A-Za-z][A-Za-z\s&/-]*?)\s+\d+\s+P\s+((?:\d+\s*)+)$",
                    line,
                    re.IGNORECASE
                )
                if match_with_p:
                    attendance_rows.append(
                        (
                            match_with_p.group(1).strip(),
                            match_with_p.group(2).strip()
                        )
                    )
                    continue
                match_without_p = re.match(
                    r"^([A-Za-z][A-Za-z\s&/-]*?)\s+((?:\d+\s*)+)$",
                    line,
                    re.IGNORECASE
                )
                if match_without_p:
                    values = re.findall(
                        r"\d+",
                        match_without_p.group(2)
                    )
                    if len(values) == len(week_dates):
                        attendance_rows.append(
                            (
                                match_without_p.group(1).strip(),
                                match_without_p.group(2).strip()
                            )
                        )
            print(attendance_part)
            print("CONTRACTOR:", contractor)
            SKILLED_TYPES = [
                "Mason",
                "Skilled",
                "Semi Skilled",
                "Daily Wages",
                "Labour"
            ]
            UNSKILLED_TYPES = [
                "Helper",
                "Unskilled"
            ]
            for row_index, row in enumerate(attendance_rows):
                labour_type = row[0].strip().title()
                values = [
                    int(x)
                    for x in re.findall(r"\d+", row[1])
                ]
                print("CONTRACTOR:", contractor)
                values = values[:len(week_dates)]
                for (day, month), count in zip(week_dates,values):
                    date_key = f"{ordinal(day)} {month.title()} 2026"
                    contractor_daily_labour[contractor][date_key] = (
                        contractor_daily_labour[contractor].get(
                            date_key,
                            0
                        ) + count
                    )
                    if labour_type in SKILLED_TYPES:
                        contractor_daily_skilled[contractor][date_key] = (
                            contractor_daily_skilled[contractor].get(
                                date_key,
                                0
                            ) + count
                        )
                        print(
                        "ADDING SKILLED",
                        contractor,
                        date_key,
                        count
                        )
                    elif labour_type in UNSKILLED_TYPES:
                        contractor_daily_unskilled[contractor][date_key] = (
                            contractor_daily_unskilled[contractor].get(
                                date_key,
                                0
                            ) + count
                        )
                        print(
                            "SKILLED DICT:",
                            contractor,
                            contractor_daily_skilled[contractor]
                        )
        if skilled == 0 and unskilled == 0:
            contractor_labour[contractor] = {
                "skilled": sum(
                    contractor_daily_skilled[contractor].values()
                ),
                "unskilled": sum(
                    contractor_daily_unskilled[contractor].values()
                )
            }
        else:
            contractor_labour[contractor] = {
                "skilled": skilled,
                "unskilled": unskilled
            }          
        print(
        contractor,
        skilled,
        unskilled
        )
        
        
                           

                                                                                                    

                         

                           
                  
                         
                   
       

                                           
                    

    records = []

                           

                         

                                     

                                            

                            
                          
                 
                      
                   

                            
                     
                 
                      
                   

                                    
    current_date = ""
    work_updates = extracted_text.split("Work Updates")[-1]

    records = []
    current_contractor = ""
    lines = work_updates.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if "Count wise" in line:
            print("RAW",repr(line))
            current_contractor=line
            current_contractor = re.sub(r"\(Count wise\)","", current_contractor).strip()
            print("CONTRACTOR FOUND:", current_contractor)
        date_match = re.search(
        r"\d{1,2}(?:st|nd|rd|th)\s+[A-Za-z]+\s+\d{4}",
        line
        )
        if date_match:
            current_date = date_match.group()
            print(
                "CURRENT:",
                current_contractor,
                "|",
                current_date
            )
        if "Overall Remarks-" in line:
            activity_block = line
            j = i + 1
            while j < len(lines):
                next_line = lines[j].strip()
                if "Powered by getpowerplay.in" in next_line:
                    break
                if re.search(
                    r"\d{1,2}(?:st|nd|rd|th)\s+[A-Za-z]+\s+\d{4}",
                    next_line
                ):
                    break

                if "Count wise" in next_line:
                    break

                activity_block += " " + next_line
                j += 1
            print(activity_block)
            quantities = re.findall(
                r"=\s*(\d+\.\d+)",
                activity_block
            )
            quantity = sum(
                float(q)
                for q in quantities
            )
            full_remark = activity_block.replace(
                "Overall Remarks-",
                ""
            ).strip()
            print("FULL REMARK:", full_remark)
            print("QUANTITIES FOUND:", quantities)
            activity = activity_block.replace(
                "Overall Remarks-",""
            )
            activity = re.sub(
                r"Powered by getpowerplay\.in.*",
                "",
                activity,
                flags=re.IGNORECASE
            )
            activity = re.sub(
                r"-?\d+.*?=\s*\d+\.\d+\s*(?:sft|rft|cum|sqm)?","",
                activity,
                flags=re.IGNORECASE
            )
            activity = activity.strip(" -")
            print(
                "RECORD:",
                current_contractor,
                contractor_labour.get(current_contractor)
            )
            print(
                "DAILY LABOUR DICT:",
                contractor_daily_labour.get(
                    current_contractor,
                    {}
                )
            )
            print(
                "LABOUR FOR DATE:",
                contractor_daily_labour.get(
                    current_contractor,
                    {}
                ).get(
                    current_date,
                    0
                )
            )
            print("ACTIVITY:", activity)
            print("QUANTITY:", quantity)
            records.append({
                "date": current_date,
                "contractor": current_contractor,
                "quantity": full_remark,
                "quantity_numeric": quantity,
                "skilled": contractor_daily_skilled.get(
                    current_contractor,
                    {}
                ).get(
                    current_date,
                    0
                ),
                "unskilled": contractor_daily_unskilled.get(
                    current_contractor,
                    {}
                ).get(
                    current_date,
                    0
                )
            })
            print("NEW RECORDS BLOCK EXECUTED")
            i = j
            continue
        i += 1
    records.sort(
        key=lambda x: int(
            re.search(r"\d+", x["date"]).group()
            )
            )
    print("FINAL RECORDS:")
    print(records)
    print("RETURNING:")
    print("report_type =", report_type)
    print("monthly_total_labours =", monthly_total_labours)
    print("CONTRACTOR LABOUR:")
    print(contractor_labour)
    print(
        "TOTAL LABOURERS:",
        sum(
            x["skilled"] + x["unskilled"]
            for x in contractor_labour.values()
        )
    )
    print("CONTRACTOR LABOUR FINAL:")
    print(contractor_labour)
    contractor_summary = []
    for contractor, labour in contractor_labour.items():
        skilled = labour.get("skilled", 0)
        unskilled = labour.get("unskilled", 0)
        contractor_summary.append({
        "contractor": contractor,
        "skilled": skilled,
        "unskilled": unskilled,
        "total": skilled + unskilled
        })
    print(
    "SKILLED LABOUR:",
    sum(x["skilled"] for x in contractor_labour.values())
    )
    print(
    "UNSKILLED LABOUR:",
    sum(x["unskilled"] for x in contractor_labour.values())
    )
    print(
    "TOTAL LABOURERS:",
    sum(
        x["skilled"] + x["unskilled"]
        for x in contractor_labour.values()
        )
    )
    print("CONTRACTOR SUMMARY:", contractor_summary)
    return {
        "report_type": report_type,
        "site": site,
        "contractor": contractors,
        "type_of_work": "Contract",
        "skilled_labour": sum(
            x["skilled"]
            for x in contractor_labour.values()
        ),
        "unskilled_labour": sum(
            x["unskilled"]
            for x in contractor_labour.values()
        ),
        "total_labourers": sum(
            x["skilled"] + x["unskilled"]
            for x in contractor_labour.values()
        ),
        "contractor_summary": contractor_summary,
        "records": records
    }
                                                           
                 
                                                           
print("HELLO WORK ORDERS")
@app.post("/upload-work-order/{project_id}")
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

        print("=" * 60)
        print("SELECTED PROJECT")
        print("PROJECT ID:", db_project_id)
        print("PROJECT NAME:", db_project_name)
        print("=" * 60)

                                                               
                     
                                                               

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

        print("=" * 60)
        print("WORK ORDER TEXT")
        print("=" * 60)
        print(extracted_text)

                                                               
                                      
                                                               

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

                    
                                                                 
         
                                   
         
                       
                         

        if pdf_project_name:
            print("PROJECT IN PDF:", pdf_project_name)
            print("PROJECT IN DATABASE:", db_project_name)

                                                               
                           
                                                               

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

                                                               
                               
                                                               

        print("=" * 60)
        print("FINAL WORK ORDER DATA")
        print("=" * 60)

        print("DATABASE PROJECT ID:", db_project_id)
        print("DATABASE PROJECT NAME:", db_project_name)

        print("PDF PROJECT NAME:", pdf_project_name)

        print("WORK ORDER:", work_order_number)
        print("CONTRACTOR:", contractor)
        print("PHONE:", phone)
        print("STATUS:", status)
        print("DATE:", work_order_date)
        print("TOTAL:", total_amount)

        print("=" * 60)

                                                               
                             
                                                               
         
                    
                                                  
         
                    
         
                                  
         
             
         
                                  
         
                                          
         
                                                       
                           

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

        print("=" * 60)
        print("WORK ORDER UPLOADED SUCCESSFULLY")
        print("DATABASE ID:", work_order_id)
        print("PROJECT ID:", db_project_id)
        print("PROJECT NAME:", db_project_name)
        print("WORK ORDER:", work_order_number)
        print("=" * 60)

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

        print("UPLOAD WORK ORDER ERROR:", str(e))

        raise HTTPException(
            status_code=500,
            detail=f"Failed to upload work order: {str(e)}"
        )

    finally:
        conn.close()
@app.get("/work-orders/{project_id}")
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
@app.get("/work-order/{work_order_id}")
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

@app.delete("/work-orders/{work_order_id}")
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
class GeneratedWorkOrderItem(BaseModel):
    sl_no: str = ""
    boq_row_id: str = ""
    description: str = ""
    unit: str = ""
    quantity: float = 0
    boq_rate: float = 0
    negotiable_rate: float = 0
    approved_rate: float = 0
    amount: float = 0
class GeneratedWorkOrderMaterial(BaseModel):
    material_id: int
    quantity: float = 0
class GenerateWorkOrderRequest(BaseModel):

    project_id: str

    contractor_name: str

    start_date: str

    end_date: str

    negotiable_rate: float

    approved_rate: float

    items: list[GeneratedWorkOrderItem]

    materials: list[GeneratedWorkOrderMaterial] = []
@app.get("/site-engineer/approved-work-orders")
def get_approved_work_orders():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT
                id,
                project_id,
                contractor_name,
                rate,
                approved_rate,
                start_date,
                end_date,
                status,
                created_at
            FROM generated_work_orders
            WHERE status = ?
            ORDER BY id DESC
        """, ("Approved",))

        work_orders = cursor.fetchall()

        return [dict(work_order) for work_order in work_orders]

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        conn.close()
@app.get("/used-boq-items/{project_id}")
def get_used_boq_items(project_id: str):
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT DISTINCT gwoi.sl_no, gwoi.boq_row_id
            FROM generated_work_order_items gwoi
            JOIN generated_work_orders gwo
                ON gwoi.generated_work_order_id = gwo.id
            WHERE gwo.project_id = ?
        """, (project_id,))

        rows = cursor.fetchall()
        used_boq_items = sorted({
            str(row[0]).strip()
            for row in rows
            if row[0] is not None and str(row[0]).strip()
        })
        used_boq_row_ids = sorted({
            str(row[1]).strip()
            for row in rows
            if row[1] is not None and str(row[1]).strip()
        })
        legacy_used_boq_items = sorted({
            str(row[0]).strip()
            for row in rows
            if row[1] is None and row[0] is not None and str(row[0]).strip()
        })

        return {
            "used_boq_items": used_boq_items,
            "used_boq_row_ids": used_boq_row_ids,
            "legacy_used_boq_items": legacy_used_boq_items
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load used BOQ items: {str(e)}"
        )
    finally:
        conn.close()



@app.post("/generated-work-orders")
def create_generated_work_order(data: GenerateWorkOrderRequest):

    if not data.contractor_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Contractor name is required"
        )

    if data.negotiable_rate <= 0:
        raise HTTPException(
            status_code=400,
            detail="Negotiable rate must be greater than zero"
        )

    if data.approved_rate <= 0:
        raise HTTPException(
            status_code=400,
            detail="Approved rate must be greater than zero"
        )

    if not data.start_date.strip():
        raise HTTPException(
            status_code=400,
            detail="Start date is required"
        )

    if not data.end_date.strip():
        raise HTTPException(
            status_code=400,
            detail="End date is required"
        )

    if data.end_date < data.start_date:
        raise HTTPException(
            status_code=400,
            detail="End date cannot be before start date"
        )

    if not data.items:
        raise HTTPException(
            status_code=400,
            detail="At least one BOQ item must be selected"
        )

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute("BEGIN IMMEDIATE")

        requested_sl_nos = [str(item.sl_no).strip() for item in data.items]
        requested_row_ids = [str(item.boq_row_id).strip() for item in data.items]

        if any(not sl_no for sl_no in requested_sl_nos):
            raise HTTPException(
                status_code=400,
                detail="Every selected BOQ item must have a BOQ number."
            )

        if any(not row_id for row_id in requested_row_ids):
            raise HTTPException(
                status_code=400,
                detail="BOQ row identity is missing. Refresh the BOQ page and select the items again."
            )

        if len(requested_row_ids) != len(set(requested_row_ids)):
            raise HTTPException(
                status_code=400,
                detail="The same BOQ row cannot be selected more than once."
            )

        placeholders = ",".join(["?"] * len(requested_row_ids))
        cursor.execute(
            f"""
            SELECT DISTINCT gwoi.boq_row_id
            FROM generated_work_order_items gwoi
            JOIN generated_work_orders gwo
                ON gwoi.generated_work_order_id = gwo.id
            WHERE gwo.project_id = ?
              AND gwoi.boq_row_id IN ({placeholders})
            """,
            [data.project_id] + requested_row_ids
        )
        already_used_ids = {
            str(row[0]).strip()
            for row in cursor.fetchall()
            if row[0] is not None
        }

                                                                          
                                                                          
                                                                      
        legacy_sl_nos = sorted(set(requested_sl_nos))
        legacy_placeholders = ",".join(["?"] * len(legacy_sl_nos))
        cursor.execute(
            f"""
            SELECT DISTINCT CAST(gwoi.sl_no AS TEXT)
            FROM generated_work_order_items gwoi
            JOIN generated_work_orders gwo
                ON gwoi.generated_work_order_id = gwo.id
            WHERE gwo.project_id = ?
              AND gwoi.boq_row_id IS NULL
              AND CAST(gwoi.sl_no AS TEXT) IN ({legacy_placeholders})
            """,
            [data.project_id] + legacy_sl_nos
        )
        legacy_used_sl_nos = {
            str(row[0]).strip() for row in cursor.fetchall()
        }

        if already_used_ids or legacy_used_sl_nos:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Some selected BOQ rows have already been used. "
                    "Remove the locked rows and try again."
                )
            )


        material_allocations = []

        for material in data.materials:

            if material.quantity < 0:
                raise HTTPException(
                    status_code=400,
                    detail="Material quantity cannot be negative"
                )

            if material.quantity == 0:
                continue

            cursor.execute("""
                SELECT
                    id,
                    name,
                    unit,
                    quantity
                FROM materials
                WHERE id = ?
            """, (material.material_id,))

            material_row = cursor.fetchone()

            if not material_row:
                raise HTTPException(
                    status_code=400,
                    detail=f"Material with ID {material.material_id} was not found"
                )

            material_id, material_name, material_unit, available_quantity = material_row

            if material.quantity > available_quantity:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Insufficient {material_name} stock. "
                        f"Available: {available_quantity} {material_unit}."
                    )
                )

            material_allocations.append({
                "material_id": material_id,
                "quantity": material.quantity
            })

        cursor.execute("""
            INSERT INTO generated_work_orders (
                project_id,
                contractor_name,
                rate,
                approved_rate,
                start_date,
                end_date,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            data.project_id,
            data.contractor_name.strip(),
            sum(item.quantity * item.negotiable_rate for item in data.items),
            sum(item.quantity * item.approved_rate for item in data.items),
            data.start_date,
            data.end_date,
            "Pending Approval"
        ))

        work_order_id = cursor.lastrowid

                                                   
                                   
                                                   

        for item in data.items:

            if item.negotiable_rate < 0 or item.approved_rate < 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Rates cannot be negative for BOQ item {item.sl_no}."
                )

                                                                                 
            item_amount = item.quantity * item.approved_rate

            cursor.execute("""
                INSERT INTO generated_work_order_items (
                    generated_work_order_id,
                    sl_no,
                    boq_row_id,
                    description,
                    unit,
                    quantity,
                    boq_rate,
                    negotiable_rate,
                    approved_rate,
                    amount
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                work_order_id,
                item.sl_no,
                item.boq_row_id,
                item.description,
                item.unit,
                item.quantity,
                item.boq_rate,
                item.negotiable_rate,
                item.approved_rate,
                item_amount
            ))

                                                   
                                    
                              
                                                   

        for material in material_allocations:

            cursor.execute("""
                INSERT INTO generated_work_order_materials (
                    generated_work_order_id,
                    material_id,
                    quantity
                )
                VALUES (?, ?, ?)
            """, (
                work_order_id,
                material["material_id"],
                material["quantity"]
            ))

            cursor.execute("""
                UPDATE materials
                SET quantity = quantity - ?
                WHERE id = ?
            """, (
                material["quantity"],
                material["material_id"]
            ))

                                                   
                                    
                                                   

        conn.commit()

        return {
            "message": "Work Order generated successfully",
            "work_order_id": work_order_id
        }

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:
        conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Could not generate work order: {str(e)}"
        )

    finally:
        conn.close()
@app.get("/generated-work-orders/{project_id}")
def get_generated_work_orders(project_id: str):
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            SELECT
                id,
                project_id,
                contractor_name,
                rate,
                approved_rate,
                start_date,
                end_date,
                status,
                created_at
            FROM generated_work_orders
            WHERE project_id = ?
            ORDER BY id DESC
            """,
            (project_id,)
        )

        work_orders = cursor.fetchall()

        result = []

        for work_order in work_orders:

            work_order_data = dict(work_order)

            cursor.execute(
                """
                SELECT
                    id,
                    sl_no,
                    boq_row_id,
                    description,
                    unit,
                    quantity,
                    boq_rate,
                    negotiable_rate,
                    approved_rate,
                    amount
                FROM generated_work_order_items
                WHERE generated_work_order_id = ?
                """,
                (work_order["id"],)
            )

            items = [
                dict(item)
                for item in cursor.fetchall()
            ]

            work_order_data["items"] = items

            result.append(work_order_data)

        return result

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        conn.close()
@app.get("/used-boq-items/{project_id}")
def get_used_boq_items(project_id: str):
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT DISTINCT gwoi.sl_no, gwoi.boq_row_id
            FROM generated_work_order_items gwoi
            JOIN generated_work_orders gwo
                ON gwoi.generated_work_order_id = gwo.id
            WHERE gwo.project_id = ?
        """, (project_id,))

        rows = cursor.fetchall()
        used_boq_items = sorted({
            str(row[0]).strip()
            for row in rows
            if row[0] is not None and str(row[0]).strip()
        })
        used_boq_row_ids = sorted({
            str(row[1]).strip()
            for row in rows
            if row[1] is not None and str(row[1]).strip()
        })
        legacy_used_boq_items = sorted({
            str(row[0]).strip()
            for row in rows
            if row[1] is None and row[0] is not None and str(row[0]).strip()
        })

        return {
            "used_boq_items": used_boq_items,
            "used_boq_row_ids": used_boq_row_ids,
            "legacy_used_boq_items": legacy_used_boq_items
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load used BOQ items: {str(e)}"
        )
    finally:
        conn.close()



@app.get("/generated-work-orders")
def get_generated_work_orders():

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            project_id,
            contractor_name,
            rate,
            duration,
            status,
            created_at
        FROM generated_work_orders
        ORDER BY id DESC
    """)

    orders = cursor.fetchall()

    conn.close()

    return [dict(order) for order in orders]
@app.get("/generated-work-order/{work_order_id}")
def get_generated_work_order(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

                                   
                
                                   

    cursor.execute("""
        SELECT *
        FROM generated_work_orders
        WHERE id = ?
    """, (work_order_id,))

    order = cursor.fetchone()

    if not order:
        conn.close()
        raise HTTPException(
            status_code=404,
            detail="Generated Work Order not found"
        )

                                   
               
                                   

    cursor.execute("""
        SELECT
            id,
            sl_no,
            boq_row_id,
            description,
            unit,
            quantity,
            boq_rate,
            negotiable_rate,
            approved_rate,
            amount
        FROM generated_work_order_items
        WHERE generated_work_order_id = ?
        ORDER BY id
    """, (work_order_id,))

    items = cursor.fetchall()

                                   
                         
                                   

    cursor.execute("""
        SELECT
            generated_work_order_materials.id,
            generated_work_order_materials.material_id,
            materials.name,
            materials.unit,
            generated_work_order_materials.quantity
        FROM generated_work_order_materials
        JOIN materials
            ON materials.id =
               generated_work_order_materials.material_id
        WHERE generated_work_order_materials.generated_work_order_id = ?
        ORDER BY generated_work_order_materials.id
    """, (work_order_id,))

    materials = cursor.fetchall()

    conn.close()

    return {
        "header": dict(order),
        "items": [dict(item) for item in items],
        "materials": [dict(material) for material in materials]
    }
                                                              
                     
                                                              

@app.get("/work-orders/{work_order_id}/area-progress")
def get_area_progress(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
                                 
        cursor.execute("""
            SELECT id
            FROM generated_work_orders
            WHERE id = ?
        """, (work_order_id,))

        work_order = cursor.fetchone()

        if not work_order:
            raise HTTPException(
                status_code=404,
                detail="Generated Work Order not found"
            )

                                       
        cursor.execute("""
            SELECT
                p.id,
                p.generated_work_order_id,
                p.generated_work_order_item_id,
                p.entry_date,
                p.area_covered,
                p.remarks,
                p.created_at,
                i.sl_no,
                i.description,
                i.unit,
                i.quantity AS total_area
            FROM generated_work_area_progress p
            JOIN generated_work_order_items i
                ON i.id = p.generated_work_order_item_id
            WHERE p.generated_work_order_id = ?
            ORDER BY p.created_at DESC, p.id DESC
        """, (work_order_id,))

        entries = cursor.fetchall()

        return [dict(entry) for entry in entries]

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load area progress: {str(e)}"
        )

    finally:
        conn.close()
                                                              
                                 
                                                              

@app.post("/work-orders/{work_order_id}/area-progress")
def add_area_progress(
    work_order_id: int,
    data: dict
):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
                                                              
                          
                                                              

        cursor.execute("""
            SELECT id
            FROM generated_work_orders
            WHERE id = ?
        """, (work_order_id,))

        work_order = cursor.fetchone()

        if not work_order:
            raise HTTPException(
                status_code=404,
                detail="Generated Work Order not found"
            )

                                                              
                    
                                                              

        item_id = data.get("generated_work_order_item_id")
        entry_date = data.get("entry_date")
        area_covered = data.get("area_covered")
        remarks = data.get("remarks", "")

        if not item_id:
            raise HTTPException(
                status_code=400,
                detail="BOQ item is required"
            )

        if not entry_date:
            raise HTTPException(
                status_code=400,
                detail="Date is required"
            )

        try:
            area_covered = float(area_covered)
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=400,
                detail="Area Covered must be a valid number"
            )

        if area_covered <= 0:
            raise HTTPException(
                status_code=400,
                detail="Area Covered must be greater than 0"
            )

                                                              
                                   
                                                              

        cursor.execute("""
            SELECT
                id,
                quantity
            FROM generated_work_order_items
            WHERE id = ?
              AND generated_work_order_id = ?
        """, (item_id, work_order_id))

        item = cursor.fetchone()

        if not item:
            raise HTTPException(
                status_code=404,
                detail="BOQ item not found in this work order"
            )

        total_area = float(item["quantity"] or 0)

                                                              
                                   
                                                              

        cursor.execute("""
            SELECT COALESCE(SUM(area_covered), 0)
            FROM generated_work_area_progress
            WHERE generated_work_order_id = ?
              AND generated_work_order_item_id = ?
        """, (work_order_id, item_id))

        already_covered = float(cursor.fetchone()[0] or 0)

        remaining_area = total_area - already_covered

                                                              
                                         
                                                              

        if area_covered > remaining_area:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Area Covered cannot exceed remaining area. "
                    f"Remaining area: {remaining_area:.2f}"
                )
            )

                                                              
                            
                                                              

        cursor.execute("""
            INSERT INTO generated_work_area_progress (
                generated_work_order_id,
                generated_work_order_item_id,
                entry_date,
                area_covered,
                remarks
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            work_order_id,
            item_id,
            entry_date,
            area_covered,
            remarks.strip() if isinstance(remarks, str) else ""
        ))

        conn.commit()

        new_id = cursor.lastrowid

        return {
            "message": "Area progress added successfully",
            "id": new_id,
            "total_area": total_area,
            "area_covered": already_covered + area_covered,
            "remaining_area": total_area - (already_covered + area_covered)
        }

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:
        conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Could not add area progress: {str(e)}"
        )

    finally:
        conn.close()
                                                              
                              
                                                              

@app.delete("/work-orders/area-progress/{entry_id}")
def delete_area_progress(entry_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT id
            FROM generated_work_area_progress
            WHERE id = ?
        """, (entry_id,))

        entry = cursor.fetchone()

        if not entry:
            raise HTTPException(
                status_code=404,
                detail="Area progress entry not found"
            )

        cursor.execute("""
            DELETE FROM generated_work_area_progress
            WHERE id = ?
        """, (entry_id,))

        conn.commit()

        return {
            "message": "Area progress deleted successfully"
        }

    except HTTPException:
        conn.rollback()
        raise

    except Exception as e:
        conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Could not delete area progress: {str(e)}"
        )

    finally:
        conn.close()
@app.get("/site-engineer/pending-work-orders")
def get_pending_work_orders():

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT
                id,
                project_id,
                contractor_name,
                rate,
                approved_rate,
                start_date,
                end_date,
                status,
                created_at
            FROM generated_work_orders
            WHERE status = ?
            ORDER BY id DESC
        """, ("Pending Approval",))

        work_orders = cursor.fetchall()

        return [dict(work_order) for work_order in work_orders]

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        conn.close()
@app.get("/site-engineer/approved-work-orders")
def get_approved_work_orders():

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT
                id,
                project_id,
                contractor_name,
                rate,
                approved_rate,
                start_date,
                end_date,
                status,
                created_at
            FROM generated_work_orders
            WHERE status = ?
            ORDER BY id DESC
        """, ("Approved",))

        work_orders = cursor.fetchall()

        return [dict(work_order) for work_order in work_orders]

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        conn.close()
@app.put("/site-engineer/work-orders/{work_order_id}/approve")
def approve_generated_work_order(
    work_order_id: int,
    data: ApproveWorkOrderRequest
):
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
                                                               
                        
                                                               

        cursor.execute("""
            SELECT
                id,
                project_id,
                contractor_name,
                start_date,
                end_date,
                status,
                created_at
            FROM generated_work_orders
            WHERE id = ?
        """, (work_order_id,))

        work_order = cursor.fetchone()

        if not work_order:
            raise HTTPException(
                status_code=404,
                detail="Work Order not found"
            )

        if work_order["status"] != "Pending Approval":
            raise HTTPException(
                status_code=400,
                detail="Only pending work orders can be approved"
            )

        project_id = work_order["project_id"]

        contractor_name = (
            work_order["contractor_name"] or ""
        ).strip()

                                                               
                            
                                                               

        cursor.execute("""
            SELECT
                project_name,
                location
            FROM project_master
            WHERE project_id = ?
        """, (project_id,))

        project = cursor.fetchone()

        if project:
            site = (
                project["location"]
                or project["project_name"]
                or project_id
            )
        else:
            site = project_id

                                                               
                       
                                                               

        cursor.execute("""
            SELECT
                id,
                sl_no,
                description,
                unit,
                quantity
            FROM generated_work_order_items
            WHERE generated_work_order_id = ?
            ORDER BY id
        """, (work_order_id,))

        boq_items = cursor.fetchall()

        if not boq_items:
            raise HTTPException(
                status_code=400,
                detail="No BOQ items found for this Work Order"
            )

    
                                                                       
                            
                                                               

        approved_at = datetime.now().strftime(
            "%Y-%m-%d %H:%M:%S"
        )

        cursor.execute("""
            UPDATE generated_work_orders
            SET
                status = ?,
                skilled_workers = ?,
                unskilled_workers = ?,
                semi_skilled_workers = ?,
                remark = ?,
                approved_at = ?
            WHERE id = ?
        """, (
            "Approved",
            int(data.skilled_workers or 0),
            int(data.unskilled_workers or 0),
            int(data.semi_skilled_workers or 0),
            data.remark.strip(),
            approved_at,
            work_order_id
        ))

        conn.commit()

        return {
            "message": "Work Order approved successfully"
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
@app.post("/material-consumption")
def save_material_consumption(data: dict):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:

        work_order_id = int(data["work_order_id"])
        entry_date = data["entry_date"]

        materials = data.get("materials", [])

        if not materials:
            raise HTTPException(
                status_code=400,
                detail="No material consumption entered"
            )

        for material in materials:

            material_id = int(
                material["material_id"]
            )

            consumed_qty = float(
                material.get("consumed_qty", 0)
            )

            remarks = material.get(
                "remarks",
                ""
            )

            if consumed_qty < 0:
                raise HTTPException(
                    status_code=400,
                    detail="Consumed quantity cannot be negative"
                )

            if consumed_qty == 0:
                continue

            cursor.execute("""
                SELECT quantity
                FROM generated_work_order_materials
                WHERE generated_work_order_id = ?
                  AND material_id = ?
            """, (
                work_order_id,
                material_id
            ))

            allocation = cursor.fetchone()

            if not allocation:
                raise HTTPException(
                    status_code=400,
                    detail="Material is not allocated to this work order"
                )

            allocated_qty = float(
                allocation[0]
            )

            cursor.execute("""
                SELECT COALESCE(
                    SUM(material_consumed_qty),
                    0
                )
                FROM generated_material_consumption
                WHERE generated_work_order_id = ?
                  AND material_id = ?
            """, (
                work_order_id,
                material_id
            ))

            consumed_before = float(
                cursor.fetchone()[0]
            )

            remaining_qty = (
                allocated_qty
                - consumed_before
            )

            if consumed_qty > remaining_qty + 1e-9:

                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Cannot consume {consumed_qty}. "
                        f"Only {max(remaining_qty, 0)} remains."
                    )
                )

            cursor.execute("""
                INSERT INTO generated_material_consumption (
                    generated_work_order_id,
                    material_id,
                    entry_date,
                    material_consumed_qty,
                    remarks
                )
                VALUES (?, ?, ?, ?, ?)
            """, (
                work_order_id,
                material_id,
                entry_date,
                consumed_qty,
                remarks
            ))

        conn.commit()

        return {
            "message": "Material consumption saved successfully"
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
@app.delete("/material-consumption/all/{work_order_id}")
def delete_all_material_consumption(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute("""
            DELETE FROM generated_material_consumption
            WHERE generated_work_order_id = ?
        """, (work_order_id,))

        deleted_count = cursor.rowcount

        conn.commit()

        return {
            "message": "All material consumption entries deleted successfully",
            "deleted_count": deleted_count
        }

    except Exception as e:
        conn.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        conn.close()
@app.get("/material-consumption/{work_order_id}")
def get_material_consumption(work_order_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:

        cursor.execute("""
            SELECT
                gmc.id,
                gmc.generated_work_order_id,
                gmc.material_id,
                gmc.entry_date,
                gmc.material_consumed_qty,
                gmc.remarks,
                gmc.created_at,

                m.name AS material_name,
                m.unit AS material_unit,

                gwm.quantity AS allocated_quantity,

                (
                    gwm.quantity -
                    (
                        SELECT COALESCE(
                            SUM(gmc2.material_consumed_qty),
                            0
                        )
                        FROM generated_material_consumption gmc2
                        WHERE
                            gmc2.generated_work_order_id =
                                gmc.generated_work_order_id

                            AND

                            gmc2.material_id =
                                gmc.material_id
                    )
                ) AS remaining_quantity

            FROM generated_material_consumption gmc

            JOIN materials m
                ON m.id = gmc.material_id

            JOIN generated_work_order_materials gwm
                ON gwm.generated_work_order_id =
                    gmc.generated_work_order_id

                AND gwm.material_id =
                    gmc.material_id

            WHERE gmc.generated_work_order_id = ?

            ORDER BY
                gmc.entry_date DESC,
                gmc.id DESC
        """, (work_order_id,))

        rows = cursor.fetchall()

        return [
            dict(row)
            for row in rows
        ]

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=f"Could not load material consumption: {str(e)}"
        )

    finally:
        conn.close()
@app.delete("/material-consumption/{entry_id}")
def delete_material_entry(entry_id: int):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:

        cursor.execute("""
            DELETE FROM generated_material_consumption
            WHERE id = ?
        """, (entry_id,))

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Consumption entry not found"
            )

        conn.commit()

        return {
            "message": "Entry deleted successfully"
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
@app.post("/login")
def login(data: LoginRequest):
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT name, password_hash, role
        FROM users
        WHERE user_id = ?
        """,
        (data.user_id,)
    )
    user = cursor.fetchone()
    conn.close()
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials"
        )
    name, password_hash, role = user
    if not bcrypt.checkpw(
        data.password.encode(),
        password_hash.encode()
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials"
        )
    return {
            "success": True,
            "name": name,
            "role": role
    }

                                                              
                                
                                                                
                                                              

@app.get("/materials")
def get_materials():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, name, unit, quantity
            FROM materials
            ORDER BY id
        """)
        return [dict(row) for row in cursor.fetchall()]
    except sqlite3.Error as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load materials: {str(e)}"
        )
    finally:
        conn.close()
@app.post("/materials", status_code=201)
def add_material(data: MaterialCreate):

    name = data.name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Material name is required"
        )

    conn = sqlite3.connect(DATABASE_PATH)

    try:
        cursor = conn.cursor()

        cursor.execute(
            "INSERT INTO materials (name, unit, quantity) VALUES (?, ?, ?)",
            (name, "", 0)
        )

        conn.commit()

        return {
            "message": "Material added successfully",
            "id": cursor.lastrowid,
            "name": name
        }

    except sqlite3.IntegrityError as e:
        conn.rollback()
        raise HTTPException(
            status_code=400,
            detail=f"Database constraint error: {str(e)}"
        )

    except sqlite3.Error as e:
        conn.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Could not add material: {str(e)}"
        )

    finally:
        conn.close()
@app.put("/materials/{material_id}")
def update_material(material_id: int, data: MaterialUpdate):
    name = data.name.strip()
    unit = data.unit.strip()

    if not name:
        raise HTTPException(status_code=400, detail="Material name is required")
    if not unit:
        raise HTTPException(status_code=400, detail="Unit is required")
    if data.quantity < 0:
        raise HTTPException(status_code=400, detail="Quantity cannot be negative")

    conn = sqlite3.connect(DATABASE_PATH)
    try:
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE materials SET name = ?, unit = ?, quantity = ? WHERE id = ?",
            (name, unit, data.quantity, material_id),
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Material not found")
        conn.commit()
        return {"message": "Material updated successfully"}
    except HTTPException:
        conn.rollback()
        raise
    except sqlite3.IntegrityError:
        conn.rollback()
        raise HTTPException(status_code=400, detail="Material already exists or violates a database constraint")
    except sqlite3.Error as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Could not update material: {str(e)}")
    finally:
        conn.close()


@app.delete("/delete-boq/{project_id}")
def delete_boq(project_id: str):
    """Delete the uploaded BOQ Excel file(s) for one project."""

    project_folder = _boq_project_folder(project_id)
    files = _boq_list_files(project_id)

    if not files:
        raise HTTPException(
            status_code=404,
            detail=f"No BOQ file found for project {project_id}"
        )

    deleted_files = []

    try:
        for filename in files:
            file_path = os.path.join(project_folder, filename)

            if os.path.isfile(file_path):
                os.remove(file_path)
                deleted_files.append(filename)

                                                           
        try:
            os.rmdir(project_folder)
        except OSError:
                                                         
            pass

        return {
            "message": f"BOQ deleted successfully for project {project_id}",
            "project_id": project_id,
            "deleted_files": deleted_files
        }

    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not delete BOQ files: {exc}"
        )

@app.delete("/materials/{material_id}")
def delete_material(material_id: int):
    conn = sqlite3.connect(DATABASE_PATH)
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM materials WHERE id = ?", (material_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Material not found")
        conn.commit()
        return {"message": "Material deleted successfully"}
    except HTTPException:
        conn.rollback()
        raise
    except sqlite3.IntegrityError:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail="This material is linked to existing work orders or consumption records and cannot be deleted.",
        )
    except sqlite3.Error as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Could not delete material: {str(e)}")
    finally:
        conn.close()


@app.get("/debug/routes")
def debug_registered_routes():
    """Temporary helper to verify which routes this app has registered."""
    routes = [
        {
            "path": route.path,
            "methods": sorted(getattr(route, "methods", []) or []),
        }
        for route in app.routes
        if hasattr(route, "path")
    ]
    return sorted(routes, key=lambda item: (item["path"], item["methods"]))


                                                              
                                                  
 
                                                          
 
               
                                          
                                                  
                                                              
                                                                 
                                                                
 
            
                                                           
                                                         
                                                         
                                                             
                                                              

@app.get("/owner/material-overview")
def owner_material_overview():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
                                                              
                            
                                                              
        cursor.execute("""
            SELECT
                COUNT(*) AS project_count,
                COALESCE(
                    SUM(
                        CASE
                            WHEN LOWER(TRIM(COALESCE(status, ''))) = 'active'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS active_project_count
            FROM project_master
        """)
        project_summary = dict(cursor.fetchone())

                                                              
                           
                                                              
        cursor.execute("""
            SELECT COUNT(*) AS material_count
            FROM materials
        """)
        material_count = cursor.fetchone()["material_count"] or 0

                                                              
                             
                                                              
        cursor.execute("""
            SELECT COUNT(*) AS work_order_count
            FROM generated_work_orders
        """)
        work_order_count = cursor.fetchone()["work_order_count"] or 0

                                                              
                                    
                                                              
        cursor.execute("""
            SELECT COUNT(*) AS consumption_entry_count
            FROM generated_material_consumption
        """)
        consumption_entry_count = (
            cursor.fetchone()["consumption_entry_count"] or 0
        )

                                                              
                         
                                                              
        cursor.execute("""
            SELECT
                project_id,
                project_name,
                client_name,
                location,
                status
            FROM project_master
            ORDER BY project_name, project_id
        """)
        projects = [dict(row) for row in cursor.fetchall()]

                                                              
                                               
         
                                                      
                                                     
                                                              
        cursor.execute("""
            SELECT
                id,
                name,
                unit,
                quantity
            FROM materials
            ORDER BY name COLLATE NOCASE
        """)
        inventory = [dict(row) for row in cursor.fetchall()]

                                                              
                                                      
         
                                                             
                                                              
                                   
                                                              
        cursor.execute("""
            SELECT
                gwo.id AS work_order_id,
                gwo.project_id,
                COALESCE(pm.project_name, gwo.project_id)
                    AS project_name,
                COALESCE(pm.location, '') AS location,
                gwo.contractor_name,
                gwo.status,

                m.id AS material_id,
                m.name AS material_name,
                m.unit,

                SUM(gwm.quantity) AS allocated_quantity,

                COALESCE(
                    consumption.consumed_quantity,
                    0
                ) AS consumed_quantity,

                SUM(gwm.quantity) - COALESCE(
                    consumption.consumed_quantity,
                    0
                ) AS unconsumed_allocation,

                consumption.last_consumption_date

            FROM generated_work_order_materials AS gwm

            INNER JOIN generated_work_orders AS gwo
                ON gwo.id = gwm.generated_work_order_id

            LEFT JOIN project_master AS pm
                ON pm.project_id = gwo.project_id

            INNER JOIN materials AS m
                ON m.id = gwm.material_id

            LEFT JOIN (
                SELECT
                    generated_work_order_id,
                    material_id,
                    SUM(material_consumed_qty)
                        AS consumed_quantity,
                    MAX(entry_date)
                        AS last_consumption_date
                FROM generated_material_consumption
                GROUP BY
                    generated_work_order_id,
                    material_id
            ) AS consumption
                ON consumption.generated_work_order_id = gwo.id
                AND consumption.material_id = gwm.material_id

            GROUP BY
                gwo.id,
                gwo.project_id,
                pm.project_name,
                pm.location,
                gwo.contractor_name,
                gwo.status,
                m.id,
                m.name,
                m.unit,
                consumption.consumed_quantity,
                consumption.last_consumption_date

            ORDER BY
                pm.project_name,
                m.name,
                gwo.id DESC
        """)

        site_materials = [
            dict(row) for row in cursor.fetchall()
        ]

                                                              
                                        
                                                              
        cursor.execute("""
            SELECT
                gmc.id,
                gmc.generated_work_order_id AS work_order_id,
                gmc.entry_date,
                gmc.material_consumed_qty,
                gmc.remarks,

                m.id AS material_id,
                m.name AS material_name,
                m.unit,

                gwo.project_id,
                COALESCE(pm.project_name, gwo.project_id)
                    AS project_name,
                COALESCE(pm.location, '') AS location,
                gwo.contractor_name

            FROM generated_material_consumption AS gmc

            INNER JOIN generated_work_orders AS gwo
                ON gwo.id = gmc.generated_work_order_id

            LEFT JOIN project_master AS pm
                ON pm.project_id = gwo.project_id

            INNER JOIN materials AS m
                ON m.id = gmc.material_id

            ORDER BY
                date(gmc.entry_date) DESC,
                gmc.id DESC

            LIMIT 500
        """)

        recent_consumption = [
            dict(row) for row in cursor.fetchall()
        ]

                                                              
                     
                                                              
        return {
            "summary": {
                "project_count": (
                    project_summary.get("project_count") or 0
                ),
                "active_project_count": (
                    project_summary.get("active_project_count") or 0
                ),
                "material_count": material_count,
                "work_order_count": work_order_count,
                "consumption_entry_count": consumption_entry_count
            },
            "projects": projects,
            "inventory": inventory,
            "site_materials": site_materials,
            "recent_consumption": recent_consumption,
            "data_limitations": [
                "Central inventory is the quantity currently stored in materials.quantity.",
                "Site allocations are taken from generated work-order material records.",
                "Unconsumed allocation is not a verified physical stock count.",
                "Purchase receipts, inter-site transfers, returns and physical stock verification are not currently recorded by this endpoint."
            ]
        }

    except sqlite3.Error as error:
        raise HTTPException(
            status_code=500,
            detail=(
                "Could not load owner material overview: "
                f"{str(error)}"
            )
        )

    finally:
        conn.close()
