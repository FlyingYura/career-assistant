from __future__ import annotations

import json
import re
from time import monotonic

from . import config


class LLMError(RuntimeError):
    pass


_client = None
_text_model = None
_retry_after = 0.0


def client():
    global _client
    if _client is None:
        from openai import OpenAI
        _client = OpenAI(base_url=config.LMSTUDIO_URL, api_key=config.LMSTUDIO_KEY, timeout=600, max_retries=0)
    return _client


def list_models() -> list[str]:
    global _retry_after
    if monotonic() < _retry_after:
        raise ConnectionError("LM Studio unavailable")
    try:
        return [m.id for m in client().with_options(timeout=5).models.list().data]
    except Exception:
        _retry_after = monotonic() + 8
        raise


EMBED_HINTS = ("embed", "nomic", "bge-", "e5-", "gte-", "minilm")
NON_TEXT_HINTS = EMBED_HINTS + ("llava", "vision", "whisper")


def is_embedding_model(model_id: str) -> bool:
    return any(h in model_id.lower() for h in EMBED_HINTS)


def pick_text_model(models: list[str]) -> str:
    wanted = config.TEXT_MODEL
    if wanted and wanted in models:
        return wanted
    if wanted:
        close = [m for m in models if wanted.lower() in m.lower()]
        if close:
            return close[0]
    text_models = [m for m in models if not any(h in m.lower() for h in NON_TEXT_HINTS)]
    if not text_models:
        raise LLMError("No text model found in LM Studio. Load e.g. qwen2.5-7b-instruct "
                       "or set TEXT_MODEL in .env.")
    return text_models[0]


def pick_embedding_model(models: list[str]) -> str | None:
    if config.EMBEDDING_MODEL:
        return config.EMBEDDING_MODEL
    found = [m for m in models if is_embedding_model(m)]
    return found[0] if found else None


def text_model() -> str:
    global _text_model
    if _text_model is None:
        _text_model = pick_text_model(list_models())
    return _text_model


def chat(system: str, user: str, temperature: float = 0.0, max_tokens: int = 1200) -> str:
    response = client().chat.completions.create(
        model=text_model(),
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=temperature,
        max_tokens=max_tokens,
    )
    text = response.choices[0].message.content or ""
    return re.sub(r"<think>.*?</think>", "", text, flags=re.S).strip()


def extract_json(text: str, expect: type | None = None):
    decoder = json.JSONDecoder()
    for match in re.finditer(r"[\{\[]", text):
        try:
            value, _ = decoder.raw_decode(text[match.start():])
        except json.JSONDecodeError:
            continue
        if expect is None or isinstance(value, expect):
            return value
    raise ValueError("no valid JSON found in the model output")


def chat_json(system: str, user: str, expect: type | None = None, max_tokens: int = 1500):
    last_error = None
    for attempt in range(2):
        reminder = "" if attempt == 0 else "\nReturn ONLY valid JSON. No explanations, no code fences."
        raw = chat(system + reminder, user, temperature=0.0, max_tokens=max_tokens)
        try:
            return extract_json(raw, expect)
        except ValueError as exc:
            last_error = exc
    raise LLMError(f"The model did not return valid JSON ({last_error}).")
