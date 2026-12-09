"""The site's contact form: a message reaches D1 once Turnstile says a person sent it"""

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import ValidationError

from meiou.features.contact import service, turnstile
from meiou.features.contact.schemas import Message
from meiou.kernel.bindings import DatabaseDep
from meiou.kernel.notify import AnnounceDep
from meiou.kernel.outbound import OutboundDep

router = APIRouter(prefix="/contact", tags=["contact"])
"""Mounted under /api by the app"""

MAX_BYTES = 32_768
"""A 5,000-character message in any script, the other fields and the token fit; anything larger is not a message"""


@dataclass(frozen=True, slots=True)
class Settings:
    """What the route needs from the Worker's environment; a missing value turns the form off, never open"""

    secret: str | None
    """`TURNSTILE_SECRET`: a Worker secret in production; Turnstile's test secret key on staging and in .dev.vars"""
    origin: str | None
    """`SITE_ORIGIN`: the site the form is on. Its pages may read the reply, and Turnstile must have issued the token
    on its hostname"""


async def settings(request: Request) -> Settings:
    env = request.scope.get("env")

    def text(name: str) -> str | None:
        value = getattr(env, name, None)
        return str(value) if value else None

    return Settings(secret=text("TURNSTILE_SECRET"), origin=text("SITE_ORIGIN"))


SettingsDep = Annotated[Settings, Depends(settings)]
"""The route's `Settings`, as a route parameter"""


@router.post(
    "",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Send Alan a message",
    responses={
        403: {"description": "Turnstile did not accept the token"},
        503: {"description": "The form is not configured here, or Turnstile could not be reached"},
    },
    openapi_extra={
        "requestBody": {"required": True, "content": {"text/plain": {"schema": Message.model_json_schema()}}}
    },
)
async def contact(
    request: Request, db: DatabaseDep, outbound: OutboundDep, config: SettingsDep, announce: AnnounceDep
) -> Response:
    if not config.secret or not config.origin:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "the contact form is not configured")
    # Every reply, refusals too, names the site, so its page can read why a message was not taken
    cors = {"access-control-allow-origin": config.origin}
    body = await request.body()
    if len(body) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, headers=cors)
    try:
        message = Message.model_validate_json(body)
    except ValidationError as error:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, error.errors(include_url=False, include_input=False), headers=cors
        ) from error
    try:
        person = await turnstile.verify(outbound, config.secret, message.token, urlsplit(config.origin).hostname or "")
    except OSError as error:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Turnstile could not be reached", cors) from error
    if not person:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Turnstile did not accept the token", cors)
    number = await service.store(db, message, datetime.now(UTC))
    announce(service.notice(number, message.locale))
    return Response(status_code=status.HTTP_204_NO_CONTENT, headers=cors)
