"""The FastAPI app: mounts each slice's router under /api and serves the API reference with Scalar.

Built by a factory and free of Workers imports, so tests import it under plain CPython. Swagger UI and ReDoc are off;
Scalar renders the same OpenAPI document at /api/docs.
"""

from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from scalar_fastapi import get_scalar_api_reference

from meiou.features.contact.router import router as contact_router
from meiou.features.health.router import router as health_router
from meiou.features.placements.router import router as placements_router
from meiou.features.tracking.router import router as tracking_router
from meiou.kernel.prime import Call

PREFIX = "/api"
"""Every route lives under this path, so the API can later share an origin with the static site"""
PRIMED: tuple[Call, ...] = (
    ("GET", f"{PREFIX}/health", b""),
    ("GET", f"{PREFIX}/health/ready", b""),
    ("GET", f"{PREFIX}/openapi.json", b""),
    ("GET", f"{PREFIX}/placements", b""),
    ("GET", f"{PREFIX}/beacon/region", b""),
    (
        "POST",
        f"{PREFIX}/beacon",
        b'{"visit":"00000000-0000-4000-8000-000000000000","type":"open","code":"primed","locale":"en-US"}',
    ),
)
"""Requests made once before the deploy snapshot (meiou.kernel.prime), against idle stores; each slice adds the
requests its visitors make. Not /api/contact: it awaits a real fetch to Turnstile, which priming, with no event loop,
cannot drive. A message is rare and its first request on a cold isolate pays only for its own route"""


def create_app() -> FastAPI:
    app = FastAPI(
        title="meiou API",
        summary="The API behind Alan Su's portfolio and CV",
        version="0.1.0",
        openapi_url=f"{PREFIX}/openapi.json",
        docs_url=None,
        redoc_url=None,
    )
    app.include_router(health_router, prefix=PREFIX)
    app.include_router(tracking_router, prefix=PREFIX)
    app.include_router(contact_router, prefix=PREFIX)
    app.include_router(placements_router, prefix=PREFIX)

    @app.get(f"{PREFIX}/docs", include_in_schema=False)
    def docs() -> HTMLResponse:
        return get_scalar_api_reference(openapi_url=app.openapi_url, title=app.title)

    return app
