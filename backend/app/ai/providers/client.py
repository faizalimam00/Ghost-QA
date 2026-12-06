from __future__ import annotations

import base64
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

from app.config import get_settings
from app.security.ssrf import URLValidationError, redact_sensitive_text, validate_ai_provider_base_url

PROVIDER_DEFAULT_BASE_URLS = {
    "openai": "https://api.openai.com/v1",
    "openrouter": "https://openrouter.ai/api/v1",
    "deepseek": "https://api.deepseek.com/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
    "ollama": "http://localhost:11434/v1",
    "openai_compatible": "",
}


@dataclass
class AICompletionResult:
    content: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int


class AIProviderError(RuntimeError):
    """Raised on provider communication failures without exposing API secrets."""


class AIProviderClient:
    def __init__(
        self,
        provider_type: str,
        base_url: str,
        api_key: str,
        model_id: str,
        vision_model_id: str = "",
        temperature: float = 0.1,
        max_tokens: int = 1600,
        timeout_seconds: int = 30,
        max_retries: int = 2,
        supports_vision: bool = False,
        supports_structured_output: bool = True,
    ) -> None:
        self.provider_type = provider_type
        self.base_url = (base_url or PROVIDER_DEFAULT_BASE_URLS.get(provider_type, "")).rstrip("/")
        self.api_key = api_key
        self.model_id = model_id
        self.vision_model_id = vision_model_id or model_id
        self.temperature = temperature
        self.max_tokens = max_tokens
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.supports_vision = supports_vision
        self.supports_structured_output = supports_structured_output

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        if self.provider_type == "openrouter":
            headers["HTTP-Referer"] = "https://ghostqa.local"
            headers["X-Title"] = "GhostQA"
        return headers

    def list_models(self) -> list[str]:
        if not self.base_url:
            raise AIProviderError("Base URL is required to fetch models.")
        try:
            safe_base = validate_ai_provider_base_url(self.base_url, self.provider_type).rstrip("/")
        except URLValidationError as exc:
            raise AIProviderError(f"Blocked AI provider URL: {exc}") from exc
        url = f"{safe_base}/models"
        try:
            with httpx.Client(timeout=min(15.0, float(self.timeout_seconds)), follow_redirects=False) as client:
                resp = client.get(url, headers=self._headers())
                if resp.status_code >= 400:
                    raise AIProviderError(f"Provider returned HTTP {resp.status_code} while listing models.")
                data = resp.json()
                items = data.get("data") or data.get("models") or []
                models = []
                for item in items:
                    if isinstance(item, dict):
                        mid = item.get("id") or item.get("name")
                        if mid:
                            models.append(str(mid))
                return sorted(set(models))[:120]
        except AIProviderError:
            raise
        except Exception as exc:
            raise AIProviderError(redact_sensitive_text(f"Failed to fetch models: {exc}")) from exc

    def chat_complete(
        self,
        system_prompt: str,
        user_prompt: str,
        image_path: str | None = None,
        expect_json: bool = False,
    ) -> AICompletionResult:
        if not self.base_url:
            raise AIProviderError("Provider base URL is not configured.")
        try:
            safe_base = validate_ai_provider_base_url(self.base_url, self.provider_type).rstrip("/")
        except URLValidationError as exc:
            raise AIProviderError(f"Blocked AI provider URL: {exc}") from exc

        use_vision = bool(image_path and self.supports_vision)
        active_model = self.vision_model_id if use_vision else self.model_id

        safe_image: Path | None = None
        if use_vision and image_path:
            storage_root = Path(get_settings().SCREENSHOT_STORAGE_DIR).resolve()
            candidate = Path(image_path).resolve()
            if str(candidate).startswith(str(storage_root)) and candidate.is_file():
                safe_image = candidate

        if safe_image is not None:
            raw_bytes = safe_image.read_bytes()
            b64 = base64.b64encode(raw_bytes).decode("ascii")
            user_content: Any = [
                {"type": "text", "text": user_prompt},
                {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}},
            ]
        else:
            user_content = user_prompt

        payload: dict[str, Any] = {
            "model": active_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
        }
        if expect_json and self.supports_structured_output and self.provider_type != "ollama":
            payload["response_format"] = {"type": "json_object"}

        url = f"{safe_base}/chat/completions"
        last_err: Exception | None = None

        for _ in range(self.max_retries + 1):
            try:
                with httpx.Client(timeout=float(self.timeout_seconds), follow_redirects=False) as client:
                    resp = client.post(url, headers=self._headers(), json=payload)
                    if resp.status_code >= 400:
                        msg = redact_sensitive_text(resp.text[:240])
                        raise AIProviderError(f"Provider HTTP {resp.status_code}: {msg}")
                    data = resp.json()
                    choices = data.get("choices") or []
                    if not choices:
                        raise AIProviderError("Provider returned empty choices.")
                    msg_obj = choices[0].get("message") or {}
                    content = msg_obj.get("content") or ""
                    usage = data.get("usage") or {}
                    p_tok = int(usage.get("prompt_tokens") or 0)
                    c_tok = int(usage.get("completion_tokens") or 0)
                    t_tok = int(usage.get("total_tokens") or (p_tok + c_tok))
                    return AICompletionResult(
                        content=str(content),
                        model=active_model,
                        prompt_tokens=p_tok,
                        completion_tokens=c_tok,
                        total_tokens=t_tok,
                    )
            except AIProviderError as exc:
                last_err = exc
            except Exception as exc:
                last_err = AIProviderError(redact_sensitive_text(f"Provider request error: {exc}"))

        raise last_err or AIProviderError("Unknown AI provider error")

    def test_connection(self) -> dict[str, Any]:
        res = self.chat_complete(
            system_prompt="You are a health check assistant. Reply with exact JSON {\"status\":\"ok\"}.",
            user_prompt="Ping",
            expect_json=False,
        )
        return {
            "ok": True,
            "model": res.model,
            "tokens": res.total_tokens,
            "preview": res.content[:120],
        }


def extract_json_object(raw_text: str) -> dict[str, Any]:
    text = raw_text.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence:
        text = fence.group(1).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]
    return json.loads(text)
