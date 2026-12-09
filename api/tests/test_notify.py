import logging
from types import SimpleNamespace

import pytest
from fastapi import Request

from meiou.kernel import notify
from meiou.kernel.outbound import SCOPE_KEY as OUTBOUND
from tests.fakes import ScriptedOutbound

WEBHOOK = "https://discord.com/api/webhooks/1234567890/s3cr3t-webhook-key"
"""A Discord webhook URL; the path's last part is the key that lets anyone post"""

pytestmark = pytest.mark.anyio
"""The notifier is async; anyio, installed with FastAPI, runs these tests"""


def request(env: object = None, outbound: object = None) -> Request:
    scope: dict[str, object] = {"type": "http", "headers": []}
    if env is not None:
        scope["env"] = env
    if outbound is not None:
        scope[OUTBOUND] = outbound
    return Request(scope)


def test_plain_shows_a_value_as_written_on_one_line() -> None:
    assert (
        notify.plain("**Acme** [x](https://e.vil) @everyone\n# next")
        == r"\*\*Acme\*\* \[x\]\(https\://e.vil\) \@everyone # next"
    )


def test_plain_shortens_a_long_value() -> None:
    assert notify.plain("a" * 500) == "a" * (notify.LONGEST - 1) + "…"


@pytest.mark.parametrize(
    ("tag", "expected"), [("en-US", "en-US"), ("zh-TW", "zh-TW"), ("https://e.vil", None), ("", None), (None, None)]
)
def test_language_takes_only_a_language_tag(tag: str | None, expected: str | None) -> None:
    assert notify.language(tag) == expected


@pytest.mark.parametrize(("code", "expected"), [("TW", "TW"), ("T1", "T1"), ("tw", None), ("TWN", None), (None, None)])
def test_country_takes_only_a_country_code(code: str | None, expected: str | None) -> None:
    assert notify.country(code) == expected


async def test_a_notice_pings_nobody_and_previews_no_link() -> None:
    discord = ScriptedOutbound(None)

    await notify.Notifier(discord, WEBHOOK).send("新的聯絡訊息 #1")

    assert discord.delivered == [
        (WEBHOOK, {"content": "新的聯絡訊息 #1", "allowed_mentions": {"parse": []}, "flags": 4}),
    ]


async def test_an_unreachable_discord_drops_the_notice_without_logging_the_webhook(
    caplog: pytest.LogCaptureFixture,
) -> None:
    discord = ScriptedOutbound(OSError(f"Fetch API cannot load {WEBHOOK}"))

    with caplog.at_level(logging.WARNING):
        await notify.Notifier(discord, WEBHOOK).send("x")

    assert "dropped" in caplog.text
    assert "s3cr3t" not in caplog.text


async def test_a_refusal_drops_the_notice(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.WARNING):
        await notify.Notifier(ScriptedOutbound(None, status=429), WEBHOOK).send("x")

    assert "HTTP 429" in caplog.text


async def test_without_a_webhook_nothing_is_sent() -> None:
    discord = ScriptedOutbound(None)

    assert await notify.notifier(request(outbound=discord)) is notify.OFF
    assert await notify.notifier(request(SimpleNamespace(DISCORD_WEBHOOK_URL=""), discord)) is notify.OFF
    await notify.OFF.send("x")

    assert discord.delivered == []


async def test_a_webhook_that_is_not_discords_turns_notices_off(caplog: pytest.LogCaptureFixture) -> None:
    env = SimpleNamespace(DISCORD_WEBHOOK_URL="https://example.com/api/webhooks/1/key")

    with caplog.at_level(logging.WARNING):
        assert await notify.notifier(request(env, ScriptedOutbound(None))) is notify.OFF

    assert "not a Discord webhook" in caplog.text
    assert "example.com" not in caplog.text


async def test_a_discord_webhook_turns_notices_on() -> None:
    discord = ScriptedOutbound(None)

    notifier = await notify.notifier(request(SimpleNamespace(DISCORD_WEBHOOK_URL=WEBHOOK), discord))
    await notifier.send("x")

    assert discord.notices() == ["x"]
