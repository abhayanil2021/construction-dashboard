from datetime import datetime
import sqlite3
from fastapi import APIRouter, HTTPException

from core.config import DATABASE_PATH
from schemas.work_order import (
    ApproveWorkOrderRequest,
    RejectWorkOrderRequest,
    SiteEngineerMaterialAllocationRequest,
)

router = APIRouter()

@router.put("/site-engineer/work-orders/{work_order_id}/reject")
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

@router.get("/site-engineer/pending-work-orders")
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
@router.get("/site-engineer/approved-work-orders")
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
@router.put("/site-engineer/work-orders/{work_order_id}/materials")
def save_site_engineer_work_order_materials(
    work_order_id: int,
    data: SiteEngineerMaterialAllocationRequest,
):
    """Replace pending work-order allocations without checking or deducting stock."""
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
        cursor.execute("BEGIN IMMEDIATE")
        cursor.execute(
            "SELECT id, status FROM generated_work_orders WHERE id = ?",
            (work_order_id,),
        )
        work_order = cursor.fetchone()
        if not work_order:
            raise HTTPException(status_code=404, detail="Work Order not found")
        if work_order["status"] not in ("Pending Approval", "Approved"):
            raise HTTPException(
                status_code=400,
                detail="Materials can only be allocated to pending or approved work orders.",
            )

        normalized = {}
        for item in data.materials:
            material_id = int(item.material_id)
            quantity = float(item.quantity)
            if quantity <= 0:
                raise HTTPException(
                    status_code=400,
                    detail="Each allocation quantity must be greater than zero.",
                )
            cursor.execute("SELECT id FROM materials WHERE id = ?", (material_id,))
            if not cursor.fetchone():
                raise HTTPException(
                    status_code=404,
                    detail=f"Inventory material {material_id} was not found.",
                )
            normalized[material_id] = normalized.get(material_id, 0.0) + quantity

        if not normalized:
            raise HTTPException(
                status_code=400,
                detail="No positive material quantities were submitted. Existing saved allocations were left unchanged.",
            )

        cursor.execute(
            "DELETE FROM generated_work_order_materials WHERE generated_work_order_id = ?",
            (work_order_id,),
        )
        for material_id, quantity in normalized.items():
            cursor.execute(
                """
                INSERT INTO generated_work_order_materials
                    (generated_work_order_id, material_id, quantity)
                VALUES (?, ?, ?)
                """,
                (work_order_id, material_id, quantity),
            )

        conn.commit()
        return {"message": "Material allocations saved. Inventory stock was not checked or deducted."}
    except HTTPException:
        conn.rollback()
        raise
    except Exception as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(exc))
    finally:
        conn.close()

@router.put("/site-engineer/work-orders/{work_order_id}/approve")
def approve_generated_work_order(
    work_order_id: int,
    data: ApproveWorkOrderRequest
):
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    try:
        cursor.execute("BEGIN IMMEDIATE")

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

        normalized_materials = {}
        for material in data.materials:
            material_id = int(material.material_id)
            quantity = float(material.quantity)

            if quantity <= 0:
                raise HTTPException(
                    status_code=400,
                    detail="Allocated material quantity must be greater than zero.",
                )

            cursor.execute("SELECT id FROM materials WHERE id = ?", (material_id,))
            if not cursor.fetchone():
                raise HTTPException(
                    status_code=404,
                    detail=f"Inventory material {material_id} was not found.",
                )

            normalized_materials[material_id] = (
                normalized_materials.get(material_id, 0.0) + quantity
            )

        if normalized_materials:
            cursor.execute(
                "DELETE FROM generated_work_order_materials WHERE generated_work_order_id = ?",
                (work_order_id,),
            )
        if normalized_materials:
            for material_id, quantity in normalized_materials.items():
                cursor.execute(
                    """
                    INSERT INTO generated_work_order_materials
                        (generated_work_order_id, material_id, quantity)
                    VALUES (?, ?, ?)
                    """,
                    (work_order_id, material_id, quantity),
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
