import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
CONF_PATH = BASE_DIR / "ft.conf"


def load_config(path: Path) -> dict:
    config = {}
    if path.exists():
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                config[key.strip()] = value.strip()
    return config


def _parse_bool(val: str) -> bool:
    return str(val).strip().lower() in {"1", "true", "yes", "on"}


_conf = load_config(CONF_PATH)

class Settings:
    APP_NAME: str = os.getenv("APP_NAME", _conf.get("APP_NAME", "Fitness Tracker"))
    SECRET_KEY: str = os.getenv("SECRET_KEY", _conf.get("SECRET_KEY", "fallback-secret-key"))
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", _conf.get("ACCESS_TOKEN_EXPIRE_MINUTES", 10080))
    )
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL", _conf.get("DATABASE_URL", "sqlite:///./data/fitness_tracker.db")
    )
    PORT: int = int(os.getenv("PORT", _conf.get("PORT", 8000)))
    ALLOW_REGISTRATION: bool = _parse_bool(
        os.getenv(
            "ALLOW_SIGNUP",
            os.getenv(
                "ALLOW_REGISTRATION",
                _conf.get("ALLOW_SIGNUP", _conf.get("ALLOW_REGISTRATION", "true")),
            ),
        )
    )
    ALLOW_SIGNUP: bool = ALLOW_REGISTRATION


settings = Settings()
