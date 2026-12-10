"""Which section of the front page each project sits in, read by the site on every load"""

from fastapi import APIRouter, Response

from meiou.features.placements import service
from meiou.features.placements.schemas import Placements
from meiou.kernel.bindings import DatabaseDep, SiteOriginDep

router = APIRouter(prefix="/placements", tags=["placements"])
"""Mounted under /api by the app"""


@router.get("", summary="Where Alan has put each project")
async def placements(db: DatabaseDep, origin: SiteOriginDep, response: Response) -> Placements:
    # A reload shows what the admin mode saved a moment ago
    response.headers["cache-control"] = "no-store"
    if origin:
        response.headers["access-control-allow-origin"] = origin
    return await service.placements(db)
