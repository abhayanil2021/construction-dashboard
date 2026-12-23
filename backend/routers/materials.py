import sqlite3
from fastapi import APIRouter, HTTPException

from core.config import DATABASE_PATH
from schemas.material import MaterialCreate, MaterialUpdate

router = APIRouter()

@router.post("/material-consumption")
def save_material_consumption(data: dict):

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()

    try:

        work_order_id = int(data["work_order_id"])
        entry_date = str(data["entry_date"]).strip()
        if not entry_date:
            raise HTTPException(status_code=400, detail="Consumption date is required")

        cursor.execute("SELECT status FROM generated_work_orders WHERE id = ?", (work_order_id,))
        work_order_status = cursor.fetchone()
        if not work_order_status:
            raise HTTPException(status_code=404, detail="Work Order not found")
        if work_order_status[0] != "Approved":
            raise HTTPException(status_code=400, detail="Material consumption can only be recorded for approved work orders")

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
@router.delete("/material-consumption/all/{work_order_id}")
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
@router.get("/material-consumption/{work_order_id}")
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
@router.delete("/material-consumption/{entry_id}")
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

@router.get("/materials")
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
@router.post("/materials", status_code=201)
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
@router.put("/materials/{material_id}")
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

@router.delete("/materials/{material_id}")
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

@router.get("/owner/material-overview")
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
                gwo.start_date,
                gwo.end_date,
                gwo.created_at,
                gwo.approved_at,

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
                gwo.start_date,
                gwo.end_date,
                gwo.created_at,
                gwo.approved_at,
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

        cursor.execute("""
            SELECT generated_work_order_id,
            sl_no,
            description,
            unit,
            quantity
            FROM generated_work_order_items
            ORDER BY id
            """)

        boqItemsByWorkOrder = {}

        for itemRow in cursor.fetchall():

            workorderId = itemRow["generated_work_order_id"]
            slNo = str(itemRow["sl_no"] or "").strip()
            description = str(itemRow["description"] or "").strip()
            label = f"{slNo} - {description}" if slNo and description else (description or slNo or "BOQ Item")

            boqItemsByWorkOrder.setdefault(workorderId, []).append({
                "sl_no": slNo,
                "description": description,
                "unit": str(itemRow["unit"] or "").strip(),
                "quantity": itemRow["quantity"],
                "label": label,
            })

        for row in site_materials:
            workOrderItems = boqItemsByWorkOrder.get(row["work_order_id"], [])
            row["boq_items"] = workOrderItems
            row["boq_summary"] = ", ".join(item["label"] for item in workOrderItems)

        for row in recent_consumption:
            workOrderItems = boqItemsByWorkOrder.get(row["work_order_id"], [])
            row["boq_items"] = workOrderItems
            row["boq_summary"] = ", ".join(item["label"] for item in workOrderItems)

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
