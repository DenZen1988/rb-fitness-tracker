from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.schemas import User, Category, Exercise, ExerciseCreate, ExerciseOut

router = APIRouter(prefix="/api/exercises", tags=["Exercises"])


@router.get("/", response_model=List[ExerciseOut])
def list_exercises(
    category_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Exercise).filter(Exercise.user_id == current_user.id)
    if category_id is not None:
        query = query.filter(Exercise.category_id == category_id)
    return query.all()


@router.post("/", response_model=ExerciseOut)
def create_exercise(
    payload: ExerciseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cat = (
        db.query(Category)
        .filter(Category.id == payload.category_id, Category.user_id == current_user.id)
        .first()
    )
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found")

    exercise = Exercise(
        user_id=current_user.id,
        category_id=payload.category_id,
        name=payload.name.strip(),
        default_band=payload.default_band or "",
        notes=payload.notes or "",
    )
    db.add(exercise)
    db.commit()
    db.refresh(exercise)
    return exercise


@router.delete("/{exercise_id}")
def delete_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = (
        db.query(Exercise)
        .filter(Exercise.id == exercise_id, Exercise.user_id == current_user.id)
        .first()
    )
    if not exercise:
        raise HTTPException(status_code=404, detail="Exercise not found")
    db.delete(exercise)
    db.commit()
    return {"status": "deleted"}

@router.put("/{exercise_id}", response_model=ExerciseOut)
def update_exercise(
    exercise_id: int,
    payload: ExerciseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = (
        db.query(Exercise)
        .filter(Exercise.id == exercise_id, Exercise.user_id == current_user.id)
        .first()
    )
    if not exercise:
        raise HTTPException(status_code=404, detail="Exercise not found")

    cat = (
        db.query(Category)
        .filter(Category.id == payload.category_id, Category.user_id == current_user.id)
        .first()
    )
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found")

    exercise.category_id = payload.category_id
    exercise.name = payload.name.strip()
    exercise.default_band = (payload.default_band or "").strip()
    exercise.notes = (payload.notes or "").strip()

    db.commit()
    db.refresh(exercise)
    return exercise
