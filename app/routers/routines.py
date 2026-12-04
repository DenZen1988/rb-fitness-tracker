from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.schemas import (
    User,
    Exercise,
    Routine,
    RoutineItem,
    RoutineCreate,
    RoutineOut,
)

router = APIRouter(prefix="/api/routines", tags=["Routines"])


@router.get("/", response_model=List[RoutineOut])
def list_routines(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Routine)
        .filter(Routine.user_id == current_user.id)
        .order_by(Routine.id.desc())
        .all()
    )


@router.post("/", response_model=RoutineOut)
def create_routine(
    payload: RoutineCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not payload.items:
        raise HTTPException(status_code=400, detail="A routine needs at least one exercise")

    routine = Routine(
        user_id=current_user.id,
        name=payload.name.strip(),
        description=(payload.description or "").strip(),
    )
    db.add(routine)
    db.flush()

    for idx, item in enumerate(payload.items):
        ex = (
            db.query(Exercise)
            .filter(Exercise.id == item.exercise_id, Exercise.user_id == current_user.id)
            .first()
        )
        if not ex:
            raise HTTPException(status_code=404, detail=f"Exercise {item.exercise_id} not found")

        db.add(
            RoutineItem(
                routine_id=routine.id,
                exercise_id=item.exercise_id,
                position=idx,
                target_sets=item.target_sets,
                target_reps=item.target_reps,
                band_override=(item.band_override or ex.default_band or "").strip(),
            )
        )

    db.commit()
    db.refresh(routine)
    return routine


@router.delete("/{routine_id}")
def delete_routine(
    routine_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    routine = (
        db.query(Routine)
        .filter(Routine.id == routine_id, Routine.user_id == current_user.id)
        .first()
    )
    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found")
    db.delete(routine)
    db.commit()
    return {"status": "deleted"}

@router.put("/{routine_id}", response_model=RoutineOut)
def update_routine(
    routine_id: int,
    payload: RoutineCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not payload.items:
        raise HTTPException(status_code=400, detail="A routine needs at least one exercise")

    routine = (
        db.query(Routine)
        .filter(Routine.id == routine_id, Routine.user_id == current_user.id)
        .first()
    )
    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found")

    routine.name = payload.name.strip()
    routine.description = (payload.description or "").strip()

    # Replace routine items in new order
    db.query(RoutineItem).filter(RoutineItem.routine_id == routine.id).delete()
    db.flush()

    for idx, item in enumerate(payload.items):
        ex = (
            db.query(Exercise)
            .filter(Exercise.id == item.exercise_id, Exercise.user_id == current_user.id)
            .first()
        )
        if not ex:
            raise HTTPException(status_code=404, detail=f"Exercise {item.exercise_id} not found")

        db.add(
            RoutineItem(
                routine_id=routine.id,
                exercise_id=item.exercise_id,
                position=idx,
                target_sets=item.target_sets,
                target_reps=item.target_reps,
                band_override=(item.band_override or ex.default_band or "").strip(),
            )
        )

    db.commit()
    db.refresh(routine)
    return routine
