from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.schemas import User, Band, BandCreate, BandOut

router = APIRouter(prefix="/api/bands", tags=["Bands"])


def _to_out(b: Band) -> dict:
    return {
        "id": b.id,
        "name": b.name,
        "color": b.color,
        "resistance": float(b.max_weight or 0.0),
        "unit": b.unit,
    }


@router.get("/", response_model=List[BandOut])
def list_bands(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bands = (
        db.query(Band)
        .filter(Band.user_id == current_user.id)
        .order_by(Band.max_weight.asc(), Band.id.asc())
        .all()
    )
    return [_to_out(b) for b in bands]


@router.post("/", response_model=BandOut)
def create_band(
    payload: BandCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    band = Band(
        user_id=current_user.id,
        name=payload.name.strip(),
        color=payload.color,
        min_weight=0.0,
        max_weight=round(float(payload.resistance), 2),
        unit=payload.unit,
    )
    db.add(band)
    db.commit()
    db.refresh(band)
    return _to_out(band)


@router.delete("/{band_id}")
def delete_band(
    band_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    band = (
        db.query(Band)
        .filter(Band.id == band_id, Band.user_id == current_user.id)
        .first()
    )
    if not band:
        raise HTTPException(status_code=404, detail="Band not found")
    db.delete(band)
    db.commit()
    return {"status": "deleted"}
