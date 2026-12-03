"""The contact slice's public contract: one message from the site's contact form"""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Message(BaseModel):
    """Sent with `fetch` as text/plain JSON, so the browser sends it without a CORS preflight"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: Annotated[str, Field(min_length=1, max_length=100, examples=["Ada Lovelace"])]
    email: Annotated[
        str,
        Field(
            max_length=254,
            pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$",
            description="Where the reply goes; only its shape is checked",
            examples=["ada@example.com"],
        ),
    ]
    company: Annotated[str | None, Field(max_length=100, examples=["Analytical Engines Ltd"])] = None
    message: Annotated[str, Field(min_length=1, max_length=5000)]
    locale: Annotated[str | None, Field(max_length=35, examples=["en-US"])] = None
    token: Annotated[
        str,
        Field(min_length=1, max_length=2048, description="The Turnstile token the form's widget issued"),
    ]

    @field_validator("company")
    @classmethod
    def blank_is_none(cls, company: str | None) -> str | None:
        """An optional field left empty arrives as an empty string"""
        return company or None
