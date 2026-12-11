import os
import sqlite3
import bcrypt

from core.config import DATABASE_PATH

def create_project_master_table():
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS project_master (
            project_id TEXT PRIMARY KEY,
            project_name TEXT NOT NULL,
            client_name TEXT NOT NULL,
            location TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Active'
        )
    """)

    conn.commit()
    conn.close()

def create_materials_table():
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS materials (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            unit TEXT NOT NULL DEFAULT '',
            quantity REAL NOT NULL DEFAULT 0
        )
    """)

    conn.commit()
    conn.close()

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
            # Existing accounts must not depend on bootstrap passwords being
            # present on every application restart.
            cursor.execute("""
                SELECT id FROM users WHERE user_id = ?
            """, (user_id,))

            if cursor.fetchone():
                continue

            if not password:
                raise RuntimeError(
                    f"Missing password environment variable required to create {user_id}"
                )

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
            approved_at TEXT,
            materials_deducted INTEGER NOT NULL DEFAULT 0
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

    cursor.execute("""
        CREATE INDEX IF NOT EXISTS idx_gwm_work_order_material
        ON generated_work_order_materials (generated_work_order_id, material_id)
    """)
    cursor.execute("""
        CREATE INDEX IF NOT EXISTS idx_gmc_work_order_material_date
        ON generated_material_consumption (generated_work_order_id, material_id, entry_date)
    """)
    cursor.execute("""
        CREATE INDEX IF NOT EXISTS idx_gmc_date_id
        ON generated_material_consumption (entry_date, id)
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

def ensure_work_order_material_deduction_column():
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    try:
        cursor.execute("PRAGMA table_info(generated_work_orders)")
        columns = {row[1] for row in cursor.fetchall()}
        if "materials_deducted" not in columns:
            cursor.execute(
                "ALTER TABLE generated_work_orders "
                "ADD COLUMN materials_deducted INTEGER NOT NULL DEFAULT 0"
            )
            cursor.execute("""
                UPDATE generated_work_orders
                SET materials_deducted = 1
                WHERE id IN (
                    SELECT DISTINCT generated_work_order_id
                    FROM generated_work_order_materials
                )
            """)
        conn.commit()
    finally:
        conn.close()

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

def create_site_attendance_table():
    conn = sqlite3.connect(DATABASE_PATH)
    try:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS site_attendance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                attendance_date TEXT NOT NULL,
                slot TEXT NOT NULL CHECK(slot IN ('morning', 'evening')),
                engineer_name TEXT NOT NULL DEFAULT '',
                taken_at TEXT NOT NULL,
                photo_data BLOB NOT NULL,
                content_type TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(attendance_date, slot)
            )
        """)
        conn.commit()
    finally:
        conn.close()


def init_db():
    create_project_master_table()
    create_materials_table()
    create_users_table()
    create_default_users()
    create_generated_work_order_tables()
    ensure_work_order_material_deduction_column()
    ensure_generated_work_order_columns()
    ensure_generated_work_order_item_identity_column()
    ensure_generated_work_order_item_rate_columns()
    create_site_attendance_table()
