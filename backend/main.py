from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Request
import sqlite3
import bcrypt
import jwt
import secrets
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
import pdfplumber
import re
import os
import time
import logging
import pandas as pd
import numpy as np
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment
from datetime import datetime, timedelta
from fastapi.responses import FileResponse, Response
import shutil

from core.config import (
    BASE_DIR,
    DATABASE_PATH,
    SITE_ATTENDANCE_JWT_SECRET,
    UPLOAD_FOLDER,
    logger,
)
from core.database import init_db
from core.security import verify_site_attendance_role
from schemas.auth import LoginRequest
from schemas.material import (
    MaterialAllocation,
    MaterialConsumptionRequest,
    MaterialCreate,
    MaterialUpdate,
)
from schemas.project import ProjectRequest
from schemas.ra_bill import RABillItemUpdate, RABillRequest, UpdateRABillRequest
from schemas.work_order import (
    ApproveWorkOrderRequest,
    GeneratedWorkOrderItem,
    GeneratedWorkOrderMaterial,
    GenerateWorkOrderRequest,
    RejectWorkOrderRequest,
    SiteEngineerMaterialAllocationRequest,
)
from services.boq_parser import (
    _boq_choose_primary_sheet,
    _boq_list_files,
    _boq_make_xls_readable,
    _boq_parse_dataframe,
    _boq_project_folder,
    _boq_read_excel,
    _boq_safe_filename,
)
from services.pdf_parser import ordinal
from routers import auth as auth_router
from routers import admin as admin_router
from routers import projects as projects_router
from routers import boq as boq_router
from routers import pdf as pdf_router
from routers import work_orders as work_orders_router
from routers import generated_work_orders as generated_work_orders_router
from routers import site_engineer as site_engineer_router
from routers import materials as materials_router
from routers import ra_bills as ra_bills_router
from routers import site_attendance as site_attendance_router

init_db()

app = FastAPI()


@app.middleware("http")
async def log_slow_requests(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000
    if elapsed_ms >= 1500:
        logger.warning(
            "Slow API request: method=%s path=%s status=%s duration_ms=%.0f",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )
    response.headers["X-Response-Time-ms"] = f"{elapsed_ms:.0f}"
    return response

@app.get("/health")
def health_check():
    return {"status": "ok"}

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://localhost:5176",
        "https://construction-dashboard-ashy.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)




@app.get("/debug/approved-work-orders")
def debug_approved_work_orders():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            project_id,
            contractor_name,
            status,
            created_at,
            approved_at
        FROM generated_work_orders
        ORDER BY id DESC
    """)

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]
@app.get("/debug/work-order-items")
def debug_work_order_items():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            gwo.id AS work_order_id,
            gwo.project_id,
            gwo.contractor_name,
            gwo.status,
            gwo.approved_at,
            COUNT(gwi.id) AS item_count
        FROM generated_work_orders gwo
        LEFT JOIN generated_work_order_items gwi
            ON gwi.generated_work_order_id = gwo.id
        WHERE gwo.status = 'Approved'
        GROUP BY gwo.id
        ORDER BY gwo.id DESC
    """)

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]
@app.get("/debug/excel-records")
def debug_excel_records(
    project_id: str,
    from_date: str,
    to_date: str
):
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            project_id,
            contractor_name,
            status,
            created_at,
            approved_at
        FROM generated_work_orders
        ORDER BY id DESC
    """)

    rows = cursor.fetchall()

    conn.close()

    return {
        "database_path": DATABASE_PATH,
        "requested_project": project_id,
        "requested_from_date": from_date,
        "requested_to_date": to_date,
        "total_records": len(rows),
        "records": [dict(row) for row in rows]
    }
@app.get("/debug/project-records-check")
def project_records_check():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            id,
            project_id,
            contractor_name,
            status,
            created_at,
            approved_at
        FROM generated_work_orders
        ORDER BY id DESC
    """)

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]
@app.get("/debug/projects")
def debug_projects():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            project_id,
            project_name,
            location
        FROM project_master
        ORDER BY project_id
    """)

    rows = cursor.fetchall()

    conn.close()

    return [dict(row) for row in rows]

@app.get("/")
def home():
    return {"message": "THIS IS MY EDITED BACKEND"}

















@app.get("/debug/routes")
def debug_registered_routes():
    """Temporary helper to verify which routes this app has registered."""
    all_routes = []
    for route in app.routes:
        if hasattr(route, "path"):
            all_routes.append(route)
        elif hasattr(route, "original_router"):
            all_routes.extend(r for r in route.original_router.routes if hasattr(r, "path"))
    routes = [
        {
            "path": route.path,
            "methods": sorted(getattr(route, "methods", []) or []),
        }
        for route in all_routes
    ]
    return sorted(routes, key=lambda item: (item["path"], item["methods"]))




app.include_router(auth_router.router)
app.include_router(admin_router.router)
app.include_router(projects_router.router)
app.include_router(boq_router.router)
app.include_router(pdf_router.router)
app.include_router(work_orders_router.router)
app.include_router(generated_work_orders_router.router)
app.include_router(site_engineer_router.router)
app.include_router(materials_router.router)
app.include_router(ra_bills_router.router)
app.include_router(site_attendance_router.router)
