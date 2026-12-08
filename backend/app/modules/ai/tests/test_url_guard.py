"""The base URL guard (REQ-089, I-33): private, loopback, link local and metadata addresses, names, DNS answers, http, redirects and
rebinding. No test needs a real DNS answer: `url_guard.resolve` is patched."""

import httpx
import pytest

from app.modules.ai.domain.provider import ProviderError
from app.modules.ai.infrastructure import http_json, url_guard
from app.modules.ai.tests.test_ai_rest_providers import Fake

PUBLIC = "93.184.216.34"


class Dns(dict[str, list[str]]):
    """Name -> addresses; every lookup is recorded in `lookups`."""

    def __init__(self) -> None:
        super().__init__()
        self.lookups: list[str] = []


@pytest.fixture()
def dns(monkeypatch):  # type: ignore[no-untyped-def]
    table = Dns()

    def resolve(host: str, port: int) -> list[str]:
        table.lookups.append(host)
        if host not in table:
            raise url_guard.UrlRejected("The base URL host could not be resolved.")
        return table[host]

    monkeypatch.setattr(url_guard, "resolve", resolve)
    table["llm.example.test"] = [PUBLIC]
    return table


def rejected(url: str, allow_local: bool = False) -> str:
    with pytest.raises(url_guard.UrlRejected) as info:
        url_guard.check(url, allow_local=allow_local)
    return str(info.value)


def test_a_public_https_host_is_allowed(dns) -> None:
    assert url_guard.check("https://llm.example.test/v1", allow_local=False) == [PUBLIC]
    assert url_guard.check("https://llm.example.test:8443/v1", allow_local=False) == [PUBLIC]
    assert url_guard.check("https://[2606:4700:4700::1111]/v1", allow_local=False) == ["2606:4700:4700::1111"]


@pytest.mark.parametrize("address", [
    "10.0.0.1", "10.255.255.255", "172.16.0.1", "172.31.255.254", "192.168.1.1", "169.254.169.254", "169.254.0.1", "100.64.0.1",
    "0.0.0.0", "127.0.0.1",  # noqa: S104 (the address a guard must refuse, not one that is bound) "127.1.2.3", "224.0.0.1", "240.0.0.1", "255.255.255.255", "192.0.2.1",
])
def test_private_loopback_link_local_and_metadata_ipv4_are_refused_in_production(dns, address) -> None:
    assert "not allowed" in rejected(f"https://{address}/v1")


@pytest.mark.parametrize("address", ["10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0"])  # noqa: S104
def test_private_and_metadata_ipv4_are_refused_in_development_too(dns, address) -> None:
    assert "not allowed" in rejected(f"https://{address}/v1", allow_local=True)
    rejected(f"http://{address}/v1", allow_local=True)  # refused too (http is only for a loopback host)


@pytest.mark.parametrize("address", ["[::1]", "[::]", "[fd00::1]", "[fe80::1]", "[fc00::1]", "[::ffff:10.0.0.1]", "[::ffff:169.254.169.254]",
                                     "[::ffff:127.0.0.1]", "[ff02::1]", "[2001:db8::1]"])
def test_private_ipv6_and_mapped_ipv4_are_refused(dns, address) -> None:
    assert "not allowed" in rejected(f"https://{address}/v1")


@pytest.mark.parametrize("url", ["https://metadata.google.internal/v1", "https://metadata/v1", "https://db.internal/v1",
                                 "https://printer.local/v1", "https://x.svc/v1", "https://api.cluster.local/v1", "https://instance-data/v1",
                                 "https://router.home.arpa/v1"])
def test_metadata_and_internal_names_are_refused_before_any_lookup(dns, url) -> None:
    assert "not allowed" in rejected(url, allow_local=True)
    assert dns.lookups == []  # type: ignore[attr-defined]


def test_a_name_that_resolves_to_a_private_address_is_refused(dns) -> None:
    dns["evil.example.test"] = ["10.1.2.3"]
    dns["meta.example.test"] = ["169.254.169.254"]
    dns["mixed.example.test"] = [PUBLIC, "192.168.0.9"]  # one private answer is enough to refuse
    dns["v6.example.test"] = ["fd12::1"]
    for name in ("evil", "meta", "mixed", "v6"):
        assert "not allowed" in rejected(f"https://{name}.example.test/v1", allow_local=True)


def test_localhost_is_loopback_allowed_only_outside_production(dns) -> None:
    dns["localhost"] = ["127.0.0.1"]
    assert "not allowed" in rejected("https://localhost/v1")
    assert url_guard.check("https://localhost/v1", allow_local=True) == ["127.0.0.1"]
    assert url_guard.check("http://localhost:11434/v1", allow_local=True) == ["127.0.0.1"]
    assert url_guard.check("http://127.0.0.1:8080/v1", allow_local=True) == ["127.0.0.1"]
    assert "https" in rejected("http://localhost/v1")  # production: https only


