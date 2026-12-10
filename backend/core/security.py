import jwt
from fastapi import HTTPException, Request

from core.config import SITE_ATTENDANCE_JWT_SECRET

def verify_site_attendance_role(request: Request, required_role: str):
    authorization = request.headers.get("Authorization", "")
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Please sign in again.")
    try:
        claims = jwt.decode(
            authorization[7:].strip(),
            SITE_ATTENDANCE_JWT_SECRET,
            algorithms=["HS256"]
        )
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Attendance session expired. Please sign in again.")
    if claims.get("role") != required_role:
        raise HTTPException(status_code=403, detail="You do not have permission to access site attendance.")
    return claims
