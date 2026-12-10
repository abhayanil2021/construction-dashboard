import logging
import os
import secrets

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_ATTENDANCE_JWT_SECRET = os.getenv('JWT_SECRET') or secrets.token_urlsafe(48)
# Use Render's mounted persistent storage when DATABASE_PATH is configured.
# Keep the repository-relative SQLite path as the local-development default.
DATABASE_PATH = os.path.abspath(
    os.getenv(
        "DATABASE_PATH",
        os.path.join(BASE_DIR, "..", "database", "database.db"),
    )
)
os.makedirs(os.path.dirname(DATABASE_PATH), exist_ok=True)

if os.getenv("RENDER") and not os.getenv("DATABASE_PATH"):
    logging.warning(
        "DATABASE_PATH is not configured. SQLite is being stored on Render's "
        "ephemeral filesystem and data may be lost after restart or deploy."
    )

logger = logging.getLogger("dashboard.performance")

# Configure this to a directory inside Render's persistent disk for uploaded files.
UPLOAD_FOLDER = os.path.abspath(
    os.getenv("UPLOAD_FOLDER", os.path.join(BASE_DIR, "uploads"))
)
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
