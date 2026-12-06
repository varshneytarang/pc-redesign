"""Lead capture tool and its parameterized SQLite storage."""

import json
import logging
import os
import re
import sqlite3
import urllib.request
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Iterator

from langchain_core.tools import tool
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)
_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")
_HTML_TAG = re.compile(r"<[^>]{0,1000}>")

COURSE_OPTIONS = (
    "CMA Foundation",
    "CMA Inter",
    "CMA Final",
    "CA Foundation/CPT",
    "CA Inter/IPCC",
    "CA Final",
    "CS Foundation",
    "CS Executive",
    "CS Professional",
    "Not sure",
)


class InquiryInput(BaseModel):
    name: str = Field(description="The student's or parent's name.")
    phone: str = Field(description="A 10-digit Indian mobile number, optionally with +91.")
    course_interest: str = Field(description="One course option from the system instructions.")
    message: str = Field(description="What the person wants help with.")
    preferred_contact_time: str = Field(
        default="",
        description="Optional suitable time for a callback.",
    )


class InquiryDatabase:
    def __init__(self, path: Path):
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS inquiries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    name TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    course_interest TEXT NOT NULL,
                    message TEXT NOT NULL,
                    session_id TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'new'
                        CHECK (status IN ('new', 'contacted')),
                    consent INTEGER NOT NULL CHECK (consent IN (0, 1))
                )
                """
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_inquiries_created ON inquiries(created_at)"
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_inquiries_phone_created "
                "ON inquiries(phone, created_at)"
            )

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        connection = sqlite3.connect(self.path, timeout=10)
        connection.row_factory = sqlite3.Row
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def save(
        self,
        *,
        name: str,
        phone: str,
        course_interest: str,
        message: str,
        session_id: str,
        consent: bool,
    ) -> tuple[bool, int | None]:
        if not consent:
            raise ValueError("Explicit callback consent is required before saving.")
        name = _clean_field(name)
        if len(name) < 2 or len(name) > 100:
            raise ValueError("Please provide a name between 2 and 100 characters.")

        normalized_phone = _normalize_phone(phone)
        if not normalized_phone:
            raise ValueError("Please provide a valid 10-digit Indian mobile number.")
        if course_interest not in COURSE_OPTIONS:
            raise ValueError("Please choose one of the supported course options.")

        clean_message = _clean_field(message)[:1000]
        now = datetime.now(timezone.utc)
        duplicate_after = (now - timedelta(minutes=10)).isoformat()
        created_at = now.isoformat()
        with self.connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            duplicate = connection.execute(
                "SELECT id FROM inquiries WHERE phone = ? AND created_at >= ? LIMIT 1",
                (normalized_phone, duplicate_after),
            ).fetchone()
            if duplicate:
                return False, int(duplicate["id"])
            cursor = connection.execute(
                """
                INSERT INTO inquiries
                    (created_at, name, phone, course_interest, message, session_id, status, consent)
                VALUES (?, ?, ?, ?, ?, ?, 'new', ?)
                """,
                (
                    created_at,
                    name,
                    normalized_phone,
                    course_interest,
                    clean_message,
                    session_id,
                    1,
                ),
            )
            inquiry_id = int(cursor.lastrowid)

        notify_new_inquiry(
            {
                "id": inquiry_id,
                "created_at": created_at,
                "name": name,
                "phone": normalized_phone,
                "course_interest": course_interest,
                "message": clean_message,
            }
        )
        return True, inquiry_id


def _normalize_phone(value: str) -> str | None:
    compact = re.sub(r"[\s()-]", "", value)
    if not re.fullmatch(r"(?:\+?91)?[6-9]\d{9}", compact):
        return None
    return "+91" + compact[-10:]


def _clean_field(value: str) -> str:
    value = _HTML_TAG.sub(" ", value)
    value = _CONTROL_CHARS.sub(" ", value)
    return " ".join(value.strip().split())


def notify_new_inquiry(inquiry: dict[str, object]) -> None:
    """Send an optional owner-configured webhook notification."""
    webhook_url = os.getenv("INQUIRY_WEBHOOK_URL", "").strip()
    if not webhook_url:
        return
    request = urllib.request.Request(
        webhook_url,
        data=json.dumps(inquiry).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=5):
            pass
    except Exception:
        logger.warning("Inquiry notification webhook failed.")


def create_save_inquiry_tool(
    database: InquiryDatabase,
    session_id: str,
    has_consent: Callable[[], bool],
):
    @tool("save_inquiry", args_schema=InquiryInput)
    def save_inquiry(
        name: str,
        phone: str,
        course_interest: str,
        message: str,
        preferred_contact_time: str = "",
    ) -> str:
        """Save a callback request after the user has explicitly agreed to be contacted."""
        if not has_consent():
            return "VALIDATION_ERROR: Ask for explicit permission to call before saving."
        callback_note = (
            f"{message.strip()} Preferred callback time: {preferred_contact_time.strip()}."
            if preferred_contact_time.strip()
            else message.strip()
        )
        try:
            saved, _inquiry_id = database.save(
                name=name,
                phone=phone,
                course_interest=course_interest,
                message=callback_note,
                session_id=session_id,
                consent=True,
            )
        except ValueError as exc:
            return f"VALIDATION_ERROR: {exc}"
        if not saved:
            return "DUPLICATE_INQUIRY: This number already has a recent enquiry."
        return "INQUIRY_SAVED: The callback request has been recorded successfully."

    return save_inquiry


def admin_list(
    database: InquiryDatabase,
    *,
    limit: int,
    offset: int,
    status: str | None,
) -> tuple[list[dict[str, object]], int]:
    with database.connect() as connection:
        if status:
            count = connection.execute(
                "SELECT COUNT(*) FROM inquiries WHERE status = ?", (status,)
            ).fetchone()[0]
            rows = connection.execute(
                "SELECT * FROM inquiries WHERE status = ? "
                "ORDER BY created_at DESC LIMIT ? OFFSET ?",
                (status, limit, offset),
            ).fetchall()
        else:
            count = connection.execute("SELECT COUNT(*) FROM inquiries").fetchone()[0]
            rows = connection.execute(
                "SELECT * FROM inquiries ORDER BY created_at DESC LIMIT ? OFFSET ?",
                (limit, offset),
            ).fetchall()
    return [dict(row) for row in rows], int(count)


def mark_contacted(database: InquiryDatabase, inquiry_id: int) -> bool:
    with database.connect() as connection:
        cursor = connection.execute(
            "UPDATE inquiries SET status = 'contacted' WHERE id = ?",
            (inquiry_id,),
        )
        return cursor.rowcount == 1
