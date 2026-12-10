"""Reading where Alan has put each project; the admin Worker (admin/) writes it"""

from meiou.features.placements.schemas import Placements
from meiou.kernel.storage import Database


async def placements(db: Database) -> Placements:
    rows = await db.all("SELECT repo, section FROM placements")
    return Placements.model_validate({"placements": {row["repo"]: row["section"] for row in rows}})
