from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.schemas import User, MealLog, MealLogCreate, MealLogOut

router = APIRouter(prefix="/api/meals", tags=["Meals"])


@router.get("/", response_model=List[MealLogOut])
def list_meals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(MealLog)
        .filter(MealLog.user_id == current_user.id)
        .order_by(MealLog.date.desc(), MealLog.id.desc())
        .all()
    )


@router.post("/", response_model=MealLogOut)
def create_meal(
    payload: MealLogCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    meal = MealLog(
        user_id=current_user.id,
        date=payload.date.strip(),
        meal_type=payload.meal_type.strip() or "Meal",
        food=payload.food.strip(),
        calories=int(payload.calories or 0),
        protein_g=round(float(payload.protein_g or 0.0), 1),
        notes=(payload.notes or "").strip(),
    )
    db.add(meal)
    db.commit()
    db.refresh(meal)
    return meal


@router.delete("/{meal_id}")
def delete_meal(
    meal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    meal = (
        db.query(MealLog)
        .filter(MealLog.id == meal_id, MealLog.user_id == current_user.id)
        .first()
    )
    if not meal:
        raise HTTPException(status_code=404, detail="Meal entry not found")
    db.delete(meal)
    db.commit()
    return {"status": "deleted"}
