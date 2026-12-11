from pydantic import BaseModel

from schemas.material import MaterialAllocation

class ApproveWorkOrderRequest(BaseModel):
    skilled_workers: int = 0
    unskilled_workers: int = 0
    semi_skilled_workers: int = 0
    remark: str = ""
    materials: list[MaterialAllocation] = []

class RejectWorkOrderRequest(BaseModel):
    reason: str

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
class SiteEngineerMaterialAllocationRequest(BaseModel):
    materials: list[GeneratedWorkOrderMaterial] = []

class GenerateWorkOrderRequest(BaseModel):

    project_id: str

    contractor_name: str

    start_date: str

    end_date: str

    negotiable_rate: float

    approved_rate: float

    items: list[GeneratedWorkOrderItem]
