"""The beacon the site sends as a visitor moves through it"""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import ValidationError

from meiou.features.tracking import service
from meiou.features.tracking.region import recordable
from meiou.features.tracking.schemas import Beacon, Region
from meiou.kernel.bindings import DatabaseDep, SiteOriginDep
from meiou.kernel.edge import EdgeDep
from meiou.kernel.notify import AnnounceDep

router = APIRouter(prefix="/beacon", tags=["tracking"])
"""Mounted under /api by the app"""

MAX_BYTES = 2048
"""A beacon is a few hundred bytes; anything larger is not one"""


def opted_out(request: Request) -> bool:
    """Do Not Track or Global Privacy Control: the page already stays quiet, and the server honours them too"""
    return request.headers.get("dnt") == "1" or request.headers.get("sec-gpc") == "1"


@router.get("/region", summary="Whether a visit from where this request comes may be recorded")
async def region(edge: EdgeDep, origin: SiteOriginDep, response: Response) -> Region:
    """The page asks before it shows the consent banner; nothing about the request is stored"""
    # The answer is this visitor's own; a cache must not hand it to the next
    response.headers["cache-control"] = "no-store"
    if origin:
        response.headers["access-control-allow-origin"] = origin
    return Region(recordable=recordable(edge.country))


@router.post(
    "",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Record one thing a visitor did",
    openapi_extra={
        "requestBody": {"required": True, "content": {"text/plain": {"schema": Beacon.model_json_schema()}}}
    },
)
async def beacon(request: Request, db: DatabaseDep, edge: EdgeDep, announce: AnnounceDep) -> Response:
    if opted_out(request):
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    body = await request.body()
    if len(body) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE)
    try:
        parsed = Beacon.model_validate_json(body)
    except ValidationError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, error.errors(include_url=False)) from error
    # The page does not send from there; this holds for a cached page, or one that ignores the answer
    if not recordable(edge.country):
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    opened = await service.record(db, parsed, edge, datetime.now(UTC))
    if opened is not None:
        announce(service.notice(opened, edge, parsed.locale))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
