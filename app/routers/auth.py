from fastapi import APIRouter, Depends, HTTPException
from app.core.jwt_helper import create_access_token
from app.core.db import get_db
from sqlalchemy.orm import Session
from app.schemas.user import UserResponseDto
from app.schemas.user import LoginRequest, LoginResponse
from app.models.user import User
from app.core.security import verify_password


auth_router = APIRouter(
    prefix="/auth", 
    tags=['auth']
)

@auth_router.post('/',response_model=LoginResponse)
def login_user(login_request: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == login_request.email).first()
    if not user or not verify_password(user.password,login_request.password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    else:
        access_token = create_access_token(data={
            "user_id": user.id,
            "email": user.email
        })
    return LoginResponse(
        access_token=access_token,
        user=UserResponseDto.model_validate(user)
    )                        