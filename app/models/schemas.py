from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel, Field
from sqlalchemy import Column, Integer, Float, String, Text, ForeignKey, DateTime
from sqlalchemy.orm import relationship

from app.core.database import Base

routines = relationship("Routine", back_populates="owner", cascade="all, delete-orphan")
meals = relationship("MealLog", back_populates="owner", cascade="all, delete-orphan")

# ==================== SQLALCHEMY DB MODELS ====================
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    theme = Column(String(20), default="dark")

    categories = relationship("Category", back_populates="owner", cascade="all, delete-orphan")
    exercises = relationship("Exercise", back_populates="owner", cascade="all, delete-orphan")
    workouts = relationship("WorkoutLog", back_populates="owner", cascade="all, delete-orphan")
    bands = relationship("Band", back_populates="owner", cascade="all, delete-orphan")
    routines = relationship("Routine", back_populates="owner", cascade="all, delete-orphan")
    meals = relationship("MealLog", back_populates="owner", cascade="all, delete-orphan")

class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(100), nullable=False)

    owner = relationship("User", back_populates="categories")
    exercises = relationship("Exercise", back_populates="category", cascade="all, delete-orphan")


class Exercise(Base):
    __tablename__ = "exercises"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=False)
    name = Column(String(120), nullable=False)
    default_band = Column(String(100), default="")
    notes = Column(Text, default="")

    owner = relationship("User", back_populates="exercises")
    category = relationship("Category", back_populates="exercises")
    logs = relationship("WorkoutLog", back_populates="exercise", cascade="all, delete-orphan")


class WorkoutLog(Base):
    __tablename__ = "workout_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    exercise_id = Column(Integer, ForeignKey("exercises.id"), nullable=False)
    date = Column(String(25), nullable=False)  # ISO date/datetime string
    reps = Column(Integer, nullable=False)
    sets = Column(Integer, default=1)
    band_used = Column(String(100), default="")
    duration_seconds = Column(Integer, default=0)  # Used by live tracking!
    mode = Column(String(20), default="manual")    # 'manual' or 'live'
    notes = Column(Text, default="")

    owner = relationship("User", back_populates="workouts")
    exercise = relationship("Exercise", back_populates="logs")


# ==================== PYDANTIC API SCHEMAS ====================

class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=4)


class UserOut(BaseModel):
    id: int
    username: str
    theme: str

    class Config:
        from_attributes = True


class ThemeUpdate(BaseModel):
    theme: str = Field(..., pattern="^(light|dark)$")


class Token(BaseModel):
    access_token: str
    token_type: str


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)


class CategoryOut(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True


class ExerciseCreate(BaseModel):
    category_id: int
    name: str = Field(..., min_length=1, max_length=120)
    default_band: Optional[str] = ""
    notes: Optional[str] = ""


class ExerciseOut(BaseModel):
    id: int
    category_id: int
    name: str
    default_band: str
    notes: str

    class Config:
        from_attributes = True


class WorkoutLogCreate(BaseModel):
    exercise_id: int
    date: str
    reps: int = Field(..., ge=1)
    sets: int = Field(default=1, ge=1)
    band_used: Optional[str] = ""
    duration_seconds: int = Field(default=0, ge=0)
    mode: str = Field(default="manual")
    notes: Optional[str] = ""


class WorkoutLogOut(BaseModel):
    id: int
    exercise_id: int
    date: str
    reps: int
    sets: int
    band_used: str
    duration_seconds: int
    mode: str
    notes: str

    class Config:
        from_attributes = True

class Band(Base):
    __tablename__ = "bands"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(80), nullable=False)
    color = Column(String(20), default="#f97316")
    min_weight = Column(Float, default=0.0)       # Kept for backward DB compatibility
    max_weight = Column(Float, default=0.0)       # Stores resistance value
    unit = Column(String(10), default="kg")

    owner = relationship("User", back_populates="bands")


class BandCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    color: str = Field(default="#f97316", max_length=20)
    resistance: float = Field(default=0.0, ge=0)
    unit: str = Field(default="kg", pattern="^(lbs|kg)$")


class BandOut(BaseModel):
    id: int
    name: str
    color: str
    resistance: float
    unit: str

    class Config:
        from_attributes = True

class Routine(Base):
    __tablename__ = "routines"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(120), nullable=False)
    description = Column(Text, default="")

    owner = relationship("User", back_populates="routines")
    items = relationship(
        "RoutineItem",
        back_populates="routine",
        cascade="all, delete-orphan",
        order_by="RoutineItem.position.asc()",
    )


class RoutineItem(Base):
    __tablename__ = "routine_items"

    id = Column(Integer, primary_key=True, index=True)
    routine_id = Column(Integer, ForeignKey("routines.id"), nullable=False)
    exercise_id = Column(Integer, ForeignKey("exercises.id"), nullable=False)
    position = Column(Integer, default=0)
    target_sets = Column(Integer, default=3)
    target_reps = Column(Integer, default=12)
    band_override = Column(String(100), default="")

    routine = relationship("Routine", back_populates="items")
    exercise = relationship("Exercise")


class RoutineItemCreate(BaseModel):
    exercise_id: int
    position: int = 0
    target_sets: int = Field(default=3, ge=1)
    target_reps: int = Field(default=12, ge=1)
    band_override: Optional[str] = ""


class RoutineItemOut(BaseModel):
    id: int
    exercise_id: int
    position: int
    target_sets: int
    target_reps: int
    band_override: str

    class Config:
        from_attributes = True


class RoutineCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: Optional[str] = ""
    items: list[RoutineItemCreate] = []


class RoutineOut(BaseModel):
    id: int
    name: str
    description: str
    items: list[RoutineItemOut] = []

    class Config:
        from_attributes = True

class WorkoutLogOut(BaseModel):
    id: int
    exercise_id: int
    date: str
    reps: int
    sets: int
    band_used: str
    duration_seconds: int
    mode: str
    notes: str
    is_pr: bool = False

    class Config:
        from_attributes = True

class MealLog(Base):
    __tablename__ = "meal_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    date = Column(String(20), nullable=False)
    meal_type = Column(String(30), default="Meal")
    food = Column(String(255), nullable=False)
    calories = Column(Integer, default=0)
    protein_g = Column(Float, default=0.0)
    notes = Column(Text, default="")

    owner = relationship("User", back_populates="meals")


class MealLogCreate(BaseModel):
    date: str = Field(..., min_length=8, max_length=20)
    meal_type: str = Field(default="Lunch", max_length=30)
    food: str = Field(..., min_length=1, max_length=255)
    calories: int = Field(default=0, ge=0)
    protein_g: float = Field(default=0.0, ge=0)
    notes: str = Field(default="", max_length=500)


class MealLogOut(BaseModel):
    id: int
    date: str
    meal_type: str
    food: str
    calories: int
    protein_g: float
    notes: str

    class Config:
        from_attributes = True
