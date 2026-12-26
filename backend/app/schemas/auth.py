from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    preferred_language: str = Field(default="English", max_length=32)
    difficulty_level: str = Field(default="Intermediate", max_length=32)
    education_level: str = Field(default="Undergraduate", max_length=64)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    preferred_language: str
    difficulty_level: str
    education_level: str
    study_goal: str
    daily_study_minutes: int
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    preferred_language: Optional[str] = Field(default=None, max_length=32)
    difficulty_level: Optional[str] = Field(default=None, max_length=32)
    education_level: Optional[str] = Field(default=None, max_length=64)
    study_goal: Optional[str] = Field(default=None, max_length=255)
    daily_study_minutes: Optional[int] = Field(default=None, ge=15, le=720)


class PasswordChange(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)
