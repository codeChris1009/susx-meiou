"""The health slice's public contract"""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

type Store = Literal["d1", "kv"]
"""A store the API depends on"""


class Liveness(BaseModel):
    """The Worker is running and can answer"""

    model_config = ConfigDict(frozen=True)

    status: Literal["ok"] = "ok"
    version: Annotated[str, Field(description="Worker version id, or `local` in development", examples=["local"])]
    python: Annotated[str, Field(description="Python version of the runtime", examples=["3.14.0"])]


class Check(BaseModel):
    """One store's answer to a single cheap read"""

    model_config = ConfigDict(frozen=True)

    name: Store
    ok: bool
    ms: Annotated[float, Field(ge=0, description="Wall time of the probe; Workers timers advance only across I/O")]
    error: Annotated[str | None, Field(description="Exception type when the probe failed")] = None


class Readiness(BaseModel):
    """Every store the API depends on answered"""

    model_config = ConfigDict(frozen=True)

    ok: bool
    checks: tuple[Check, ...]
