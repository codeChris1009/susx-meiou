import sys

from fastapi import FastAPI
from fastapi.testclient import TestClient

from meiou.kernel import bindings
from tests.fakes import BrokenDatabase


def test_live_reports_version_and_python(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["version"] == "local"
    assert body["python"].startswith(f"{sys.version_info.major}.{sys.version_info.minor}.")


def test_ready_when_both_stores_answer(client: TestClient) -> None:
    response = client.get("/api/health/ready")

    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert [c["name"] for c in body["checks"]] == ["d1", "kv"]
    assert all(c["ok"] and c["error"] is None for c in body["checks"])


def test_not_ready_names_the_failing_store(app: FastAPI, client: TestClient) -> None:
    app.dependency_overrides[bindings.database] = BrokenDatabase

    response = client.get("/api/health/ready")

    assert response.status_code == 503
    checks = {c["name"]: c for c in response.json()["checks"]}
    assert checks["d1"] == {"name": "d1", "ok": False, "ms": checks["d1"]["ms"], "error": "ConnectionError"}
    assert checks["kv"]["ok"] is True


def test_api_reference_is_scalar_over_the_openapi_document(client: TestClient) -> None:
    docs = client.get("/api/docs")
    spec = client.get("/api/openapi.json")

    assert docs.status_code == 200
    assert "/api/openapi.json" in docs.text
    assert "scalar" in docs.text.lower()
    assert set(spec.json()["paths"]) == {"/api/health", "/api/health/ready"}


def test_swagger_and_redoc_are_off(client: TestClient) -> None:
    assert client.get("/docs").status_code == 404
    assert client.get("/redoc").status_code == 404
