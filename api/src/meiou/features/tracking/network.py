"""Whether a visit came from a company's own network or from a consumer one.

The edge names the organisation that owns the visitor's network. A company on its office network shows as itself
(`Google LLC`); the same person at home or on a phone shows as their carrier. Carriers, cloud hosts and VPNs are
recognised by name; anything else named is taken as a company, so the dashboard can list identified companies apart
from general traffic (docs/cv-site-design.md §14).
"""

import re
from typing import Literal

type Network = Literal["company", "consumer", "unknown"]
"""How the dashboard groups a visit"""

CONSUMER = re.compile(
    r"telecom|telekom|mobile|cellular|wireless|broadband|cable|internet|isp\b|communications|"
    r"hinet|chunghwa|fareastone|far eastone|taiwan star|kbro|so-net|seednet|"
    r"comcast|verizon|at&t|t-mobile|charter|spectrum|cox|vodafone|orange|"
    r"ntt|kddi|softbank|singtel|starhub|pldt|"
    r"google cloud|microsoft azure|amazon data services|amazon technologies|digitalocean|ovh|hetzner|linode|akamai|"
    r"cloudflare|fastly|"
    r"zscaler|nordvpn|expressvpn|private internet access|mullvad|proton|m247|datacamp|choopa|vultr",
    re.IGNORECASE,
)
"""Organisation names that belong to carriers, hosting and VPN providers rather than to an employer.
Cloud hosts are here because an office rarely browses from one. A company that also runs a cloud often uses one
name for both (`Amazon.com, Inc.`, `Microsoft Corporation`); those stay `company`, since a page that runs this
beacon is rarely loaded by a bot in their cloud. AWS's data centres carry names of their own (`Amazon Data Services
Ireland Limited`, `Amazon Technologies Inc.`), which are hosting. Words shared with employers (`Deutsche`, `Globe`)
are left out."""


def classify(organization: str | None) -> Network:
    if not organization:
        return "unknown"
    return "consumer" if CONSUMER.search(organization) else "company"
