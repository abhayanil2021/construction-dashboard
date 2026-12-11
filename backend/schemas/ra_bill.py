from pydantic import BaseModel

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
