import re
from collections import defaultdict
from datetime import date, datetime, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.schemas import User, Category, Exercise, WorkoutLog

router = APIRouter(prefix="/api/stats", tags=["Stats"])

def parse_max_resistance(band_str: str) -> float:
    """Extracts the resistance float from strings like 'Red + Black (27.2 kg)'."""
    if not band_str:
        return 0.0
    normalized = band_str.replace(",", ".")
    numbers = [float(n) for n in re.findall(r"\d+(?:\.\d+)?", normalized)]
    return round(max(numbers), 2) if numbers else 0.0

@router.get("/overview")
def get_stats_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    logs = (
        db.query(WorkoutLog)
        .filter(WorkoutLog.user_id == current_user.id)
        .order_by(WorkoutLog.date.asc(), WorkoutLog.id.asc())
        .all()
    )
    exercises = db.query(Exercise).filter(Exercise.user_id == current_user.id).all()
    categories = db.query(Category).filter(Category.user_id == current_user.id).all()

    ex_map = {e.id: e for e in exercises}
    cat_map = {c.id: c.name for c in categories}

    # 1. Active Dates & Streaks
    active_dates = sorted({l.date[:10] for l in logs if l.date})
    active_set = set(active_dates)

    today = date.today()
    current_streak = 0
    check_day = today if today.isoformat() in active_set else (today - timedelta(days=1))
    while check_day.isoformat() in active_set:
        current_streak += 1
        check_day -= timedelta(days=1)

    longest_streak = 0
    running = 0
    prev_date = None
    for d_str in active_dates:
        try:
            d_obj = datetime.strptime(d_str, "%Y-%m-%d").date()
        except ValueError:
            continue
        if prev_date and (d_obj - prev_date).days == 1:
            running += 1
        else:
            running = 1
        longest_streak = max(longest_streak, running)
        prev_date = d_obj

    # 2. Last 28 Days Heatmap & Weekly Consistency
    daily_sets = defaultdict(int)
    daily_reps = defaultdict(int)
    for l in logs:
        d_key = l.date[:10]
        daily_sets[d_key] += l.sets
        daily_reps[d_key] += l.sets * l.reps

    last_28_days = []
    workouts_this_week = 0
    start_of_week = today - timedelta(days=today.weekday())  # Monday

    for i in range(27, -1, -1):
        d_obj = today - timedelta(days=i)
        d_iso = d_obj.isoformat()
        sets_count = daily_sets.get(d_iso, 0)
        if d_obj >= start_of_week and sets_count > 0:
            workouts_this_week += 1
        last_28_days.append(
            {
                "date": d_iso,
                "weekday": d_obj.strftime("%a"),
                "sets": sets_count,
                "reps": daily_reps.get(d_iso, 0),
            }
        )

    # 3. Category Breakdown & Per-Exercise Progression
    category_reps = defaultdict(int)
    exercise_history = defaultdict(list)

    for l in logs:
        ex = ex_map.get(l.exercise_id)
        if not ex:
            continue
        cat_name = cat_map.get(ex.category_id, "Uncategorized")
        total_r = l.sets * l.reps
        category_reps[cat_name] += total_r

        exercise_history[ex.id].append(
            {
                "date": l.date[:10],
                "sets": l.sets,
                "reps": l.reps,
                "total_reps": total_r,
                "band_used": l.band_used,
                "max_resistance": parse_max_resistance(l.band_used),
            }
        )

    category_breakdown = [
        {"category": k, "total_reps": v}
        for k, v in sorted(category_reps.items(), key=lambda x: x[1], reverse=True)
    ]

    return {
        "summary": {
            "total_workouts": len(active_dates),
            "total_sets": sum(l.sets for l in logs),
            "total_reps": sum(l.sets * l.reps for l in logs),
            "current_streak": current_streak,
            "longest_streak": longest_streak,
            "workouts_this_week": workouts_this_week,
        },
        "last_28_days": last_28_days,
        "category_breakdown": category_breakdown,
        "exercise_history": dict(exercise_history),
    }
