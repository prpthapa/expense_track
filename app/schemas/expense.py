from datetime import datetime
from pydantic import BaseModel,Field

class ExpenseRequestDto(BaseModel):
    title: str = Field(..., description="Title of the expense")
    description: str = Field(..., description="Description of the expense")
    amount: float = Field(..., description="Amount of the expense")
    show: bool = Field(..., description="Whether to show the expense or not")

class ExpenseResponseDto(BaseModel):
    id: int = Field(..., description="ID of the expense")
    title: str = Field(..., description="Title of the expense")
    description: str = Field(..., description="Description of the expense")
    amount: float = Field(..., description="Amount of the expense")
    show: bool = Field(description="Whether to show the expense or not")
    created_at: datetime = Field(description="Creation date of the expense")

    model_config = {
        "from_attributes": True,
    }

    