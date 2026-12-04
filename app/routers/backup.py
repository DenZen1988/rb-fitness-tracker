import json
from datetime import datetime, timezone
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import JSONResponse, FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.schemas import (
    User,
    Category,
    Exercise,
    WorkoutLog,
    Band,
    Routine,
    RoutineItem,
    MealLog,
)
from app.core.auto_backup import (
    SNAPSHOT_DIR,
    load_backup_config,
    save_backup_config,
    create_db_snapshot,
    prune_old_snapshots,
    list_snapshots,
)

router = APIRouter(prefix="/api/backup", tags=["Backup"])


class AutoBackupSettingsIn(BaseModel):
    enabled: bool
    retention_days: int = Field(default=14, ge=1, le=365)


@router.get("/auto-settings")
def get_auto_backup_settings(current_user: User = Depends(get_current_user)):
    return {
        "config": load_backup_config(),
        "snapshots": list_snapshots(),
    }


@router.put("/auto-settings")
def update_auto_backup_settings(
    payload: AutoBackupSettingsIn,
    current_user: User = Depends(get_current_user),
):
    cfg = save_backup_config(payload.model_dump())
    prune_old_snapshots()
    return {
        "config": cfg,
        "snapshots": list_snapshots(),
    }


@router.post("/snapshots/now")
def trigger_snapshot_now(current_user: User = Depends(get_current_user)):
    snap = create_db_snapshot()
    return {
        "snapshot": snap,
        "snapshots": list_snapshots(),
    }


@router.get("/snapshots/{filename}")
def download_snapshot(
    filename: str,
    current_user: User = Depends(get_current_user),
):
    safe_name = Path(filename).name
    target = SNAPSHOT_DIR / safe_name
    if not safe_name.startswith("fitness_") or not target.exists():
        raise HTTPException(status_code=404, detail="Snapshot not found")
    return FileResponse(
        path=str(target),
        filename=safe_name,
        media_type="application/octet-stream",
    )


@router.delete("/snapshots/{filename}")
def delete_snapshot(
    filename: str,
    current_user: User = Depends(get_current_user),
):
    safe_name = Path(filename).name
    target = SNAPSHOT_DIR / safe_name
    if not safe_name.startswith("fitness_") or not target.exists():
        raise HTTPException(status_code=404, detail="Snapshot not found")
    target.unlink()
    return {"status": "deleted", "snapshots": list_snapshots()}


@router.get("/export")
def export_backup(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bands = db.query(Band).filter(Band.user_id == current_user.id).all()
    categories = db.query(Category).filter(Category.user_id == current_user.id).all()
    exercises = db.query(Exercise).filter(Exercise.user_id == current_user.id).all()
    routines = db.query(Routine).filter(Routine.user_id == current_user.id).all()
    logs = db.query(WorkoutLog).filter(WorkoutLog.user_id == current_user.id).all()
    meals = db.query(MealLog).filter(MealLog.user_id == current_user.id).all()

    data = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "username": current_user.username,
        "theme": current_user.theme,
        "bands": [
            {
                "id": b.id,
                "name": b.name,
                "color": b.color,
                "resistance": float(b.max_weight or 0.0),
                "unit": b.unit,
            }
            for b in bands
        ],
        "categories": [{"id": c.id, "name": c.name} for c in categories],
        "exercises": [
            {
                "id": e.id,
                "category_id": e.category_id,
                "name": e.name,
                "default_band": e.default_band,
                "notes": e.notes,
            }
            for e in exercises
        ],
        "routines": [
            {
                "id": r.id,
                "name": r.name,
                "description": r.description,
                "items": [
                    {
                        "exercise_id": it.exercise_id,
                        "position": it.position,
                        "target_sets": it.target_sets,
                        "target_reps": it.target_reps,
                        "band_override": it.band_override,
                    }
                    for it in sorted(r.items, key=lambda x: x.position)
                ],
            }
            for r in routines
        ],
        "workout_logs": [
            {
                "id": l.id,
                "exercise_id": l.exercise_id,
                "date": l.date,
                "reps": l.reps,
                "sets": l.sets,
                "band_used": l.band_used,
                "duration_seconds": l.duration_seconds,
                "mode": l.mode,
                "notes": l.notes,
            }
            for l in logs
        ],
        "meals": [
            {
                "date": m.date,
                "meal_type": m.meal_type,
                "food": m.food,
                "calories": m.calories,
                "protein_g": float(m.protein_g or 0.0),
                "notes": m.notes,
            }
            for m in meals
        ],
    }

    return JSONResponse(content=data)


