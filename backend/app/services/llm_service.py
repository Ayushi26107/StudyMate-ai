import asyncio
import json
import logging
import re
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class LLMNotConfiguredError(Exception):
    """Raised when an LLM API key or local provider is not configured."""


class LLMProviderError(Exception):
    """Raised when the upstream LLM provider returns an error or times out."""


PROVIDER_DEFAULTS = {
    "openai": {
        "base_url": "https://api.openai.com/v1",
        "model": "gpt-4o-mini",
    },
    "groq": {
        "base_url": "https://api.groq.com/openai/v1",
        "model": "llama-3.3-70b-versatile",
    },
    "openrouter": {
        "base_url": "https://openrouter.ai/api/v1",
        "model": "openai/gpt-4o-mini",
    },
    "gemini": {
        "base_url": "https://generativelanguage.googleapis.com/v1beta",
        "model": "gemini-3-flash-preview",
    },
    "ollama": {
        "base_url": "http://localhost:11434/v1",
        "model": "llama3.2",
    },
}


def get_llm_status() -> Dict[str, Any]:
    """Return non-secret configuration status for the configured LLM provider."""
    settings = get_settings()
    provider = (settings.LLM_PROVIDER or "openai").strip().lower()
    defaults = PROVIDER_DEFAULTS.get(provider, PROVIDER_DEFAULTS["openai"])
    model = settings.LLM_MODEL or defaults["model"]
    has_key = bool(settings.LLM_API_KEY and settings.LLM_API_KEY.strip())
    configured = has_key or provider == "ollama"

    return {
        "configured": configured,
        "provider": provider,
        "model": model,
        "requires_api_key": provider != "ollama",
        "setup_hint": (
            None
            if configured
            else f"Set LLM_PROVIDER={provider} and a valid LLM_API_KEY in backend/.env (or root .env) to enable live AI generation."
        ),
    }


async def generate_chat_completion(
    messages: List[Dict[str, str]],
    temperature: float = 0.55,
    max_tokens: int = 4096,
) -> str:
    """Call the configured LLM provider and return the assistant text response."""
    settings = get_settings()
    provider = (settings.LLM_PROVIDER or "openai").strip().lower()
    defaults = PROVIDER_DEFAULTS.get(provider, PROVIDER_DEFAULTS["openai"])
    model = settings.LLM_MODEL or defaults["model"]
    base_url = (settings.LLM_BASE_URL or defaults["base_url"]).rstrip("/")
    api_key = (settings.LLM_API_KEY or "").strip()

    if provider != "ollama" and not api_key:
        raise LLMNotConfiguredError(
            f"LLM provider '{provider}' is not configured. Please set LLM_API_KEY in your .env file."
        )

    timeout = httpx.Timeout(settings.LLM_TIMEOUT_SECONDS)

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            if provider == "gemini":
                return await _call_gemini(client, base_url, model, api_key, messages, temperature, max_tokens)
            return await _call_openai_compatible(client, base_url, model, api_key, messages, temperature, max_tokens)
    except LLMNotConfiguredError:
        raise
    except httpx.TimeoutException as exc:
        logger.warning("LLM request timed out for provider=%s", provider)
        raise LLMProviderError("The AI provider timed out. Please try again.") from exc
    except httpx.HTTPError as exc:
        logger.error("HTTP error calling LLM provider=%s: %s", provider, str(exc))
        raise LLMProviderError("Unable to reach the configured AI provider.") from exc


TRANSIENT_STATUS_CODES = {429, 500, 502, 503, 504}
GEMINI_FALLBACK_MODELS = [
    "gemini-3-flash-preview",
    "gemini-3.1-flash-lite-preview",
    "gemini-flash-lite-latest",
]


