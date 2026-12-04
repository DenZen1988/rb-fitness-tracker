import re
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.schemas import User, Exercise, WorkoutLog, WorkoutLogCreate, WorkoutLogOut

router = APIRouter(prefix="/api/workouts", tags=["Workouts"])


def _extract_resistance(band_str: str) -> float:
    if not band_str:
        return 0.0
    normalized = band_str.replace(",", ".")
    nums = [float(n) for n in re.findall(r"\d+(?:\.\d+)?", normalized)]
    return round(max(nums), 2) if nums else 0.0


def _annotate_prs(logs: List[WorkoutLog]) -> List[dict]:
    """Chronologically evaluates logs per exercise and marks PR sets."""
    # Sort oldest -> newest to evaluate progression accurately
    chronological = sorted(logs, key=lambda x: (x.date, x.id))
    best_by_ex = {}  # ex_id -> (best_resistance, best_reps_at_best_res, overall_best_reps)
    pr_ids = set()

    for log in chronological:
        res = _extract_resistance(log.band_used)
        reps = log.reps
        ex_id = log.exercise_id

        if ex_id not in best_by_ex:
            # First time logging this exercise counts as an initial baseline PR
            best_by_ex[ex_id] = (res, reps, reps)
            pr_ids.add(log.id)
            continue

        prev_res, prev_reps_at_res, prev_max_reps = best_by_ex[ex_id]
        is_new_pr = False

        if res > prev_res:
            is_new_pr = True
            best_by_ex[ex_id] = (res, reps, max(prev_max_reps, reps))
        elif res == prev_res and reps > prev_reps_at_res:
            is_new_pr = True
            best_by_ex[ex_id] = (res, reps, max(prev_max_reps, reps))
        elif reps > prev_max_reps:
            is_new_pr = True
            best_by_ex[ex_id] = (prev_res, prev_reps_at_res, reps)

        if is_new_pr:
            pr_ids.add(log.id)

    result = []
    for log in logs:
        result.append(
            {
                "id": log.id,
                "exercise_id": log.exercise_id,
                "date": log.date,
                "reps": log.reps,
                "sets": log.sets,
                "band_used": log.band_used,
                "duration_seconds": log.duration_seconds,
                "mode": log.mode,
                "notes": log.notes,
                "is_pr": log.id in pr_ids,
            }
        )
    return result


@router.get("/", response_model=List[WorkoutLogOut])
def list_workouts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    logs = (
        db.query(WorkoutLog)
        .filter(WorkoutLog.user_id == current_user.id)
        .order_by(WorkoutLog.date.desc(), WorkoutLog.id.desc())
        .all()
    )
    return _annotate_prs(logs)


@router.post("/", response_model=WorkoutLogOut)
def create_workout(
    payload: WorkoutLogCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ex = (
        db.query(Exercise)
        .filter(Exercise.id == payload.exercise_id, Exercise.user_id == current_user.id)
        .first()
    )
    if not ex:
        raise HTTPException(status_code=404, detail="Exercise not found")

    log = WorkoutLog(
        user_id=current_user.id,
        exercise_id=payload.exercise_id,
        date=payload.date,
        reps=payload.reps,
        sets=payload.sets,
        band_used=(payload.band_used or "").strip(),
        duration_seconds=payload.duration_seconds,
        mode=payload.mode,
        notes=(payload.notes or "").strip(),
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    all_ex_logs = (
        db.query(WorkoutLog)
        .filter(WorkoutLog.user_id == current_user.id, WorkoutLog.exercise_id == payload.exercise_id)
        .all()
    )
    annotated = _annotate_prs(all_ex_logs)
    created_item = next((item for item in annotated if item["id"] == log.id), None)
    return created_item


@router.delete("/{workout_id}")
def delete_workout(
    workout_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    log = (
        db.query(WorkoutLog)
        .filter(WorkoutLog.id == workout_id, WorkoutLog.user_id == current_user.id)
        .first()
    )
    if not log:
        raise HTTPException(status_code=404, detail="Workout log not found")
    db.delete(log)
    db.commit()
    return {"status": "deleted"}
