"""Environment-backed application settings."""

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")


def _read_float(name: str, default: float, minimum: float, maximum: float) -> float:
    value = os.getenv(name, str(default))
    try:
        parsed = float(value)
    except ValueError as exc:
        raise ValueError(f"{name} must be a number.") from exc
    if not minimum <= parsed <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}.")
    return parsed


def _read_int(name: str, default: int, minimum: int, maximum: int) -> int:
    value = os.getenv(name, str(default))
    try:
        parsed = int(value)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer.") from exc
    if not minimum <= parsed <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}.")
    return parsed


@dataclass(frozen=True)
class Settings:
    provider: str
    model: str
    temperature: float
    max_tokens: int | None
    base_url: str | None
    allowed_origins: tuple[str, ...]
    secret_key: str
    admin_token: str
    rate_limit: tuple[str, ...]
    rate_limit_storage_uri: str
    institute_phone: str
    knowledge_path: Path
    database_path: Path
    request_timeout: float
    max_session_messages: int


def load_settings() -> Settings:
    """Load settings and reject malformed values before serving requests."""
    provider = os.getenv("LLM_PROVIDER", "ollama").strip().lower()
    model = os.getenv("LLM_MODEL", "llama3.2").strip()
    if not model:
        raise ValueError("LLM_MODEL cannot be empty.")

    max_tokens_value = os.getenv("LLM_MAX_TOKENS", "").strip()
    max_tokens = None
    if max_tokens_value:
        try:
            max_tokens = int(max_tokens_value)
        except ValueError as exc:
            raise ValueError("LLM_MAX_TOKENS must be a positive integer.") from exc
        if max_tokens < 1:
            raise ValueError("LLM_MAX_TOKENS must be a positive integer.")

    secret_key = os.getenv("SECRET_KEY", "").strip()
    if len(secret_key) < 24 or secret_key.startswith("replace-with-"):
        raise ValueError("Set SECRET_KEY to a random value of at least 24 characters.")
    admin_token = os.getenv("ADMIN_TOKEN", "").strip()
    if len(admin_token) < 24 or admin_token.startswith("replace-with-"):
        raise ValueError("Set ADMIN_TOKEN to a random value of at least 24 characters.")

    origins = tuple(
        origin.strip().rstrip("/")
        for origin in os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if origin.strip()
    )
    if not origins:
        raise ValueError("ALLOWED_ORIGINS must contain at least one browser origin.")

    limits = tuple(
        limit.strip()
        for limit in os.getenv("RATE_LIMIT", "20 per minute;200 per day").split(";")
        if limit.strip()
    )
    database_path = os.getenv("DATABASE_PATH", "").strip()
    if not database_path:
        database_path = (
            "/tmp/pcb-inquiries.db"
            if os.getenv("VERCEL") == "1"
            else str(BACKEND_DIR / "data" / "inquiries.db")
        )

    return Settings(
        provider=provider,
        model=model,
        temperature=_read_float("LLM_TEMPERATURE", 0.3, 0, 2),
        max_tokens=max_tokens,
        base_url=os.getenv("LLM_BASE_URL", "").strip() or None,
        allowed_origins=origins,
        secret_key=secret_key,
        admin_token=admin_token,
        rate_limit=limits,
        rate_limit_storage_uri=os.getenv("RATE_LIMIT_STORAGE_URI", "memory://").strip(),
        institute_phone=os.getenv("INSTITUTE_PHONE", "").strip(),
        knowledge_path=BACKEND_DIR / "data" / "knowledge.md",
        database_path=Path(database_path),
        request_timeout=_read_float("LLM_TIMEOUT_SECONDS", 25, 1, 120),
        max_session_messages=_read_int("MAX_MESSAGES_PER_SESSION", 80, 5, 500),
    )