async def _call_openai_compatible(
    client: httpx.AsyncClient,
    base_url: str,
    model: str,
    api_key: str,
    messages: List[Dict[str, str]],
    temperature: float,
    max_tokens: int,
) -> str:
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    payload = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    resp: Optional[httpx.Response] = None
    for attempt in range(3):
        resp = await client.post(f"{base_url}/chat/completions", headers=headers, json=payload)
        if resp.status_code not in TRANSIENT_STATUS_CODES or attempt == 2:
            break
        await asyncio.sleep(0.8 * (attempt + 1))

    assert resp is not None
    if resp.status_code >= 400:
        detail = _safe_extract_error(resp)
        raise LLMProviderError(f"AI provider returned HTTP {resp.status_code}: {detail}")

    data = resp.json()
    choices = data.get("choices") or []
    if not choices:
        raise LLMProviderError("AI provider returned an empty response.")
    return (choices[0].get("message", {}).get("content") or "").strip()


async def _call_gemini(
    client: httpx.AsyncClient,
    base_url: str,
    model: str,
    api_key: str,
    messages: List[Dict[str, str]],
    temperature: float,
    max_tokens: int,
) -> str:
    system_parts = [m["content"] for m in messages if m["role"] == "system"]
    contents = []
    for m in messages:
        if m["role"] == "system":
            continue
        role = "model" if m["role"] == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": m["content"]}]})

    payload: Dict[str, Any] = {
        "contents": contents,
        "generationConfig": {
            "temperature": temperature,
            "topP": 0.92,
            "maxOutputTokens": max_tokens,
        },
    }
    if system_parts:
        payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(system_parts)}]}

    # Prefer strongest reliable reasoning model first even if env still specifies the lite alias
    if model in ("gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-3.8-flash"):
        candidate_models = list(dict.fromkeys([*GEMINI_FALLBACK_MODELS, model]))
    else:
        candidate_models = list(dict.fromkeys([model, *GEMINI_FALLBACK_MODELS]))
    last_status = 503
    last_detail = "Service temporarily unavailable."

    for candidate in candidate_models:
        url = f"{base_url}/models/{candidate}:generateContent"
        for attempt in range(2):
            try:
                resp = await client.post(url, params={"key": api_key}, json=payload)
            except (httpx.TimeoutException, httpx.HTTPError) as exc:
                logger.warning("Gemini model=%s network/timeout error (%s); falling back.", candidate, type(exc).__name__)
                last_status = 504
                last_detail = f"Model {candidate} timed out or had a network error."
                break

            if resp.status_code < 400:
                data = resp.json()
                candidates = data.get("candidates") or []
                if not candidates:
                    raise LLMProviderError("Gemini API returned no candidates.")
                parts = candidates[0].get("content", {}).get("parts") or []
                return "".join(p.get("text", "") for p in parts).strip()

            last_status = resp.status_code
            last_detail = _safe_extract_error(resp)

            # Retry once on transient overload/rate-limit, then fall back to next model
            if resp.status_code in TRANSIENT_STATUS_CODES:
                logger.warning("Gemini model=%s returned HTTP %s; retrying/falling back.", candidate, resp.status_code)
                if attempt == 0:
                    await asyncio.sleep(0.5)
                    continue
                break
            if resp.status_code == 404:
                logger.warning("Gemini model=%s not found (404); trying fallback model.", candidate)
                break
            raise LLMProviderError(f"Gemini API returned HTTP {last_status}: {last_detail}")

    raise LLMProviderError(f"Gemini API returned HTTP {last_status}: {last_detail}")


def _safe_extract_error(resp: httpx.Response) -> str:
    try:
        err = resp.json()
        if isinstance(err, dict):
            if "error" in err and isinstance(err["error"], dict):
                return str(err["error"].get("message", "Unknown error"))
            if "detail" in err:
                return str(err["detail"])
        return resp.text[:200]
    except Exception:
        return resp.text[:200]


def extract_json_from_llm(text: str) -> Any:
    """Parse JSON from an LLM response, stripping optional markdown code fences."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    return json.loads(cleaned)
