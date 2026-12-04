import asyncio
import json
import os
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

DATA_DIR = Path("data")
DB_PATH = DATA_DIR / "fitness.db"
SNAPSHOT_DIR = DATA_DIR / "snapshots"
CONFIG_PATH = DATA_DIR / "auto_backup.json"

DEFAULT_CONFIG = {
    "enabled": True,
    "retention_days": 14,
}


def load_backup_config() -> dict:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
    if not CONFIG_PATH.exists():
        save_backup_config(DEFAULT_CONFIG)
        return dict(DEFAULT_CONFIG)
    try:
        data = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        return {
            "enabled": bool(data.get("enabled", True)),
            "retention_days": max(1, min(365, int(data.get("retention_days", 14)))),
        }
    except Exception:
        return dict(DEFAULT_CONFIG)


def save_backup_config(cfg: dict) -> dict:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    clean = {
        "enabled": bool(cfg.get("enabled", True)),
        "retention_days": max(1, min(365, int(cfg.get("retention_days", 14)))),
    }
    CONFIG_PATH.write_text(json.dumps(clean, indent=2), encoding="utf-8")
    return clean


def create_db_snapshot() -> dict:
    """Creates an atomic online backup of SQLite fitness.db."""
    SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
    if not DB_PATH.exists():
        raise FileNotFoundError("Database file not found yet.")

    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d_%H%M%S")
    dest_path = SNAPSHOT_DIR / f"fitness_{stamp}.db"

    src_conn = sqlite3.connect(str(DB_PATH))
    dst_conn = sqlite3.connect(str(dest_path))
    try:
        with dst_conn:
            src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()

    prune_old_snapshots()
    stat = dest_path.stat()
    return {
        "filename": dest_path.name,
        "size_kb": round(stat.st_size / 1024, 1),
        "created_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    }


def prune_old_snapshots() -> int:
    cfg = load_backup_config()
    cutoff = datetime.now(timezone.utc) - timedelta(days=cfg["retention_days"])
    removed = 0
    if not SNAPSHOT_DIR.exists():
        return 0

    for file in SNAPSHOT_DIR.glob("fitness_*.db"):
        mtime = datetime.fromtimestamp(file.stat().st_mtime, tz=timezone.utc)
        if mtime < cutoff:
            file.unlink(missing_ok=True)
            removed += 1
    return removed


def list_snapshots() -> list[dict]:
    SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
    items = []
    for file in sorted(SNAPSHOT_DIR.glob("fitness_*.db"), reverse=True):
        stat = file.stat()
        items.append(
            {
                "filename": file.name,
                "size_kb": round(stat.st_size / 1024, 1),
                "created_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
            }
        )
    return items


async def auto_backup_loop():
    """Background task: takes a daily snapshot if enabled and prunes expired snapshots."""
    while True:
        try:
            cfg = load_backup_config()
            if cfg["enabled"]:
                today_prefix = f"fitness_{datetime.now(timezone.utc).strftime('%Y-%m-%d')}_"
                already_today = any(SNAPSHOT_DIR.glob(f"{today_prefix}*.db"))
                if not already_today and DB_PATH.exists():
                    create_db_snapshot()
                else:
                    prune_old_snapshots()
        except Exception as exc:
            print(f"[AutoBackup] Warning: {exc}")

        await asyncio.sleep(3600)  # Check every hour
