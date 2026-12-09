"""Notices to Alan in a Discord channel, through a webhook (docs/cv-site-design.md §14).

A notice is one line saying what happened, never what a visitor wrote: a contact message is announced by its number
and language, and read where it is kept. A route hands a notice to `announce`, which sends it once the response has
gone (a FastAPI background task, which the entrypoint keeps alive under `wait_until`), so a visitor never waits on
Discord. It is sent once: Discord answers bursts from shared addresses, such as the Workers runtime's, with a
temporary block (HTTP 429, or Cloudflare's 1015 page), and retrying makes a block longer. A notice that fails is logged
and dropped; D1 holds what happened either way.

Values in a notice come from visitors (a language tag), from Cloudflare (a network's organization) and from Alan (a
link's label). Each goes through `plain`, and the webhook is told to ping nobody and preview no link, so no value can
format the notice, mention anyone or make Discord fetch a URL.
"""

import logging
import re
from collections.abc import Callable
from typing import Annotated

from fastapi import BackgroundTasks, Depends, Request

from meiou.kernel.outbound import SCOPE_KEY as OUTBOUND
from meiou.kernel.outbound import Outbound

logger = logging.getLogger(__name__)
"""Why a notice was lost, for the Worker's logs (`pywrangler tail`); never the webhook URL, whose path is its key"""

WEBHOOKS = "https://discord.com/api/webhooks/"
"""Where every Discord webhook URL starts; `DISCORD_WEBHOOK_URL` set to anything else is a mistake, and notices stay
off rather than go there"""
SUPPRESS_EMBEDS = 1 << 2
"""The message flag that shows no link preview"""
LONGEST = 100
"""Characters kept of any one value in a notice"""

_MARKDOWN = re.compile(r"([\\*_~`|<>\[\]():@])")
"""Characters that start Discord markdown, a mention, an emoji or a link inside a line; a backslash before one shows
it as written. A value never starts a line, so line-start markers (`#`, `-`, `>`) cannot apply"""
_LANGUAGE = re.compile(r"[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*")
"""A BCP 47 language tag, such as `en-US` or `zh-TW`"""
_COUNTRY = re.compile(r"[A-Z][A-Z0-9]")
"""A country as Cloudflare names it: ISO 3166-1 alpha-2, or `T1` for Tor"""


def plain(value: str) -> str:
    """`value` as literal text in a notice: one line, at most `LONGEST` characters, its markdown escaped"""
    line = " ".join(value.split())
    if len(line) > LONGEST:
        line = line[: LONGEST - 1] + "…"
    return _MARKDOWN.sub(r"\\\1", line)


def language(tag: str | None) -> str | None:
    """The language tag a page sent, or None when it is not one; the beacon and the form take any short string"""
    return tag if tag is not None and _LANGUAGE.fullmatch(tag) else None


def country(code: str | None) -> str | None:
    """The country Cloudflare gave, or None when it is not a country code"""
    return code if code is not None and _COUNTRY.fullmatch(code) else None


class Notifier:
    """Posts notices where a webhook points, or nowhere when there is none"""

    def __init__(self, outbound: Outbound | None = None, webhook: str | None = None) -> None:
        self._outbound = outbound
        self._webhook = webhook

    async def send(self, notice: str) -> None:
        """Post `notice` as it is; build it with `plain`. Never raises for Discord: a lost notice is only logged"""
        if self._outbound is None or self._webhook is None:
            return
        body = {"content": notice, "allowed_mentions": {"parse": []}, "flags": SUPPRESS_EMBEDS}
        try:
            status = await self._outbound.deliver_json(self._webhook, body)
        except OSError as error:
            # The error's text may hold the URL, and with it the webhook's key, so only its kind is logged
            logger.warning("Discord could not be reached (%s); the notice is dropped", type(error).__name__)
            return
        if not 200 <= status < 300:
            logger.warning("Discord answered HTTP %s; the notice is dropped", status)


OFF = Notifier()
"""Notices off: no webhook here (local development, staging, priming), or one that is not Discord's"""


async def notifier(request: Request) -> Notifier:
    """The notifier for this request's Worker: on when `DISCORD_WEBHOOK_URL`, a Worker secret, names a webhook"""
    webhook = getattr(request.scope.get("env"), "DISCORD_WEBHOOK_URL", None)
    if not webhook:
        return OFF
    if not str(webhook).startswith(WEBHOOKS):
        logger.warning("DISCORD_WEBHOOK_URL is not a Discord webhook URL; notices are off")
        return OFF
    found = request.scope.get(OUTBOUND)
    if not isinstance(found, Outbound):
        raise RuntimeError("no outbound on this request: the entrypoint sets it, tests override this dependency")
    return Notifier(found, str(webhook))


NotifierDep = Annotated[Notifier, Depends(notifier)]
"""The request's `Notifier`, as a dependency's parameter"""

type Announce = Callable[[str], None]
"""Sends a notice once the response has gone"""


async def announce(notifier: NotifierDep, background: BackgroundTasks) -> Announce:
    def later(notice: str) -> None:
        background.add_task(notifier.send, notice)

    return later


AnnounceDep = Annotated[Announce, Depends(announce)]
"""The request's `Announce`, as a route parameter"""
