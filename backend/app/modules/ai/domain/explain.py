"""Explainable suggestions (REQ-085, D-097, D-139). Pure: no database, no network.

Every suggestion carries `why` (at most 240 characters), `inputs_used` (names of fields or keys of records, never raw private text) and
`confidence` (low, medium, high). The model may give them; the server checks what it gave and fills the rest:
* `inputs_used`: only entries that are in the set the server itself sent are kept (case does not matter); when none is left the server
  derives the list from what it sent, so a made up entry or a pasted record body never reaches the screen.
* `confidence`: the model's value, or `low` when it gave none.
* `why`: one line of at most 240 characters. A text that repeats a stretch of the data the server sent (30 characters or more, word for
  word) is dropped for the default sentence, so a model that quotes a private record cannot leak it through this field.
"""

import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from typing import Literal

Confidence = Literal["low", "medium", "high"]
CONFIDENCES: tuple[Confidence, ...] = ("low", "medium", "high")
WHY_MAX = 240
INPUTS_MAX = 20
REFERENCE_MAX = 60
ECHO_WINDOW = 30  # characters of the data that may not come back word for word
_SPACE = re.compile(r"\s+")
_REFERENCE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:#/\-]*$")


@dataclass(frozen=True)
class Explanation:
    why: str
    inputs_used: list[str]
    confidence: Confidence


def _one_line(text: str | None) -> str:
    return _SPACE.sub(" ", text or "").strip()


def is_reference(value: str) -> bool:
    """A field name or a record key: no spaces, at most 60 characters, so a sentence of private text can never pass."""
    return 0 < len(value) <= REFERENCE_MAX and bool(_REFERENCE.match(value))


def echoes(text: str, sources: Iterable[str]) -> bool:
    """True when `text` repeats ECHO_WINDOW characters or more of any source, word for word (case and spacing do not matter)."""
    flat = _one_line(text).lower()
    if len(flat) < ECHO_WINDOW:
        return False
    windows = {flat[i:i + ECHO_WINDOW] for i in range(len(flat) - ECHO_WINDOW + 1)}
    for source in sources:
        hay = _one_line(source).lower()
        if len(hay) >= ECHO_WINDOW and any(hay.find(w) != -1 for w in windows):
            return True
    return False


def clean_why(why: str | None, default: str, sources: Sequence[str] = ()) -> str:
    """The model's `why` cut to 240 characters, or `default` when it is empty or quotes the data."""
    text = _one_line(why)
    if not text or echoes(text, sources):
        return default[:WHY_MAX]
    if len(text) > WHY_MAX:
        text = text[:WHY_MAX - 1].rstrip() + "…"
    return text


def clean_inputs(given: Sequence[str] | None, allowed: Sequence[str]) -> list[str]:
    """The entries of `given` that the server really sent, in the order sent, once each; all of `allowed` when none qualifies."""
    sent = [a for a in allowed if is_reference(a)]
    wanted = {_one_line(g).lower() for g in (given or []) if isinstance(g, str)}
    kept = [a for a in sent if a.lower() in wanted]
    return (kept or sent)[:INPUTS_MAX]


def explain(*, why: str | None, inputs_used: Sequence[str] | None, confidence: str | None, allowed: Sequence[str], default_why: str,
            sources: Sequence[str] = (), fallback: bool = False) -> Explanation:
    """The three fields of one suggestion. A served fallback is always `low` with the default sentence."""
    if fallback:
        return Explanation(default_why[:WHY_MAX], clean_inputs(None, allowed), "low")
    level: Confidence = confidence if confidence in CONFIDENCES else "low"  # type: ignore[assignment]
    return Explanation(clean_why(why, default_why, sources), clean_inputs(inputs_used, allowed), level)


def duplicate_confidence(top_score: float | None) -> Confidence:
    """The duplicate detector has no model: how sure it is follows from the best word overlap score."""
    if top_score is None:
        return "low"
    if top_score >= 0.7:
        return "high"
    return "medium" if top_score >= 0.5 else "low"


EXPLAIN_TASK = (
    " Also answer with why (one short sentence, at most 240 characters, that says how you reached this and does not quote the data), "
    "inputs_used (the names of the data tags you used, only from the tags you were given) and confidence (low, medium or high)."
)
