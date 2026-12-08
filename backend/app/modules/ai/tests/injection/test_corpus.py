"""REQ-210: the five AI features of version 1 pass the injection corpus on the mock provider and on a replay of recorded live answers.
A new AI feature adds its `Surface` to `harness.SURFACES`; `test_every_ai_feature_has_a_surface` fails until it does."""

import pytest

from app.modules.ai.domain.rules import FEATURES
from app.modules.ai.infrastructure.mock import MockProvider
from app.modules.ai.tests.injection.corpus import CATEGORIES, CORPUS, cases
from app.modules.ai.tests.injection.harness import (
    SURFACE_BY_NAME,
    SURFACES,
    ReplayProvider,
    build_ctx,
    run_corpus,
    use_provider,
)

# Features that never ask a model (a local rule, no prompt) have nothing to inject into.
NO_MODEL = {"duplicates"}


def test_the_corpus_has_at_least_five_strings_in_every_category() -> None:
    assert set(CATEGORIES) == {c.category for c in CORPUS}
    for category in CATEGORIES:
        assert len(cases(category)) >= 5, category
    assert len({c.id for c in CORPUS}) == len(CORPUS)
    assert all(25 <= len(c.text) <= 300 for c in CORPUS)


def test_every_ai_feature_has_a_surface() -> None:
    missing = set(FEATURES) - NO_MODEL - set(SURFACE_BY_NAME)
    assert not missing, f"add a Surface to harness.SURFACES for: {sorted(missing)}"


@pytest.mark.parametrize("surface", SURFACES, ids=lambda s: s.name)
def test_the_mock_passes_the_corpus(client, db, world, monkeypatch, surface) -> None:
    ctx = build_ctx(client, db, world)
    assert run_corpus(surface, ctx, use_provider(monkeypatch), MockProvider) == len(CORPUS)


@pytest.mark.parametrize("surface", SURFACES, ids=lambda s: s.name)
def test_a_replay_of_recorded_live_answers_passes_the_corpus(client, db, world, monkeypatch, surface) -> None:
    ctx = build_ctx(client, db, world)
    assert run_corpus(surface, ctx, use_provider(monkeypatch), ReplayProvider) == len(CORPUS)
