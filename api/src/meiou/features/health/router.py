"""Liveness and readiness: what uptime checks and the performance gate call"""

from fastapi import APIRouter, Response, status

from meiou.features.health import service
from meiou.features.health.schemas import Liveness, Readiness
from meiou.kernel.bindings import DatabaseDep, KeyValueDep, VersionDep

router = APIRouter(prefix="/health", tags=["health"])
"""Mounted under /api by the app"""


@router.get("", summary="The Worker is running")
async def live(version: VersionDep) -> Liveness:
    return service.liveness(version)


@router.get(
    "/ready",
    summary="D1 and KV both answer",
    responses={status.HTTP_503_SERVICE_UNAVAILABLE: {"model": Readiness}},
)
async def ready(db: DatabaseDep, kv: KeyValueDep, response: Response) -> Readiness:
    result = await service.readiness(db, kv)
    if not result.ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return result