@router.post("/import")
async def import_backup(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        raw = await file.read()
        payload = json.loads(raw.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON backup file")

    if not isinstance(payload, dict) or "categories" not in payload or "exercises" not in payload:
        raise HTTPException(status_code=400, detail="Backup structure is missing required fields")

    # Clear existing user data cleanly
    db.query(WorkoutLog).filter(WorkoutLog.user_id == current_user.id).delete()
    for r in db.query(Routine).filter(Routine.user_id == current_user.id).all():
        db.delete(r)
    db.query(Exercise).filter(Exercise.user_id == current_user.id).delete()
    db.query(Category).filter(Category.user_id == current_user.id).delete()
    db.query(Band).filter(Band.user_id == current_user.id).delete()
    db.query(MealLog).filter(MealLog.user_id == current_user.id).delete()
    db.flush()

    # Restore bands
    for b in payload.get("bands", []):
        res_val = float(b.get("resistance", b.get("max_weight", 0.0)))
        db.add(
            Band(
                user_id=current_user.id,
                name=b["name"],
                color=b.get("color", "#f97316"),
                min_weight=0.0,
                max_weight=round(res_val, 2),
                unit=b.get("unit", "kg"),
            )
        )
    for m in payload.get("meals", []):
        db.add(
            MealLog(
                user_id=current_user.id,
                date=m["date"],
                meal_type=m.get("meal_type", "Meal"),
                food=m["food"],
                calories=int(m.get("calories", 0)),
                protein_g=float(m.get("protein_g", 0.0)),
                notes=m.get("notes", ""),
            )
        )

    # Restore categories & map old IDs -> new IDs
    cat_id_map = {}
    for c in payload.get("categories", []):
        new_cat = Category(user_id=current_user.id, name=c["name"])
        db.add(new_cat)
        db.flush()
        cat_id_map[c["id"]] = new_cat.id

    # Restore exercises & map old IDs -> new IDs
    ex_id_map = {}
    for e in payload.get("exercises", []):
        mapped_cat_id = cat_id_map.get(e["category_id"])
        if not mapped_cat_id:
            continue
        new_ex = Exercise(
            user_id=current_user.id,
            category_id=mapped_cat_id,
            name=e["name"],
            default_band=e.get("default_band", ""),
            notes=e.get("notes", ""),
        )
        db.add(new_ex)
        db.flush()
        ex_id_map[e["id"]] = new_ex.id

    # Restore routines
    for r in payload.get("routines", []):
        new_routine = Routine(
            user_id=current_user.id,
            name=r["name"],
            description=r.get("description", ""),
        )
        db.add(new_routine)
        db.flush()
        for idx, it in enumerate(r.get("items", [])):
            mapped_ex_id = ex_id_map.get(it["exercise_id"])
            if not mapped_ex_id:
                continue
            db.add(
                RoutineItem(
                    routine_id=new_routine.id,
                    exercise_id=mapped_ex_id,
                    position=it.get("position", idx),
                    target_sets=it.get("target_sets", 3),
                    target_reps=it.get("target_reps", 12),
                    band_override=it.get("band_override", ""),
                )
            )

    # Restore workout logs
    restored_logs = 0
    for l in payload.get("workout_logs", []):
        mapped_ex_id = ex_id_map.get(l["exercise_id"])
        if not mapped_ex_id:
            continue
        db.add(
            WorkoutLog(
                user_id=current_user.id,
                exercise_id=mapped_ex_id,
                date=l["date"],
                reps=l["reps"],
                sets=l.get("sets", 1),
                band_used=l.get("band_used", ""),
                duration_seconds=l.get("duration_seconds", 0),
                mode=l.get("mode", "manual"),
                notes=l.get("notes", ""),
            )
        )
        restored_logs += 1

    db.commit()
    return {
        "status": "restored",
        "categories": len(cat_id_map),
        "exercises": len(ex_id_map),
        "workout_logs": restored_logs,
    }
