import time
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from core.config import logger
from core.database import init_db
from core.security import verify_admin_role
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
from routers import debug as debug_router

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

@app.api_route("/health", methods=["GET", "HEAD"])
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

@app.get("/")
def home():
    return {"message": "THIS IS MY EDITED BACKEND"}

@app.get("/debug/routes")
def debug_registered_routes(request: Request):
    """Admin-only helper to verify which routes this app has registered."""
    verify_admin_role(request)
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
app.include_router(debug_router.router)
