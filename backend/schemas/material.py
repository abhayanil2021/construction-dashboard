from pydantic import BaseModel

class MaterialAllocation(BaseModel):
    material_id: int
    quantity: float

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
