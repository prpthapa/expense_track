from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.schemas.user import UserRequestDto, UserResponseDto
from app.schemas.api_response import ApiResponse
from app.models.user import User
from app.core.security import hash_password
from app.core.secure import get_current_user

user_router = APIRouter(prefix="/users", tags=["users"])

# Create a new user
@user_router.post("/", response_model=ApiResponse)
def create_user(user_request_dto: UserRequestDto, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # check if username already exists
    user_check = db.query(User).filter(User.username == user_request_dto.username).first()
    if user_check:
        return ApiResponse(
            status="error",
            message="Username or email already exists",
            data=None
        )
    # check if email already exists
    email_check = db.query(User).filter(User.email == user_request_dto.email).first()
    if email_check:
        return ApiResponse(
            status="error",
            message="Username or email already exists",
            data=None
        )

    # hash the password before storing it in the database
    hashed_password = hash_password(user_request_dto.password)

    new_user = User(
        username=user_request_dto.username,
        email=user_request_dto.email,
        password=hashed_password
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return ApiResponse(
        status="success",
        message="User created successfully",
        data={new_user.id: UserResponseDto.model_validate(new_user)}
    )

# Get all users
@user_router.get("/", response_model=ApiResponse)
def get_all_users(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    users = db.query(User).all()
    return ApiResponse(
        status="success",
        message="Users retrieved successfully",
        data={user.id: UserResponseDto.model_validate(user) for user in users}
    )

# Get user by ID
@user_router.get("/{user_id}", response_model=ApiResponse)
def get_user(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user) ):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return ApiResponse(
            status="error",
            message="User not found",
            data=None
        )
    return ApiResponse(
        status="success",
        message="User retrieved successfully",
        data={user.id: UserResponseDto.model_validate(user)}
    )

# delete user

@user_router.delete("/{user_id}", response_model=ApiResponse)
def delete_user(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return ApiResponse(
            status="error",
            message="User not found",
            data=None
        )
    db.delete(user)
    db.commit()
    return ApiResponse(
        status="success",
        message="User deleted successfully",
        data=None
    )