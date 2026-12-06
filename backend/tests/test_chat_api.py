import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from langchain_core.messages import AIMessage, AIMessageChunk

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

os.environ.update(
    {
        "LLM_PROVIDER": "openai",
        "LLM_MODEL": "gpt-4o-mini",
        "OPENAI_API_KEY": "test-key-not-used",
        "SECRET_KEY": "test-secret-key-long-enough-for-tests",
        "ADMIN_TOKEN": "test-admin-token-long-enough-for-tests",
    }
)

from app import create_app  # noqa: E402
from chatbot.chain import ConversationStore  # noqa: E402
from chatbot.prompts import build_system_prompt  # noqa: E402
from chatbot.tools import InquiryDatabase  # noqa: E402
from config import Settings, load_settings  # noqa: E402


class SettingsTests(unittest.TestCase):
    def test_vercel_uses_temporary_database_path_by_default(self):
        with patch.dict(os.environ, {"VERCEL": "1", "DATABASE_PATH": ""}):
            self.assertEqual(load_settings().database_path, Path("/tmp/pcb-inquiries.db"))

    def test_database_path_can_be_overridden(self):
        database_path = Path(tempfile.gettempdir()) / "custom-inquiries.db"
        with patch.dict(os.environ, {"DATABASE_PATH": str(database_path)}):
            self.assertEqual(load_settings().database_path, database_path)


class FakeModel:
    def bind_tools(self, _tools):
        return self

    def stream(self, _messages):
        yield AIMessageChunk(content="Please check the verified course information.")


def build_settings(directory: str) -> Settings:
    return Settings(
        provider="test-provider",
        model="test-model",
        temperature=0.3,
        max_tokens=None,
        base_url=None,
        allowed_origins=("http://localhost:5173",),
        secret_key="test-secret-key-long-enough-for-tests",
        admin_token="test-admin-token-long-enough-for-tests",
        rate_limit=("20 per minute",),
        rate_limit_storage_uri="memory://",
        institute_phone="",
        knowledge_path=BACKEND_DIR / "data" / "knowledge.md",
        database_path=Path(directory) / "inquiries.db",
        request_timeout=5,
        max_session_messages=20,
    )


class ChatApiTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.settings = build_settings(self.temporary_directory.name)
        self.app = create_app(self.settings, FakeModel())
        self.client = self.app.test_client()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def test_prompt_identifies_demo_knowledge_as_fictional(self):
        prompt = build_system_prompt("DEMO SAMPLE ONLY\n- Fees: INR 15,000", "")
        self.assertIn("Only the section titled", prompt)
        self.assertIn("preface every such answer with", prompt)
        self.assertIn("never give demo contact details", prompt)

    def test_health_reports_provider_without_secrets(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json, {"status": "ok", "provider": "test-provider"})
        self.assertNotIn("test-admin-token", response.get_data(as_text=True))

    def test_chat_streams_tokens_and_finishes_with_metadata(self):
        response = self.client.post(
            "/api/chat",
            json={
                "session_id": "f3789720-04e6-40b3-a0e3-7d394823ee82",
                "message": "Which courses are offered?",
            },
            buffered=True,
        )
        body = response.get_data(as_text=True)
        self.assertEqual(response.status_code, 200)
        self.assertIn("event: token", body)
        self.assertIn("Please check the verified course information.", body)
        self.assertIn('"inquiry_saved": false', body)

    def test_invalid_session_and_long_message_return_json_400(self):
        response = self.client.post(
            "/api/chat",
            json={"session_id": "bad-id", "message": "Hello"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("error", response.json)

        response = self.client.post(
            "/api/chat",
            json={
                "session_id": "f3789720-04e6-40b3-a0e3-7d394823ee82",
                "message": "x" * 501,
            },
        )
        self.assertEqual(response.status_code, 400)

    def test_non_streaming_fallback_returns_json(self):
        response = self.client.post(
            "/api/chat?stream=false",
            json={
                "session_id": "f3789720-04e6-40b3-a0e3-7d394823ee82",
                "message": "What courses are offered?",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("reply", response.json)
        self.assertFalse(response.json["inquiry_saved"])

    def test_explicit_consent_is_required_and_session_scoped(self):
        sessions = ConversationStore(maximum_messages=4)
        session_id = "f3789720-04e6-40b3-a0e3-7d394823ee82"
        sessions.begin_turn(session_id, "I want a callback.")
        self.assertFalse(sessions.has_consent(session_id))
        sessions.save_assistant_message(
            session_id,
            AIMessage(content="Is it okay if our team calls you on this number?"),
        )
        sessions.begin_turn(session_id, "Yes, that is okay.")
        self.assertTrue(sessions.has_consent(session_id))

        other_session = "0fdf9237-9951-46cf-a643-1d376601f800"
        sessions.begin_turn(other_session, "I agree to be called by the PC team.")
        self.assertTrue(sessions.has_consent(session_id))
        self.assertTrue(sessions.has_consent(other_session))

    def test_inquiry_validation_and_duplicate_protection(self):
        database = InquiryDatabase(self.settings.database_path)
        with self.assertRaisesRegex(ValueError, "valid 10-digit"):
            database.save(
                name="Student",
                phone="12345",
                course_interest="CMA Foundation",
                message="Please call me.",
                session_id="f3789720-04e6-40b3-a0e3-7d394823ee82",
                consent=True,
            )
        saved, _inquiry_id = database.save(
            name="Student",
            phone="+91 98765 43210",
            course_interest="CMA Foundation",
            message="Please arrange a demo callback.",
            session_id="f3789720-04e6-40b3-a0e3-7d394823ee82",
            consent=True,
        )
        duplicate, _duplicate_id = database.save(
            name="Student",
            phone="9876543210",
            course_interest="CMA Foundation",
            message="Another request.",
            session_id="0fdf9237-9951-46cf-a643-1d376601f800",
            consent=True,
        )
        self.assertTrue(saved)
        self.assertFalse(duplicate)


if __name__ == "__main__":
    unittest.main()
