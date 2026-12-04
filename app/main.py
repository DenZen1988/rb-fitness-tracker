import asyncio
import struct
import zlib
from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from app.core.database import Base, engine
from app.core.auto_backup import auto_backup_loop
from app.routers import auth, categories, exercises, workouts, backup, bands, routines, stats, meals

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Fitness Tracker")


@app.on_event("startup")
async def start_background_tasks():
    asyncio.create_task(auto_backup_loop())


app.mount("/static", StaticFiles(directory="app/static"), name="static")

app.include_router(auth.router)
app.include_router(categories.router)
app.include_router(exercises.router)
app.include_router(workouts.router)
app.include_router(backup.router)
app.include_router(bands.router)
app.include_router(routines.router)
app.include_router(stats.router)
app.include_router(meals.router)

STATIC_DIR = Path(__file__).resolve().parent / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

def _build_flat_orange_black_png(size: int = 180) -> bytes:
    """Generates a crisp flat 180x180 Orange & Black PNG icon for iOS Home Screen without extra dependencies."""
    bg = (9, 9, 11, 255)       # #09090b Carbon Black
    fg = (249, 115, 22, 255)   # #f97316 Vibrant Orange
    raw = bytearray()

    for y in range(size):
        raw.append(0)  # filter type 0
        for x in range(size):
            # Outer orange border (6px)
            in_border = (8 <= x < size - 8 and 8 <= y < size - 8) and not (
                14 <= x < size - 14 and 14 <= y < size - 14
            )
            # Flat dumbbell geometry
            left_plate = 50 <= x <= 64 and 44 <= y <= 136
            right_plate = 116 <= x <= 130 and 44 <= y <= 136
            left_cap = 32 <= x <= 42 and 68 <= y <= 112
            right_cap = 138 <= x <= 148 and 68 <= y <= 112
            top_bar = 64 <= x <= 116 and 62 <= y <= 74
            bot_bar = 64 <= x <= 116 and 106 <= y <= 118

            px = fg if (in_border or left_plate or right_plate or left_cap or right_cap or top_bar or bot_bar) else bg
            raw.extend(px)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack("!IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")


@app.get("/apple-touch-icon.png", include_in_schema=False)
@app.get("/apple-touch-icon-precomposed.png", include_in_schema=False)
def apple_touch_icon():
    return Response(content=_build_flat_orange_black_png(180), media_type="image/png")

@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return FileResponse("app/static/icons/icon.svg", media_type="image/svg+xml")

@app.get("/sw.js", include_in_schema=False)
def service_worker():
    return FileResponse("app/static/sw.js", media_type="application/javascript")

@app.get("/")
def serve_frontend():
    index_file = STATIC_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    return {"message": f"{settings.APP_NAME} API is running! Frontend coming in Step 2."}
