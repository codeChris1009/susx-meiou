from fastapi import FastAPI

from meiou.app import PRIMED, create_app
from meiou.kernel import bindings
from meiou.kernel.prime import prime


def test_every_primed_route_answers_without_an_event_loop_or_bindings() -> None:
    assert prime(create_app(), PRIMED) == dict.fromkeys(PRIMED, 200)


def test_priming_leaves_the_apps_own_overrides_in_place() -> None:
    app: FastAPI = create_app()

    async def mine() -> str:
        return "mine"

    app.dependency_overrides[bindings.version] = mine
    prime(app, PRIMED)

    assert app.dependency_overrides == {bindings.version: mine}
