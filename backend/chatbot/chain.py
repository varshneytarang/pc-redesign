"""Conversation memory, tool binding and token-stream generation."""

import re
import time
from threading import RLock
from typing import Iterator

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from pydantic import ValidationError

from chatbot.knowledge import load_knowledge
from chatbot.prompts import build_system_prompt
from chatbot.tools import InquiryDatabase, create_save_inquiry_tool
from config import Settings

_SESSION_TTL_SECONDS = 2 * 60 * 60
_AFFIRMATIVE = re.compile(
    r"^\s*(?:yes|yeah|yep|sure|okay|ok|haan|ha|bilkul|ji|theek hai|i agree)\b"
    r"(?:[\s,!.]|$)|\b(?:i agree to be called|you can call me|please call me|"
    r"call kar sakte hain)\b",
    re.IGNORECASE,
)
_NEGATIVE = re.compile(r"^\s*(?:no|nope|not now|do not call|don't call|nahi)\b", re.IGNORECASE)
_INLINE_CONSENT = re.compile(
    r"\b(?:i agree to be called|i consent to (?:a )?call|"
    r"i agree to (?:the )?team calling|permission to call (?:is )?granted)\b",
    re.IGNORECASE,
)
_CONSENT_QUESTION = re.compile(
    r"(?:okay|ok|permission|consent).{0,100}(?:call|calling|contact)|"
    r"(?:call|calling|contact).{0,100}(?:okay|ok|permission|consent)|"
    r"(?:kya|kya aap).{0,100}(?:call|phone).{0,80}(?:theek|anumati|okay|permission)|"
    r"(?:call|phone).{0,100}(?:kar sakte|theek hai|anumati)",
    re.IGNORECASE | re.DOTALL,
)


class SessionLimitReached(Exception):
    """Raised when a session reaches its configured message limit."""


class ConversationStore:
    """Small in-process store; its interface can later be backed by Redis."""

    def __init__(self, maximum_messages: int):
        self.maximum_messages = maximum_messages
        self._lock = RLock()
        self._sessions: dict[str, dict[str, object]] = {}

    def begin_turn(
        self,
        session_id: str,
        user_message: str,
    ) -> tuple[list[object], bool]:
        with self._lock:
            self._expire_old_sessions()
            session = self._sessions.setdefault(
                session_id,
                {"history": [], "updated_at": time.monotonic(), "turns": 0, "consent": False},
            )
            if int(session["turns"]) >= self.maximum_messages:
                raise SessionLimitReached

            history = session["history"]
            consent = bool(session["consent"])
            if _NEGATIVE.search(user_message):
                consent = False
            elif _INLINE_CONSENT.search(user_message):
                consent = True
            elif _AFFIRMATIVE.search(user_message) and _assistant_requested_consent(history):
                consent = True

            session["consent"] = consent
            session["turns"] = int(session["turns"]) + 1
            session["updated_at"] = time.monotonic()
            previous_history = list(history[-9:])
            history.append(HumanMessage(content=user_message))
            session["history"] = history[-40:]
            return previous_history, consent

    def save_assistant_message(self, session_id: str, message: AIMessage) -> None:
        with self._lock:
            session = self._sessions.get(session_id)
            if not session:
                return
            history = session["history"]
            history.append(message)
            session["history"] = history[-40:]
            session["updated_at"] = time.monotonic()

    def has_consent(self, session_id: str) -> bool:
        with self._lock:
            session = self._sessions.get(session_id)
            return bool(session and session["consent"])

    def clear_consent(self, session_id: str) -> None:
        with self._lock:
            session = self._sessions.get(session_id)
            if session:
                session["consent"] = False

    def clear(self, session_id: str) -> None:
        with self._lock:
            self._sessions.pop(session_id, None)

    def _expire_old_sessions(self) -> None:
        cutoff = time.monotonic() - _SESSION_TTL_SECONDS
        for session_id, session in list(self._sessions.items()):
            if float(session["updated_at"]) < cutoff:
                del self._sessions[session_id]


