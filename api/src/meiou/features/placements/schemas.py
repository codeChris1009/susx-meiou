"""What the site reads about where its projects sit"""

from typing import Literal

from pydantic import BaseModel

type Section = Literal["work", "practice"]
"""The two project lists of the front page"""


class Placements(BaseModel):
    placements: dict[str, Section]
    """By repository name; one that is not here keeps the section the site was built with"""
