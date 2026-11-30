"""The app with its stores swapped for in-memory fakes"""

from collections.abc import Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from meiou.app import create_app
from meiou.kernel import bindings
from tests.fakes import MemoryKeyValue, SqliteDatabase


@pytest.fixture
def anyio_backend() -> str:
    """Async tests run on asyncio, the loop the Workers runtime presents"""
    return "asyncio"


@pytest.fixture
def db() -> SqliteDatabase:
    return SqliteDatabase()


@pytest.fixture
def kv() -> MemoryKeyValue:
    return MemoryKeyValue()


@pytest.fixture
def app(db: SqliteDatabase, kv: MemoryKeyValue) -> FastAPI:
    app = create_app()
    app.dependency_overrides[bindings.database] = lambda: db
    app.dependency_overrides[bindings.key_value] = lambda: kv
    return app


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as client:
        yield client
