import sqlite3
from fastapi import APIRouter, HTTPException

from core.config import DATABASE_PATH
from schemas.ra_bill import RABillRequest, UpdateRABillRequest

router = APIRouter()

@router.post("/ra-bills")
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
@router.delete("/ra-bill/{ra_bill_id}")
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
@router.get("/ra-bills/{work_order_id}")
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
@router.get("/ra-bill/{ra_bill_id}")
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
@router.put("/ra-bill/{ra_bill_id}")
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
