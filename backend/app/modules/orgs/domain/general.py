"""Rules of the General settings (I-39, REQ-104): the choices, the time zone check and the logo check by content."""

from dataclasses import dataclass
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ACCENTS = ("indigo", "teal", "coral")
DATE_FORMATS = ("dmy", "mdy", "iso")  # 16 Nov 2026, Nov 16, 2026, 2026-11-16
LANGUAGES = ("en", "de", "es")  # only English is shown now; the others are stored for later (REQ-104)

MAX_LOGO_BYTES = 512 * 1024

PLAN = "solo_flight"
# What the plan lists, information only: nothing is enforced (D-092). The pricing page (I-91) will own this table (API-362).
PLAN_DISPLAY = {
    "id": PLAN,
    "name": "Solo Flight",
    "price": "Free",
    "summary": "Free. Every workspace is on this plan for now.",
    "includes": [
        "Up to 3 members suggested",
        "Unlimited bugs and test cases",
        "AI with your own key, the free provider or the daily built in allowance",
        "Basic reports",
    ],
}
SUGGESTED_MEMBERS = 3


def valid_time_zone(name: str) -> bool:
    """An IANA name such as `Europe/Berlin` or `UTC`. A path like value never reaches the file system: `ZoneInfo` refuses it."""
    if not name or len(name) > 64 or name.startswith(("/", ".")) or ".." in name:
        return False
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError, OSError):
        return False
    return True


@dataclass(frozen=True)
class SniffedImage:
    content_type: str


def sniff_logo(data: bytes) -> SniffedImage | None:
    """PNG, JPEG or WebP by the first bytes. The name and the declared type are ignored; SVG and everything else is refused."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return SniffedImage("image/png")
    if data.startswith(b"\xff\xd8\xff"):
        return SniffedImage("image/jpeg")
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return SniffedImage("image/webp")
    return None
