"""What Cloudflare's edge knows about a request's network, as plain Python a slice can depend on.

The Workers runtime hands each request a `cf` object (a JS object); the entrypoint turns it into an `Edge` and puts it
on the ASGI scope, so slices and tests never touch JavaScript. Only the network's organisation and country are kept;
the IP address the edge derived them from is never read.

Cloudflare passes some organisations' names on garbled: UTF-8 read as Windows-1252, with the bytes Windows-1252 has no
character for turned into spaces. TWNIC's registrations end in a Chinese address, which arrives as a run of accented
Latin letters and symbols. `readable` reads the bytes back; admin/src/edge.ts does the same for the admin Worker.
"""

import re
from dataclasses import dataclass
from typing import Annotated, Any

from fastapi import Depends, Request

SCOPE_KEY = "meiou.edge"
"""Where the entrypoint puts the request's `Edge` on the ASGI scope"""


@dataclass(frozen=True, slots=True)
class Edge:
    organization: str | None = None
    """The autonomous system's organisation, e.g. `Google LLC` or `Chunghwa Telecom Co., Ltd.`"""
    country: str | None = None
    """ISO 3166-1 alpha-2"""


UNKNOWN = Edge()
"""A request with no `cf` object: local development, tests, priming"""


def _windows_1252_specials() -> dict[str, int]:
    found: dict[str, int] = {}
    for byte in range(0x80, 0xA0):
        try:
            found[bytes([byte]).decode("cp1252")] = byte
        except UnicodeDecodeError:  # 0x81, 0x8D, 0x8F, 0x90 and 0x9D have no character
            continue
    return found


WINDOWS_1252 = _windows_1252_specials()
"""The characters Windows-1252 gives the bytes 0x80 to 0x9F, by character; every other byte up to 0xFF is its Latin-1
character"""

UTF8_SEQUENCE = re.compile(rb"[\xc2-\xdf][\x80-\xbf]|[\xe0-\xef][\x80-\xbf]{2}|[\xf0-\xf4][\x80-\xbf]{3}")
"""A whole multi-byte UTF-8 character: the sign that Windows-1252 text was UTF-8 to begin with"""

SEPARATORS = " ,;:-/"
"""Trimmed off the end of what comes before a garbled part"""


def _windows_1252_bytes(text: str) -> bytes | None:
    """The bytes Windows-1252 would have read as `text`, or None if it holds a character Windows-1252 cannot give"""
    data = bytearray()
    for char in text:
        if char in WINDOWS_1252:
            data.append(WINDOWS_1252[char])
        elif ord(char) < 0x100:
            data.append(ord(char))
        else:
            return None
    return bytes(data)


def readable(name: str) -> str:
    """`name` as its owner wrote it, when the edge passes it on as UTF-8 read as Windows-1252

    The bytes are read back as UTF-8. When some were lost (Cloudflare turned them into spaces), the part before the
    garbling is kept, or, when nothing comes before it, the text with what was lost as U+FFFD. A name that is not
    garbled, Latin text such as `Société Générale` included, comes back as it is
    """
    data = _windows_1252_bytes(name)
    if data is None or data.isascii():
        return name
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        pass
    if not UTF8_SEQUENCE.search(data):
        return name
    garbled = next(index for index, char in enumerate(name) if not char.isascii())
    return name[:garbled].rstrip(SEPARATORS) or data.decode("utf-8", errors="replace")


def from_cf(cf: Any) -> Edge:
    """Read the fields meiou keeps from a request's `cf` object, which may be missing or partial"""
    if cf is None:
        return UNKNOWN

    def text(name: str) -> str | None:
        value = getattr(cf, name, None)
        return str(value) if value else None

    organization = text("asOrganization")
    return Edge(organization=readable(organization) if organization else None, country=text("country"))


async def edge(request: Request) -> Edge:
    found = request.scope.get(SCOPE_KEY)
    return found if isinstance(found, Edge) else UNKNOWN


EdgeDep = Annotated[Edge, Depends(edge)]
"""The request's `Edge`, as a route parameter"""
