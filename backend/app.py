"""Flask application factory and the public/admin API."""

import csv
import hmac
import html
import json
import logging
import re
import time
import uuid
from io import StringIO
from itertools import chain
from typing import Any

from flask import Flask, Response, g, jsonify, request, stream_with_context
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from langchain_core.messages import AIMessage
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge

from chatbot.chain import ConversationStore, SessionLimitReached, stream_conversation
from chatbot.knowledge import reload_knowledge
from chatbot.tools import InquiryDatabase, admin_list, mark_contacted
from config import Settings, load_settings
from llm_factory import get_llm

logger = logging.getLogger("pcb_chat")
if not logger.handlers:
    logger.addHandler(logging.StreamHandler())
    logger.setLevel(logging.INFO)
    logger.propagate = False
_TAG_PATTERN = re.compile(r"<[^>]{0,1000}>")
_CONTROL_PATTERN = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_FALLBACK_REPLY = (
    "I'm sorry, I can't reach the chat service right now."
)


def _request_id() -> str:
    return uuid.uuid4().hex


def _clean_message(value: object) -> str:
    if not isinstance(value, str):
        raise ValueError("message must be text.")
    cleaned = html.unescape(value)
    cleaned = _TAG_PATTERN.sub(" ", cleaned)
    cleaned = _CONTROL_PATTERN.sub("", cleaned).strip()
    if not cleaned:
        raise ValueError("message cannot be empty.")
    if len(cleaned) > 500:
        raise ValueError("message must be 500 characters or fewer.")
    return cleaned


def _clean_session_id(value: object) -> str:
    if not isinstance(value, str):
        raise ValueError("session_id must be a UUID.")
    try:
        return str(uuid.UUID(value))
    except (ValueError, AttributeError) as exc:
        raise ValueError("session_id must be a valid UUID.") from exc


def _error(code: str, message: str, status: int) -> tuple[Any, int]:
    return jsonify(
        {
            "error": {
                "code": code,
                "message": message,
                "request_id": getattr(g, "request_id", None),
            }
        }
    ), status


