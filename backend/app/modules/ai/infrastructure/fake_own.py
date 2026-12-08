"""A stand in for a workspace's own provider in local and CI test runs (QAP_TEST_MODE, D-086, I-33). No network: the answer is the mock's,
and the key picks a failure so tests and Newman can cover the connection test without any third party call (REQ-215):
a key containing `fail401` answers http_401, `fail404` http_404, `fail429` http_429, `failslow` a timeout, `failjson` an unusable body.
It reports the provider the workspace chose as its `name`, so usage rows and the audit trail look like the real thing."""

from collections.abc import Sequence

from pydantic import BaseModel

from app.modules.ai.domain.prompt import Block
from app.modules.ai.domain.provider import ProviderError, ProviderResult, ProviderTimeout, ProviderUnavailable
from app.modules.ai.infrastructure.mock import MockProvider


class FakeOwnProvider:
    def __init__(self, name: str, model: str, api_key: str) -> None:
        self.name = name
        self.model = model
        self._api_key = api_key

    def complete_json(self, *, feature: str, system: str, blocks: Sequence[Block], output_model: type[BaseModel], max_tokens: int,
                      correction: str | None = None) -> ProviderResult:
        key = self._api_key
        if "fail401" in key:
            raise ProviderError("The AI provider failed (HTTP 401).", reason="http_401")
        if "fail404" in key:
            raise ProviderError("The AI provider failed (HTTP 404).", reason="http_404")
        if "fail429" in key:
            raise ProviderUnavailable("The AI provider rate limit was reached (HTTP 429). Try again later.", reason="http_429")
        if "failslow" in key:
            raise ProviderTimeout("The AI provider timed out.")
        if "failjson" in key:
            return ProviderResult(raw_text="not json", input_tokens=1, output_tokens=1, model=self.model)
        result = MockProvider().complete_json(feature=feature, system=system, blocks=blocks, output_model=output_model,
                                              max_tokens=max_tokens, correction=correction)
        return ProviderResult(raw_text=result.raw_text, input_tokens=result.input_tokens, output_tokens=result.output_tokens,
                              model=self.model)
