from pydantic import BaseModel

class ProjectRequest(BaseModel):
    project_id: str
    project_name: str
    client_name: str
    location: str
    status: str
