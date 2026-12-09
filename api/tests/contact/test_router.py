import json
import logging

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from meiou.features.contact import router
from meiou.features.contact.turnstile import SITEVERIFY
from meiou.kernel import notify, outbound
from tests.fakes import ScriptedOutbound, SqliteDatabase

SITE = "https://susx-meiou.susx.workers.dev"
WIDGET_KEY = "0x4AAAAAAA-real-secret"
"""The widget's secret key, as the Worker secret would hold it"""
PERSON = {"success": True, "hostname": "susx-meiou.susx.workers.dev", "action": "contact"}
"""What Siteverify answers for a token a person earned on the site's form"""
MESSAGE = {
    "name": "Ada Lovelace",
    "email": "ada@example.com",
    "company": "",
    "message": "We would like to talk about a role.",
    "locale": "en-GB",
    "token": "0.token",
}


@pytest.fixture
def turnstile(app: FastAPI) -> ScriptedOutbound:
    """Siteverify, answering as for a person; a test changes `reply` for anything else"""
    fake = ScriptedOutbound(PERSON)

    async def scripted() -> outbound.Outbound:
        return fake

    async def configured() -> router.Settings:
        return router.Settings(secret=WIDGET_KEY, origin=SITE)

    app.dependency_overrides[outbound.outbound] = scripted
    app.dependency_overrides[router.settings] = configured
    return fake


@pytest.fixture
def discord(app: FastAPI) -> ScriptedOutbound:
    """The Discord webhook, taking every notice"""
    fake = ScriptedOutbound(None)

    async def configured() -> notify.Notifier:
        return notify.Notifier(fake, "https://discord.com/api/webhooks/1/key")

    app.dependency_overrides[notify.notifier] = configured
    return fake


def test_a_kept_message_is_announced_by_its_number_and_language_only(
    client: TestClient, turnstile: ScriptedOutbound, discord: ScriptedOutbound
) -> None:
    assert client.post("/api/contact", content=json.dumps(MESSAGE)).status_code == 204
    assert client.post("/api/contact", content=json.dumps(MESSAGE | {"locale": "<@123>"})).status_code == 204

    assert discord.notices() == ["新的聯絡訊息 #1 · en-GB", "新的聯絡訊息 #2"]


def test_a_refused_message_is_not_announced(
    client: TestClient, turnstile: ScriptedOutbound, discord: ScriptedOutbound
) -> None:
    turnstile.reply = {"success": False, "error-codes": ["timeout-or-duplicate"]}

    assert client.post("/api/contact", content=json.dumps(MESSAGE)).status_code == 403
    assert discord.delivered == []


def test_a_message_is_kept_even_when_discord_is_out_of_reach(
    client: TestClient, db: SqliteDatabase, turnstile: ScriptedOutbound, discord: ScriptedOutbound
) -> None:
    discord.reply = OSError("network")

    assert client.post("/api/contact", content=json.dumps(MESSAGE)).status_code == 204
    assert db.connection.execute("SELECT count(*) FROM messages").fetchone()[0] == 1


def test_a_message_from_a_person_is_kept_and_the_site_may_read_the_reply(
    client: TestClient, db: SqliteDatabase, turnstile: ScriptedOutbound
) -> None:
    response = client.post("/api/contact", content=json.dumps(MESSAGE), headers={"content-type": "text/plain"})

    assert response.status_code == 204
    assert response.headers["access-control-allow-origin"] == SITE
    assert turnstile.sent == [(SITEVERIFY, {"secret": WIDGET_KEY, "response": "0.token"})]
    row = db.connection.execute("SELECT name, email, company, body, locale, received_at FROM messages").fetchone()
    assert dict(row) | {"received_at": "…"} == {
        "name": "Ada Lovelace",
        "email": "ada@example.com",
        "company": None,
        "body": "We would like to talk about a role.",
        "locale": "en-GB",
        "received_at": "…",
    }