def _sse(event: str, payload: dict[str, object]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _safe_csv_cell(value: object) -> object:
    if isinstance(value, str) and value.startswith(("=", "+", "-", "@", "\t", "\r")):
        return "'" + value
    return value


def _log_model_completion(request_id: str, started_at: float, settings: Settings, event):
    usage = event.get("token_usage", {})
    logger.info(
        "request_id=%s latency_ms=%s provider=%s input_tokens=%s output_tokens=%s",
        request_id,
        round((time.perf_counter() - started_at) * 1000, 1),
        settings.provider,
        usage.get("input_tokens", 0),
        usage.get("output_tokens", 0),
    )


def _admin_authorized(settings: Settings) -> bool:
    if not settings.admin_token:
        return False
    header = request.headers.get("Authorization", "")
    scheme, separator, token = header.partition(" ")
    return bool(
        separator
        and scheme.lower() == "bearer"
        and hmac.compare_digest(token, settings.admin_token)
    )


def create_app(settings: Settings | None = None, model: Any | None = None) -> Flask:
    """Create the API and fail early when the selected model is misconfigured."""
    settings = settings or load_settings()
    model = model if model is not None else get_llm(settings)

    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=settings.secret_key,
        MAX_CONTENT_LENGTH=16 * 1024,
        JSON_SORT_KEYS=False,
    )
    CORS(app, resources={r"/api/*": {"origins": list(settings.allowed_origins)}})
    limiter = Limiter(
        key_func=get_remote_address,
        app=app,
        default_limits=list(settings.rate_limit),
        storage_uri=settings.rate_limit_storage_uri,
        headers_enabled=True,
    )
    database = InquiryDatabase(settings.database_path)
    sessions = ConversationStore(settings.max_session_messages)
    app.extensions["pcb_settings"] = settings
    app.extensions["pcb_model"] = model
    app.extensions["pcb_database"] = database
    app.extensions["pcb_sessions"] = sessions
    app.extensions["pcb_limiter"] = limiter

    @app.before_request
    def begin_request() -> None:
        g.request_id = _request_id()
        g.started_at = time.perf_counter()

    @app.after_request
    def finish_request(response: Response) -> Response:
        elapsed_ms = round((time.perf_counter() - g.started_at) * 1000, 1)
        logger.info(
            "request_id=%s method=%s path=%s status=%s latency_ms=%s provider=%s",
            g.request_id,
            request.method,
            request.path,
            response.status_code,
            elapsed_ms,
            settings.provider,
        )
        response.headers["X-Request-ID"] = g.request_id
        return response

    @app.errorhandler(RequestEntityTooLarge)
    def handle_large_request(error: RequestEntityTooLarge):
        return _error("request_too_large", "Request body must be 16 KB or smaller.", 413)

    @app.errorhandler(HTTPException)
    def handle_http_error(error: HTTPException):
        if error.code == 404:
            return _error("not_found", "The requested endpoint was not found.", 404)
        return _error("http_error", error.description, error.code or 500)

    @app.errorhandler(Exception)
    def handle_unexpected_error(error: Exception):
        logger.error(
            "request_id=%s unexpected_error_type=%s",
            getattr(g, "request_id", "unknown"),
            type(error).__name__,
        )
        return _error(
            "internal_error",
            "Something went wrong. Please try again.",
            500,
        )

    @app.get("/api/health")
    @limiter.exempt
    def health():
        return jsonify({"status": "ok", "provider": settings.provider})

    @app.post("/api/chat/reset")
    def reset_chat():
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _error("invalid_json", "Send a JSON object with session_id.", 400)
        try:
            session_id = _clean_session_id(body.get("session_id"))
        except ValueError as exc:
            return _error("validation_error", str(exc), 400)
        sessions.clear(session_id)
        return jsonify({"status": "reset"})

    @app.post("/api/chat")
    def chat():
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _error("invalid_json", "Send a JSON object with session_id and message.", 400)
        try:
            session_id = _clean_session_id(body.get("session_id"))
            message = _clean_message(body.get("message"))
        except ValueError as exc:
            return _error("validation_error", str(exc), 400)
        try:
            history, _consent = sessions.begin_turn(session_id, message)
        except SessionLimitReached:
            return _error(
                "session_limit",
                "This chat has reached its message limit. Start a new chat to continue.",
                429,
            )

        conversation = stream_conversation(
            model=model,
            settings=settings,
            database=database,
            sessions=sessions,
            session_id=session_id,
            history=history,
            user_message=message,
        )
        stream_enabled = request.args.get("stream", "true").lower() not in {
            "0",
            "false",
            "no",
        }

        if not stream_enabled:
            events = []
            try:
                events = list(conversation)
            except Exception:
                logger.warning("request_id=%s model_request_failed", g.request_id)
                return _error("model_unavailable", _friendly_failure(settings), 502)
            final = next((event for event in reversed(events) if event["kind"] == "final"), None)
            if not final:
                return _error("model_unavailable", _friendly_failure(settings), 502)
            _log_model_completion(g.request_id, g.started_at, settings, final)
            sessions.save_assistant_message(session_id, final["assistant_message"])
            if final["inquiry_saved"]:
                sessions.clear_consent(session_id)
            return jsonify(
                {
                    "reply": final["reply"],
                    "inquiry_saved": final["inquiry_saved"],
                    "request_id": g.request_id,
                }
            )

        try:
            first_event = next(conversation)
        except StopIteration:
            return _error("model_unavailable", _friendly_failure(settings), 502)
        except Exception:
            logger.warning("request_id=%s model_request_failed", g.request_id)
            return _error("model_unavailable", _friendly_failure(settings), 502)

        def generate_events():
            pending_events = [first_event]
            try:
                for event in chain(pending_events, conversation):
                    if event["kind"] == "token":
                        yield _sse("token", {"token": event["value"]})
                    elif event["kind"] == "reset":
                        yield _sse("reset", {})
                    elif event["kind"] == "final":
                        _log_model_completion(
                            g.request_id,
                            g.started_at,
                            settings,
                            event,
                        )
                        sessions.save_assistant_message(
                            session_id,
                            event["assistant_message"],
                        )
                        if event["inquiry_saved"]:
                            sessions.clear_consent(session_id)
                        yield _sse(
                            "done",
                            {
                                "reply": event["reply"],
                                "inquiry_saved": event["inquiry_saved"],
                                "request_id": g.request_id,
                            },
                        )
            except Exception:
                logger.warning("request_id=%s model_stream_failed", g.request_id)
                fallback = _friendly_failure(settings)
                sessions.save_assistant_message(
                    session_id,
                    AIMessage(content=fallback),
                )
                yield _sse(
                    "done",
                    {
                        "reply": fallback,
                        "inquiry_saved": False,
                        "error": "model_unavailable",
                        "request_id": g.request_id,
                    },
                )

        response = Response(
            stream_with_context(generate_events()),
            mimetype="text/event-stream",
        )
        response.headers["Cache-Control"] = "no-cache, no-transform"
        response.headers["X-Accel-Buffering"] = "no"
        return response

    @app.get("/api/admin/inquiries")
    def list_inquiries():
        if not _admin_authorized(settings):
            return _error("unauthorized", "Valid admin bearer token required.", 401)
        try:
            page = int(request.args.get("page", "1"))
            per_page = int(request.args.get("per_page", "25"))
        except ValueError:
            return _error("validation_error", "page and per_page must be integers.", 400)
        if page < 1 or not 1 <= per_page <= 100:
            return _error("validation_error", "Use page >= 1 and per_page from 1 to 100.", 400)
        status = request.args.get("status")
        if status not in (None, "new", "contacted"):
            return _error("validation_error", "status must be new or contacted.", 400)
        inquiries, total = admin_list(
            database,
            limit=per_page,
            offset=(page - 1) * per_page,
            status=status,
        )
        return jsonify(
            {
                "inquiries": inquiries,
                "page": page,
                "per_page": per_page,
                "total": total,
            }
        )

    @app.patch("/api/admin/inquiries/<int:inquiry_id>")
    def update_inquiry(inquiry_id: int):
        if not _admin_authorized(settings):
            return _error("unauthorized", "Valid admin bearer token required.", 401)
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or body.get("status") != "contacted":
            return _error("validation_error", "Only status=contacted is supported.", 400)
        if not mark_contacted(database, inquiry_id):
            return _error("not_found", "Inquiry was not found.", 404)
        return jsonify({"id": inquiry_id, "status": "contacted"})

    @app.get("/api/admin/inquiries.csv")
    def export_inquiries():
        if not _admin_authorized(settings):
            return _error("unauthorized", "Valid admin bearer token required.", 401)
        status = request.args.get("status")
        if status not in (None, "new", "contacted"):
            return _error("validation_error", "status must be new or contacted.", 400)
        with database.connect() as connection:
            if status:
                rows = connection.execute(
                    "SELECT * FROM inquiries WHERE status = ? ORDER BY created_at DESC",
                    (status,),
                ).fetchall()
            else:
                rows = connection.execute(
                    "SELECT * FROM inquiries ORDER BY created_at DESC"
                ).fetchall()
        output = StringIO()
        writer = csv.writer(output)
        writer.writerow(
            [
                "id",
                "created_at",
                "name",
                "phone",
                "course_interest",
                "message",
                "session_id",
                "status",
                "consent",
            ]
        )
        writer.writerows([[_safe_csv_cell(value) for value in tuple(row)] for row in rows])
        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-Disposition": "attachment; filename=pcb-inquiries.csv"},
        )

    @app.post("/api/admin/reload-knowledge")
    def refresh_knowledge():
        if not _admin_authorized(settings):
            return _error("unauthorized", "Valid admin bearer token required.", 401)
        try:
            reload_knowledge(settings.knowledge_path)
        except OSError:
            return _error("knowledge_unavailable", "The knowledge file could not be loaded.", 500)
        return jsonify({"status": "reloaded"})

    return app


def _friendly_failure(settings: Settings) -> str:
    if settings.institute_phone:
        return f"{_FALLBACK_REPLY} Please call the institute at {settings.institute_phone}."
    return (
        f"{_FALLBACK_REPLY} Please try again later or use the website enquiry form "
        "to request a callback."
    )


app = create_app()
