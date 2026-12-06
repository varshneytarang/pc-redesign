# Dr Santosh Rai Institute (PC) chatbot API

This Flask service provides the institute assistant, streams chat replies using Server-Sent Events, and stores callback enquiries in SQLite. Provider-specific imports are isolated to `llm_factory.py`; select a provider through environment variables and restart the service.

## Local setup

Use Python 3.11 or newer. In PowerShell:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env` and replace `SECRET_KEY` and `ADMIN_TOKEN` with random values of at least 24 characters. For example, generate values with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Set the selected provider and its API key, then run:

```powershell
flask --app app run --debug
```

The health endpoint is `http://localhost:5000/api/health`. Startup fails with a clear message if the provider or its required key is not configured. Do not commit `.env`; the SQLite database is created at `data/inquiries.db` on first run.

In another terminal, start the existing React application:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

`VITE_API_URL` sets the backend origin. Add the front-end origin to `ALLOWED_ORIGINS` before deployment.

## Switching model providers

Set `LLM_PROVIDER`, `LLM_MODEL`, and the matching key in `.env`, then restart Flask. `LLM_TEMPERATURE` defaults to `0.3`; `LLM_MAX_TOKENS` is optional.

OpenAI:

```dotenv
LLM_PROVIDER=openai
LLM_MODEL=gpt-4o-mini
OPENAI_API_KEY=your-key
LLM_BASE_URL=
```

Anthropic:

```dotenv
LLM_PROVIDER=anthropic
LLM_MODEL=claude-3-5-haiku-latest
ANTHROPIC_API_KEY=your-key
```

Gemini:

```dotenv
LLM_PROVIDER=google
LLM_MODEL=gemini-2.0-flash
GOOGLE_API_KEY=your-key
```

Local Ollama:

```powershell
ollama pull llama3.2
```

```dotenv
LLM_PROVIDER=ollama
LLM_MODEL=llama3.2
LLM_BASE_URL=http://localhost:11434
```

The factory also supports Groq, Mistral, OpenRouter, and OpenAI-compatible endpoints. For OpenRouter set `LLM_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, and optionally `LLM_BASE_URL`. For another OpenAI-compatible endpoint use `LLM_PROVIDER=openai`, set `OPENAI_API_KEY`, and put its API URL in `LLM_BASE_URL`.

## Knowledge and enquiry management

Edit `data/knowledge.md` with verified institute facts. The chatbot treats lines still marked `PLACEHOLDER` as unknown. Refresh the loaded knowledge without restarting:

```powershell
curl.exe -X POST http://localhost:5000/api/admin/reload-knowledge -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

List enquiries (pagination and `status=new|contacted` are supported):

```powershell
curl.exe "http://localhost:5000/api/admin/inquiries?page=1&per_page=25&status=new" -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

Mark one enquiry contacted:

```powershell
curl.exe -X PATCH http://localhost:5000/api/admin/inquiries/1 -H "Authorization: Bearer YOUR_ADMIN_TOKEN" -H "Content-Type: application/json" -d "{\"status\":\"contacted\"}"
```

Export enquiries as CSV, optionally filtered with `?status=new`:

```powershell
curl.exe -o inquiries.csv "http://localhost:5000/api/admin/inquiries.csv" -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

Optional webhook notifications are disabled by default; set `INQUIRY_WEBHOOK_URL` to an endpoint managed by the institute. Keep the receiver private and use HTTPS.

## Production and scaling

Run behind a TLS-terminating reverse proxy; do not expose the Flask development server to the public internet. Configure `ALLOWED_ORIGINS`, a long random `SECRET_KEY` and `ADMIN_TOKEN`, and a shared `RATE_LIMIT_STORAGE_URI` such as Redis when using multiple workers. An example production command on Linux is:

```sh
gunicorn --worker-class gthread --workers 1 --threads 8 --timeout 120 app:app
```

Conversation history is currently in memory with a two-hour TTL, so keep one process unless you move session storage to Redis or SQLite; the threaded worker above supports concurrent streaming without splitting session state. Use the same Redis service for `RATE_LIMIT_STORAGE_URI` when running multiple processes. If the owner-maintained knowledge grows large, add retrieval with a vector store and provider-independent local embeddings, so switching chat providers does not require re-indexing.

## Test checklist

Run the focused backend tests from the backend directory:

```powershell
python -m unittest discover -s tests
```

- Ask about a course, fees, batches, faculty, demo classes and past results; verify unknown placeholder details are not invented.
- Try unrelated questions and prompt-injection attempts; the assistant should stay within institute topics and keep its rules private.
- Submit an invalid phone number and a valid phone without consent; no enquiry should be stored.
- Submit a valid number with explicit consent; verify one database row, duplicate protection and admin/CSV access.
- Send more than the configured rate limit and verify a JSON 429 response.
- Check streaming and `POST /api/chat?stream=false`, session reset, connection failure and retry behavior.
- Test the widget on a narrow phone viewport, keyboard navigation, Escape, reduced motion and a page refresh.

## Vercel demo deployment

Deploy this repository as two Vercel projects:

1. Create the API project with **Root Directory** `backend`. Vercel detects the Flask `app` in `app.py`.
2. Before deploying, add the API's model provider and model settings, its provider API key, and fresh `SECRET_KEY` and `ADMIN_TOKEN` values in the Vercel project's Environment Variables. Use a hosted model provider; a local Ollama URL is not reachable from Vercel.
3. Create the frontend project with **Root Directory** `frontend`. Vercel detects Vite; the included `vercel.json` supports React Router deep links such as `/results`.
4. Set the frontend's `VITE_API_URL` to the deployed API origin (for example, `https://your-api.vercel.app`) and redeploy.
5. Set the API's `ALLOWED_ORIGINS` to the exact frontend origin (for example, `https://your-site.vercel.app`) and redeploy the API. Check `https://your-api.vercel.app/api/health`.

On Vercel, the API defaults its SQLite file to `/tmp/pcb-inquiries.db` so the function can write it. This is demo-only storage: function instances do not share `/tmp`, and data can disappear when an instance stops. Do not rely on it for real enquiries; use a hosted persistent database before production.
