from sqlalchemy import Boolean, Column, Integer, String, Float, DateTime 
from app.core.db import Base
from datetime import datetime

class User(Base):

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), nullable=False)
    email = Column(String(50), nullable=False)
    password = Column(String, nullable=False)
    created_at = Column(DateTime,nullable=False, default=datetime.utcnow)