def _assistant_requested_consent(history: list[object]) -> bool:
    for message in reversed(history):
        if isinstance(message, AIMessage):
            return bool(_CONSENT_QUESTION.search(_message_text(message.content)))
    return False


def _message_text(content: object) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return " ".join(
            str(part.get("text", ""))
            for part in content
            if isinstance(part, dict) and part.get("type") == "text"
        )
    return ""


def _stream_model_turn(model, messages: list[object]) -> Iterator[dict[str, object]]:
    for attempt in range(2):
        aggregate = None
        streamed = False
        tool_started = False
        try:
            for chunk in model.stream(messages):
                aggregate = chunk if aggregate is None else aggregate + chunk
                if getattr(chunk, "tool_call_chunks", None):
                    tool_started = True
                text = _message_text(chunk.content)
                if text and not tool_started:
                    streamed = True
                    yield {"kind": "token", "value": text}
            if aggregate is None:
                raise RuntimeError("The model returned an empty response.")
            yield {"kind": "message", "value": aggregate}
            return
        except Exception:
            if attempt == 0:
                if streamed:
                    yield {"kind": "reset"}
                continue
            raise


def stream_conversation(
    *,
    model,
    settings: Settings,
    database: InquiryDatabase,
    sessions: ConversationStore,
    session_id: str,
    history: list[object],
    user_message: str,
) -> Iterator[dict[str, object]]:
    knowledge = load_knowledge(settings.knowledge_path)
    prompt = build_system_prompt(knowledge, settings.institute_phone)
    messages = [
        SystemMessage(content=prompt),
        *history,
        HumanMessage(content=user_message),
    ]
    tool = create_save_inquiry_tool(
        database,
        session_id,
        lambda: sessions.has_consent(session_id),
    )
    model_with_tools = model.bind_tools([tool])
    inquiry_saved = False
    usage_totals = {"input_tokens": 0, "output_tokens": 0}

    for tool_round in range(3):
        aggregate = None
        for event in _stream_model_turn(model_with_tools, messages):
            if event["kind"] == "message":
                aggregate = event["value"]
            else:
                yield event
        if aggregate is None:
            raise RuntimeError("The model did not return a response.")
        usage = getattr(aggregate, "usage_metadata", None) or {}
        usage_totals["input_tokens"] += int(usage.get("input_tokens", 0))
        usage_totals["output_tokens"] += int(usage.get("output_tokens", 0))

        tool_calls = getattr(aggregate, "tool_calls", [])
        if not tool_calls:
            reply = _message_text(aggregate.content)
            if not reply.strip():
                raise RuntimeError("The model returned an empty text response.")
            yield {
                "kind": "final",
                "reply": reply,
                "inquiry_saved": inquiry_saved,
                "token_usage": usage_totals,
                "assistant_message": AIMessage(content=reply),
            }
            return

        messages.append(aggregate)
        if tool_round == 2:
            for tool_call in tool_calls:
                messages.append(
                    ToolMessage(
                        content="VALIDATION_ERROR: Do not save more than one enquiry per reply.",
                        tool_call_id=tool_call["id"],
                    )
                )
            yield {
                "kind": "final",
                "reply": (
                    "I couldn't complete that callback request just now. "
                    "Please try again or contact the institute directly."
                ),
                "inquiry_saved": inquiry_saved,
                "token_usage": usage_totals,
                "assistant_message": AIMessage(
                    content="I couldn't complete that callback request just now."
                ),
            }
            return

        for tool_call in tool_calls:
            try:
                tool_result = tool.invoke(tool_call.get("args", {}))
            except ValidationError:
                tool_result = (
                    "VALIDATION_ERROR: Name, valid Indian mobile number, course interest, "
                    "and enquiry message are required. Ask for the missing or invalid field."
                )
            if isinstance(tool_result, str) and tool_result.startswith("INQUIRY_SAVED:"):
                inquiry_saved = True
            messages.append(
                ToolMessage(content=str(tool_result), tool_call_id=tool_call["id"])
            )

    raise RuntimeError("The model did not complete the response.")
