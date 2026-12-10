import sqlite3
from fastapi import APIRouter, HTTPException

from core.config import DATABASE_PATH
from schemas.project import ProjectRequest

router = APIRouter()

@router.post("/projects", status_code=201)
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

@router.put("/projects/{project_id}")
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

@router.delete("/projects/{project_id}")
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

@router.get("/projects")
def get_projects():

    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row

    cursor = conn.cursor()

    cursor.execute("SELECT * FROM project_master ORDER BY project_id")
    rows = cursor.fetchall()
    projects = [dict(row) for row in rows]

    conn.close()

    return projects
@router.get("/projects/{project_id}")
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