@pytest.mark.parametrize(
    "reply",
    [
        {"success": False, "error-codes": ["timeout-or-duplicate"]},
        PERSON | {"hostname": "elsewhere.example"},
        PERSON | {"action": "login"},
        {"success": True, "metadata": {"result_with_testing_key": False}},
        "not json",
    ],
)
def test_a_token_siteverify_does_not_vouch_for_stores_nothing(
    client: TestClient, db: SqliteDatabase, turnstile: ScriptedOutbound, reply: object
) -> None:
    turnstile.reply = reply

    response = client.post("/api/contact", content=json.dumps(MESSAGE))

    assert response.status_code == 403
    assert response.headers["access-control-allow-origin"] == SITE
    assert db.connection.execute("SELECT count(*) FROM messages").fetchone()[0] == 0


@pytest.mark.parametrize(
    ("reply", "logged"),
    [
        ({"success": False, "error-codes": ["invalid-input-secret"]}, "error-codes=['invalid-input-secret']"),
        (PERSON | {"hostname": "elsewhere.example"}, "hostname=elsewhere.example action=contact"),
        ("not json", "not a JSON object"),
    ],
)
def test_a_refusal_logs_why_without_the_token_or_the_secret(
    client: TestClient, turnstile: ScriptedOutbound, caplog: pytest.LogCaptureFixture, reply: object, logged: str
) -> None:
    turnstile.reply = reply

    with caplog.at_level(logging.WARNING, logger="meiou.features.contact.turnstile"):
        assert client.post("/api/contact", content=json.dumps(MESSAGE)).status_code == 403

    assert logged in caplog.text
    assert WIDGET_KEY not in caplog.text
    assert MESSAGE["token"] not in caplog.text


def test_turnstiles_test_secret_is_taken_at_its_word(
    client: TestClient, db: SqliteDatabase, turnstile: ScriptedOutbound
) -> None:
    turnstile.reply = {"success": True, "hostname": "example.com", "metadata": {"result_with_testing_key": True}}

    assert client.post("/api/contact", content=json.dumps(MESSAGE)).status_code == 204
    assert db.connection.execute("SELECT count(*) FROM messages").fetchone()[0] == 1


def test_siteverify_out_of_reach_is_unavailable_not_refused(
    client: TestClient, db: SqliteDatabase, turnstile: ScriptedOutbound
) -> None:
    turnstile.reply = OSError("network")

    response = client.post("/api/contact", content=json.dumps(MESSAGE))

    assert response.status_code == 503
    assert response.headers["access-control-allow-origin"] == SITE
    assert db.connection.execute("SELECT count(*) FROM messages").fetchone()[0] == 0


@pytest.mark.parametrize(
    "settings",
    [router.Settings(secret=None, origin=SITE), router.Settings(secret=WIDGET_KEY, origin=None)],
)
def test_without_its_settings_the_form_is_off(
    app: FastAPI, client: TestClient, turnstile: ScriptedOutbound, settings: router.Settings
) -> None:
    async def missing() -> router.Settings:
        return settings

    app.dependency_overrides[router.settings] = missing

    assert client.post("/api/contact", content=json.dumps(MESSAGE)).status_code == 503
    assert turnstile.sent == []


@pytest.mark.parametrize(
    "changes",
    [
        {"email": "not an address"},
        {"name": " "},
        {"message": "x" * 5001},
        {"token": ""},
        {"phone": "+886"},
    ],
)
def test_a_malformed_message_is_rejected_before_siteverify(
    client: TestClient, turnstile: ScriptedOutbound, changes: dict[str, object]
) -> None:
    response = client.post("/api/contact", content=json.dumps(MESSAGE | changes))

    assert response.status_code == 422
    assert response.headers["access-control-allow-origin"] == SITE
    assert "ada@example.com" not in response.text, "a refusal never echoes what was typed"
    assert turnstile.sent == []


def test_an_oversized_body_is_refused_unread(client: TestClient, turnstile: ScriptedOutbound) -> None:
    assert client.post("/api/contact", content="x" * (router.MAX_BYTES + 1)).status_code == 413
    assert turnstile.sent == []
