from datetime import datetime, timedelta
import sqlite3
import bcrypt
import jwt
from fastapi import APIRouter, HTTPException

from core.config import DATABASE_PATH, SITE_ATTENDANCE_JWT_SECRET
from schemas.auth import LoginRequest

router = APIRouter()

@router.post("/login")
def login(data: LoginRequest):
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT name, password_hash, role
        FROM users
        WHERE user_id = ?
        """,
        (data.user_id,)
    )
    user = cursor.fetchone()
    conn.close()
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials"
        )
    name, password_hash, role = user
    if not bcrypt.checkpw(
        data.password.encode(),
        password_hash.encode()
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials"
        )
    token = jwt.encode(
        {
            "sub": data.user_id,
            "name": name,
            "role": role,
            "exp": datetime.utcnow() + timedelta(hours=12)
        },
        SITE_ATTENDANCE_JWT_SECRET,
        algorithm="HS256"
    )
    return {
            "success": True,
            "name": name,
            "role": role,
            "token": token
    }
