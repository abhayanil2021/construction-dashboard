import sqlite3
from fastapi import APIRouter, HTTPException

from core.config import DATABASE_PATH
from schemas.work_order import GenerateWorkOrderRequest

router = APIRouter()

@router.delete("/generated-work-order/{work_order_id}")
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

        work_order = cursor.fetchone()
        if not work_order:
            raise HTTPException(
                status_code=404,
                detail="Work order not found"
            )

        cursor.execute("""
            SELECT materials_deducted
            FROM generated_work_orders
            WHERE id = ?
        """, (work_order_id,))
        deduction_row = cursor.fetchone()
        if deduction_row and bool(deduction_row[0]):
            cursor.execute("""
                SELECT gwm.material_id,
                       MAX(gwm.quantity - COALESCE(consumed.total, 0), 0) AS unused_qty
                FROM generated_work_order_materials gwm
                LEFT JOIN (
                    SELECT material_id, generated_work_order_id,
                           SUM(material_consumed_qty) AS total
                    FROM generated_material_consumption
                    GROUP BY material_id, generated_work_order_id
                ) consumed
                  ON consumed.material_id = gwm.material_id
                 AND consumed.generated_work_order_id = gwm.generated_work_order_id
                WHERE gwm.generated_work_order_id = ?
                GROUP BY gwm.material_id
            """, (work_order_id,))
            for material_id, unused_qty in cursor.fetchall():
                cursor.execute("UPDATE materials SET quantity = quantity + ? WHERE id = ?", (float(unused_qty or 0), material_id))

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
@router.get("/generated-work-order/{work_order_id}/materials")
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
                generated_work_order_materials.quantity AS quantity,
                COALESCE(consumption.total_consumed, 0) AS consumed_quantity,
                MAX(
                    generated_work_order_materials.quantity - COALESCE(consumption.total_consumed, 0),
                    0
                ) AS remaining_quantity
            FROM generated_work_order_materials
            JOIN materials
                ON materials.id =
                   generated_work_order_materials.material_id
            LEFT JOIN (
                SELECT material_id, generated_work_order_id,
                       SUM(material_consumed_qty) AS total_consumed
                FROM generated_material_consumption
                GROUP BY material_id, generated_work_order_id
            ) AS consumption
                ON consumption.material_id = generated_work_order_materials.material_id
               AND consumption.generated_work_order_id = generated_work_order_materials.generated_work_order_id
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

@router.post("/generated-work-orders")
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
@router.get("/generated-work-orders/{project_id}")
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

@router.get("/generated-work-orders")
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
@router.get("/generated-work-order/{work_order_id}")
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

@router.get("/work-orders/{work_order_id}/area-progress")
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

@router.post("/work-orders/{work_order_id}/area-progress")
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

@router.delete("/work-orders/area-progress/{entry_id}")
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
