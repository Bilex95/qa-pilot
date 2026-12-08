"""REQ-085 (I-35): the rules that check the why, the inputs used and the confidence of a suggestion. Pure, no database."""

import pytest

from app.modules.ai.domain import explain

SENT = ["bug_notes", "log", "project_components"]


def test_a_why_is_one_line_of_at_most_240_characters() -> None:
    assert explain.clean_why("  Found it\n in the   notes ", "default") == "Found it in the notes"
    cut = explain.clean_why("word " * 100, "default")
    assert len(cut) == explain.WHY_MAX and cut.endswith("…")


@pytest.mark.parametrize("given", [None, "", "   \n "])
def test_a_missing_why_becomes_the_default_sentence(given) -> None:
    assert explain.clean_why(given, "Built from your notes.") == "Built from your notes."


def test_a_why_that_repeats_the_data_word_for_word_is_dropped() -> None:
    secret = "The customer jane.doe@example.test paid 4,200 and the card ends 1111"
    assert explain.echoes(f"Because {secret}!", [secret]) is True
    assert explain.clean_why(f"Because {secret}!", "Built from your notes.", [secret]) == "Built from your notes."
    # a short shared phrase and a different case or spacing are judged by the same window
    assert explain.echoes("Looked at the title", ["The title is Total wrong"]) is False
    assert explain.echoes(secret.upper().replace(" ", "  "), [secret]) is True


def test_only_the_inputs_the_server_sent_are_kept_in_the_order_sent() -> None:
    assert explain.clean_inputs(["PROJECT_COMPONENTS", "bug_notes", "bug_notes"], SENT) == ["bug_notes", "project_components"]


@pytest.mark.parametrize("given", [None, [], ["nothing real"], ["The checkout total is wrong after the address change"], ["../etc/passwd"]])
def test_without_usable_inputs_the_server_derives_them_from_what_it_sent(given) -> None:
    assert explain.clean_inputs(given, SENT) == SENT


def test_a_sentence_is_never_a_reference() -> None:
    assert explain.is_reference("WEB-12") and explain.is_reference("actual_result") and explain.is_reference("steps.2")
    assert not explain.is_reference("two words") and not explain.is_reference("") and not explain.is_reference("x" * 61)
    assert explain.clean_inputs(None, ["fine", "not fine", "x" * 61]) == ["fine"]


def test_a_missing_or_unknown_confidence_is_low_and_a_fallback_is_always_low() -> None:
    kw = {"why": "Why.", "inputs_used": None, "allowed": SENT, "default_why": "Default."}
    assert explain.explain(confidence=None, **kw).confidence == "low"
    assert explain.explain(confidence="certain", **kw).confidence == "low"
    assert explain.explain(confidence="high", **kw).confidence == "high"
    served = explain.explain(confidence="high", fallback=True, **kw)
    assert (served.confidence, served.why) == ("low", "Default.")


@pytest.mark.parametrize(("score", "level"), [(None, "low"), (0.3, "low"), (0.49, "low"), (0.5, "medium"), (0.69, "medium"), (0.7, "high"), (1.0, "high")])
def test_the_duplicate_detector_confidence_follows_its_best_score(score, level) -> None:
    assert explain.duplicate_confidence(score) == level
