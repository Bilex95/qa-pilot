"""Base URL guard for a workspace's own AI provider (REQ-089, I-33): server side request forgery.

A workspace admin may name any OpenAI compatible base URL, so the server must never be led to an internal address. Rules:
* the scheme is `https`; `http` is accepted only for a loopback host outside production (a local model server in development);
* no user name or password in the URL, a host is required;
* every address the host resolves to must be public (`ipaddress.is_global`): private, loopback (outside development), link local,
  the cloud metadata address 169.254.169.254, shared address space, multicast and reserved ranges are refused, IPv4 mapped IPv6 too;
* a few metadata and internal names are refused before any lookup;
* the check runs at save, at test and at every call. At call time the host is resolved ONCE and the request goes to that address
  (`pin`), so a DNS answer that changes between the check and the connection (rebinding) cannot lead to another address; redirects are
  never followed (`http_json.post_json`).
The messages say what is wrong with the setting, never the URL or an address."""

import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urlsplit

BLOCKED_NAMES = frozenset({"metadata", "metadata.google.internal", "instance-data", "kubernetes.default.svc"})
BLOCKED_SUFFIXES = (".internal", ".local", ".localdomain", ".lan", ".home.arpa", ".svc", ".cluster.local")


class UrlRejected(ValueError):
    """The base URL is not allowed. The message is safe to show to the admin: it holds no URL, host or address."""


def resolve(host: str, port: int) -> list[str]:
    """The addresses of `host`. One patch point for tests (no test needs a real DNS answer)."""
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (socket.gaierror, UnicodeError, OSError):
        raise UrlRejected("The base URL host could not be resolved.") from None
    seen: list[str] = []
    for info in infos:
        address = str(info[4][0]).split("%")[0]
        if address not in seen:
            seen.append(address)
    return seen


def _address(text: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address:
    ip = ipaddress.ip_address(text)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        return ip.ipv4_mapped
    return ip


def address_allowed(text: str, *, allow_loopback: bool) -> bool:
    try:
        ip = _address(text)
    except ValueError:
        return False
    if ip.is_loopback:
        return allow_loopback
    return bool(ip.is_global) and not ip.is_multicast


@dataclass(frozen=True)
class Pinned:
    """Where to connect: the URL with the checked address in place of the host, and what the request still has to say about the host."""

    url: str
    host_header: str
    sni_host: str


def _split(url: str) -> tuple[str, str, int, str]:
    """(scheme, host, port, path) of a URL that passed the static rules."""
    try:
        parts = urlsplit(url.strip())
        host = (parts.hostname or "").lower().rstrip(".")
        scheme = parts.scheme.lower()
        port = parts.port
    except ValueError:
        raise UrlRejected("The base URL is not a valid URL.") from None
    if scheme not in ("https", "http") or not host:
        raise UrlRejected("The base URL must start with https:// and name a host.")
    if parts.username is not None or parts.password is not None:
        raise UrlRejected("The base URL must not contain a user name or password.")
    if parts.query or parts.fragment:
        raise UrlRejected("The base URL must not contain a query or a fragment.")
    if host in BLOCKED_NAMES or host.endswith(BLOCKED_SUFFIXES):
        raise UrlRejected("The base URL points to an address that is not allowed.")
    return scheme, host, port or (443 if scheme == "https" else 80), parts.path


def _addresses(host: str, port: int) -> list[str]:
    try:
        ipaddress.ip_address(host)
        return [host]  # a literal address needs no lookup
    except ValueError:
        return resolve(host, port)


def check(url: str, *, allow_local: bool) -> list[str]:
    """Raise UrlRejected unless the URL may be used; return the addresses it resolves to (all of them public). `allow_local` is True
    outside production: then a loopback host may use http, and only then."""
    scheme, host, port, _ = _split(url)
    addresses = _addresses(host, port)
    if not addresses:
        raise UrlRejected("The base URL host could not be resolved.")
    loopback = [a for a in addresses if address_allowed(a, allow_loopback=True) and not address_allowed(a, allow_loopback=False)]
    if scheme == "http" and not (allow_local and loopback and len(loopback) == len(addresses)):
        raise UrlRejected("The base URL must start with https:// (http is accepted only for localhost in development).")
    for address in addresses:
        if not address_allowed(address, allow_loopback=allow_local):
            raise UrlRejected("The base URL points to an address that is not allowed.")
    return addresses


def pin(url: str, *, allow_local: bool) -> Pinned:
    """Check the URL and return the address to connect to. The host is resolved once, here; the caller connects to what this returns."""
    scheme, host, port, path = _split(url)
    address = check(url, allow_local=allow_local)[0]
    shown = f"[{address}]" if ":" in address else address
    default_port = 443 if scheme == "https" else 80
    host_header = host if port == default_port else f"{host}:{port}"
    return Pinned(url=f"{scheme}://{shown}:{port}{path}", host_header=host_header, sni_host=host)
