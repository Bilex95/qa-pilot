"""Tone and output language (REQ-095): two fixed lists, so the sentence that reaches the model is chosen from the code and never built
from user text. Pure."""

from app.modules.ai.domain.rules import DEFAULT_LANGUAGE, DEFAULT_TONE, LANGUAGES, TONES

_TONE_SENTENCE = {
    "concise": "Keep the wording short and direct.",
    "neutral": "",
    "friendly": "Use a warm, friendly tone, but stay precise.",
}


def style_text(tone: str, language: str) -> str:
    """The style sentence for the system prompt; empty for the defaults (neutral, English), so a workspace that changed nothing sends the
    same prompt as before. Unknown values (which the API never stores) count as the defaults."""
    tone = tone if tone in TONES else DEFAULT_TONE
    language = language if language in LANGUAGES else DEFAULT_LANGUAGE
    parts = [_TONE_SENTENCE[tone]]
    if language != DEFAULT_LANGUAGE:
        parts.append(f"Write every free text field of the answer in {language}. Keep ids, keys, enum values and JSON field names "
                     "exactly as the schema requires.")
    return " ".join(p for p in parts if p)
