"""The tracking slice's public contract: one beacon per thing a visitor does"""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

type EventType = Literal["open", "view", "leave", "download", "present"]
"""
- `open`: the page loaded; carries the link code when the URL had one
- `view` / `leave`: a work was opened / closed; `leave` carries how long it stayed open
- `download`: the CV was downloaded; `target` is its language
- `present`: present mode started; `target` is the deck
"""

Code = Annotated[str, Field(pattern=r"^[a-z0-9]{6,12}$", examples=["k3f9x2"])]
"""A tracking link's code, as the URL carries it in `?r=`"""


class Beacon(BaseModel):
    """Sent with `navigator.sendBeacon` as text/plain JSON, so the browser sends it without a CORS preflight"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    visit: Annotated[
        str,
        Field(
            pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
            description="A random UUID the page made at load and keeps in memory only",
            examples=["0b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90"],
        ),
    ]
    type: EventType
    code: Code | None = None
    target: Annotated[str | None, Field(max_length=120, examples=["fovea"])] = None
    ms: Annotated[int | None, Field(ge=0, le=86_400_000, description="Duration, for `leave`")] = None
    locale: Annotated[str | None, Field(max_length=35, examples=["en-US"])] = None


class Region(BaseModel):
    recordable: bool
    """False in the European Economic Area, and where the country cannot be told"""
