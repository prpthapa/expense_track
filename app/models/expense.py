from sqlalchemy import Boolean, Column, Integer, String, Float, DateTime 
from app.core.db import Base
from datetime import datetime

class Expense(Base):

    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(50), nullable=False)
    description = Column(String, nullable=False)
    show = Column(Boolean, nullable=False)
    amount = Column(Float, nullable=False)
    created_at = Column(DateTime,nullable=False, default=datetime.utcnow)
