from fastapi.testclient import TestClient
from main import app
from services.plate_recognizer import normalize_plate

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_normalize_plate():
    assert normalize_plate("MH 12 - AB 1234") == "MH12AB1234"
    assert normalize_plate("gj-01-xy-9999") == "GJ01XY9999"


def test_anpr_rejects_empty():
    res = client.post("/api/anpr/recognize", files={"file": ("empty.jpg", b"", "image/jpeg")})
    assert res.status_code == 400


def test_demand_insufficient_data():
    res = client.post("/api/demand/forecast", json={"hourly_counts": [1, 0, 2]})
    assert res.status_code == 200
    assert res.json()["sufficient_data"] is False