def test_http_is_for_a_loopback_host_in_development_only(dns) -> None:
    assert "https" in rejected("http://llm.example.test/v1", allow_local=True)
    assert "https" in rejected("http://93.184.216.34/v1", allow_local=True)
    dns["half.example.test"] = ["127.0.0.1", PUBLIC]
    assert "https" in rejected("http://half.example.test/v1", allow_local=True)


@pytest.mark.parametrize("url", ["", "   ", "llm.example.test/v1", "ftp://llm.example.test/v1", "file:///etc/passwd", "gopher://x/",
                                 "https://", "https:///v1", "https://user:pass@llm.example.test/v1", "https://user@llm.example.test/v1",
                                 "https://llm.example.test/v1?key=1", "https://llm.example.test/v1#x", "https://llm.example.test:99999/v1",
                                 "javascript:alert(1)", "https://[::1/v1"])
def test_shapes_that_are_not_a_plain_https_url_are_refused(dns, url) -> None:
    rejected(url, allow_local=True)


def test_an_unresolvable_host_is_refused(dns) -> None:
    assert "resolved" in rejected("https://nothing.example.test/v1")


def test_messages_never_repeat_the_url_or_the_address(dns) -> None:
    dns["secret-host.example.test"] = ["10.9.8.7"]
    for url in ("https://secret-host.example.test/v1", "https://10.9.8.7/v1", "https://user:pw@secret-host.example.test/",
                "http://secret-host.example.test/v1"):
        message = rejected(url)
        assert "secret-host" not in message and "10.9.8.7" not in message and "pw" not in message


def test_pin_resolves_once_and_names_the_address_and_the_host(dns) -> None:
    pinned = url_guard.pin("https://llm.example.test:8443/v1/chat/completions", allow_local=False)
    assert pinned.url == f"https://{PUBLIC}:8443/v1/chat/completions"
    assert pinned.host_header == "llm.example.test:8443" and pinned.sni_host == "llm.example.test"
    assert dns.lookups == ["llm.example.test"]  # type: ignore[attr-defined]
    assert url_guard.pin("https://llm.example.test/v1", allow_local=False).host_header == "llm.example.test"
    dns["v6.example.test"] = ["2606:4700::1111"]
    assert url_guard.pin("https://v6.example.test/v1", allow_local=False).url == "https://[2606:4700::1111]:443/v1"


# The call: rebinding, redirects ---------------------------------------------------------------------------------------------------------

def test_a_call_goes_to_the_address_that_was_checked_not_to_a_later_dns_answer(dns, monkeypatch) -> None:
    fake = Fake()
    try:
        dns["api.example.test"] = ["127.0.0.1"]
        fake.script = [(200, b'{"ok": true}', 0)]
        url = f"http://api.example.test:{fake.server.server_address[1]}/v1"
        data = http_json.post_json(url + "/x", {"authorization": "Bearer k"}, {}, 5, True)
        assert data == {"ok": True} and dns.lookups == ["api.example.test"]  # type: ignore[attr-defined]
        assert fake.requests[0]["headers"]["host"] == f"api.example.test:{fake.server.server_address[1]}"
        # the name now "moves" to a private address: the next call is refused before any connection is made
        dns["api.example.test"] = ["10.0.0.5"]
        monkeypatch.setattr(httpx.Client, "post", lambda *a, **k: pytest.fail("a request left for a private address"))
        with pytest.raises(ProviderError) as info:
            http_json.post_json(url + "/x", {}, {}, 5, True)
        assert info.value.reason == "blocked_url" and "10.0.0.5" not in str(info.value)
    finally:
        fake.close()


def test_a_redirect_is_never_followed(dns) -> None:
    target, hop = Fake(), Fake()
    try:
        target.script = [(200, b"{}", 0)]
        hop.script = [(302, b"{}", 0)]
        hop.headers = {"Location": f"{target.url}/internal"}
        with pytest.raises(ProviderError) as info:
            http_json.post_json(f"{hop.url}/v1/x", {}, {}, 5, True)
        assert info.value.reason == "http_302" and len(hop.requests) == 1 and target.requests == []
    finally:
        target.close()
        hop.close()


def test_the_server_own_providers_are_not_pinned(dns) -> None:
    """guard_local None is the server's Gemini and Groq: unchanged behaviour, only redirects now count as failures."""
    fake = Fake()
    try:
        fake.script = [(200, b'{"a": 1}', 0)]
        assert http_json.post_json(f"{fake.url}/x", {}, {}, 5) == {"a": 1}
    finally:
        fake.close()
