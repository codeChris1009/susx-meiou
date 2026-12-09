"""Requests the Worker makes to other services, as an interface slices depend on.

The Workers runtime's `fetch` lives in `meiou.kernel.cloudflare`; the entrypoint puts it on each request's scope, and
a slice asks for `Outbound` through `Depends`. Tests hand slices a fake that answers from a dict, so what a slice does
with a reply runs under plain CPython.
"""

from abc import ABC, abstractmethod
from collections.abc import Mapping
from typing import Annotated

from fastapi import Depends, Request

SCOPE_KEY = "meiou.outbound"
"""Where the entrypoint puts the request's `Outbound` on the ASGI scope"""


class Outbound(ABC):
    """HTTP to services outside the Worker"""

    @abstractmethod
    async def post_json(self, url: str, body: Mapping[str, str]) -> object:
        """POST `body` as JSON and return the parsed JSON reply; raises `OSError` when the service cannot be reached"""

    @abstractmethod
    async def deliver_json(self, url: str, body: Mapping[str, object]) -> int:
        """POST `body` as JSON and return the reply's status, leaving its body unread, as a webhook needs; raises
        `OSError` when the service cannot be reached"""


async def outbound(request: Request) -> Outbound:
    found = request.scope.get(SCOPE_KEY)
    if not isinstance(found, Outbound):
        raise RuntimeError("no outbound on this request: the entrypoint sets it, tests override this dependency")
    return found


OutboundDep = Annotated[Outbound, Depends(outbound)]
"""The request's `Outbound`, as a route parameter"""
