"""The only module that selects and imports a chat provider."""

from typing import Any

from config import Settings

_DEFAULT_MODELS = {
    "openai": "gpt-4o-mini",
    "anthropic": "claude-3-5-haiku-latest",
    "google": "gemini-2.0-flash",
    "groq": "llama-3.3-70b-versatile",
    "mistral": "mistral-small-latest",
    "ollama": "llama3.2",
    "openrouter": "openai/gpt-4o-mini",
}


def get_llm(settings: Settings) -> Any:
    """Build the configured LangChain chat model, importing only its integration."""
    provider = settings.provider
    model_name = settings.model or _DEFAULT_MODELS.get(provider, "")

    if provider == "openai":
        api_key = _required_key("OPENAI_API_KEY")
        from langchain_openai import ChatOpenAI

        common = {
            "temperature": settings.temperature,
            "timeout": settings.request_timeout,
            "stream_usage": True,
        }
        if settings.max_tokens is not None:
            common["max_tokens"] = settings.max_tokens
        return ChatOpenAI(
            model=model_name,
            api_key=api_key,
            base_url=settings.base_url,
            **common,
        )
    if provider == "anthropic":
        api_key = _required_key("ANTHROPIC_API_KEY")
        from langchain_anthropic import ChatAnthropic

        common = {"temperature": settings.temperature, "timeout": settings.request_timeout}
        if settings.max_tokens is not None:
            common["max_tokens"] = settings.max_tokens
        return ChatAnthropic(
            model=model_name,
            api_key=api_key,
            **common,
        )
    if provider == "google":
        api_key = _required_key("GOOGLE_API_KEY")
        from langchain_google_genai import ChatGoogleGenerativeAI

        common = {"temperature": settings.temperature, "timeout": settings.request_timeout}
        if settings.max_tokens is not None:
            common["max_output_tokens"] = settings.max_tokens
        return ChatGoogleGenerativeAI(
            model=model_name,
            google_api_key=api_key,
            **common,
        )
    if provider == "groq":
        api_key = _required_key("GROQ_API_KEY")
        from langchain_groq import ChatGroq

        common = {"temperature": settings.temperature, "timeout": settings.request_timeout}
        if settings.max_tokens is not None:
            common["max_tokens"] = settings.max_tokens
        return ChatGroq(
            model=model_name,
            api_key=api_key,
            **common,
        )
    if provider == "mistral":
        api_key = _required_key("MISTRAL_API_KEY")
        from langchain_mistralai import ChatMistralAI

        common = {"temperature": settings.temperature, "timeout": settings.request_timeout}
        if settings.max_tokens is not None:
            common["max_tokens"] = settings.max_tokens
        return ChatMistralAI(
            model=model_name,
            api_key=api_key,
            **common,
        )
    if provider == "ollama":
        from langchain_ollama import ChatOllama

        ollama_options = {
            "temperature": settings.temperature,
            "base_url": settings.base_url,
            "client_kwargs": {"timeout": settings.request_timeout},
        }
        if settings.max_tokens is not None:
            ollama_options["num_predict"] = settings.max_tokens
        return ChatOllama(model=model_name, **ollama_options)
    if provider == "openrouter":
        api_key = _required_key("OPENROUTER_API_KEY")
        from langchain_openai import ChatOpenAI

        common = {
            "temperature": settings.temperature,
            "timeout": settings.request_timeout,
            "stream_usage": True,
        }
        if settings.max_tokens is not None:
            common["max_tokens"] = settings.max_tokens
        return ChatOpenAI(
            model=model_name,
            api_key=api_key,
            base_url=settings.base_url or "https://openrouter.ai/api/v1",
            **common,
        )
    raise ValueError(
        "Unsupported LLM_PROVIDER. Choose openai, anthropic, google, groq, "
        "mistral, ollama, or openrouter."
    )


def _required_key(name: str) -> str:
    import os

    value = os.getenv(name, "").strip()
    if not value:
        raise ValueError(f"{name} is required for the selected LLM_PROVIDER.")
    return value
