"""What Cloudflare's edge knows about a request's network, as plain Python a slice can depend on.

The Workers runtime hands each request a `cf` object (a JS object); the entrypoint turns it into an `Edge` and puts it
on the ASGI scope, so slices and tests never touch JavaScript. Only the network's organisation and country are kept;
the IP address the edge derived them from is never read.
"""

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


def from_cf(cf: Any) -> Edge:
    """Read the fields meiou keeps from a request's `cf` object, which may be missing or partial"""
    if cf is None:
        return UNKNOWN

    def text(name: str) -> str | None:
        value = getattr(cf, name, None)
        return str(value) if value else None

    return Edge(organization=text("asOrganization"), country=text("country"))


async def edge(request: Request) -> Edge:
    found = request.scope.get(SCOPE_KEY)
    return found if isinstance(found, Edge) else UNKNOWN


EdgeDep = Annotated[Edge, Depends(edge)]
"""The request's `Edge`, as a route parameter"""
