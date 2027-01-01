from datetime import datetime
from pydantic import BaseModel, Field

class UserRequestDto(BaseModel):
    username: str = Field(..., description="Username of the user")
    email: str = Field(..., description="Email of the user")
    password: str = Field(..., description="Password of the user")

class UserResponseDto(BaseModel):
    id: int = Field(..., description="ID of the user")
    username: str = Field(..., description="Username of the user")
    email: str = Field(..., description="Email of the user")
    created_at: datetime = Field(description="Creation date of the user")

    model_config = {
        "from_attributes": True,
    }

class LoginRequest(BaseModel):
    email: str = Field(..., description="Email of the user")
    password: str = Field(..., description="Password of the user")

class LoginResponse(BaseModel):
    access_token: str = Field(..., description="JWT access token")
    user: UserResponseDto = Field(..., description="User information")