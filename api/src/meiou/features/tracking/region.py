"""Where visits are not recorded at all: the European Economic Area (docs/cv-site-design.md §14)

The EU's outermost regions and Åland have country codes of their own and the GDPR applies there, so they are listed
too. A visitor whose country the edge cannot tell is treated the same way, as it cannot be ruled out
"""

EU = {
    "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
    "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
}  # fmt: skip
EU_TERRITORIES = {"AX", "GF", "GP", "MF", "MQ", "RE", "YT"}
"""Parts of the EU that have codes of their own"""
EEA = frozenset(EU | EU_TERRITORIES | {"IS", "LI", "NO"})
"""ISO 3166-1 alpha-2"""

UNPLACED = frozenset({"XX", "T1"})
"""What Cloudflare gives when it cannot tell the country, and for Tor"""


def recordable(country: str | None) -> bool:
    """Whether a visit from `country`, as the edge reports it, may be recorded"""
    return country is not None and country not in EEA and country not in UNPLACED
