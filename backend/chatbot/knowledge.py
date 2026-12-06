"""Load and refresh the owner-maintained institute knowledge file."""

from pathlib import Path
from threading import RLock

_lock = RLock()
_path: Path | None = None
_knowledge = ""


def load_knowledge(path: Path) -> str:
    global _knowledge, _path
    with _lock:
        if _path != path or not _knowledge:
            _path = path
            _knowledge = path.read_text(encoding="utf-8")
        return _knowledge


def reload_knowledge(path: Path) -> str:
    global _knowledge, _path
    with _lock:
        _path = path
        _knowledge = path.read_text(encoding="utf-8")
        return _knowledge
