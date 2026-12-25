from fastapi.testclient import TestClient
from service import app
from models import solve
import json
import pytest

client = TestClient(app)


def test_feasible():
    data = json.load(open("retail.json"))
    r = data["result"]
    assert len(data["rows"]) == 500
    assert sum(r["qty"]) == sum(r["baseline"]) <= 100000
    for x, q in zip(data["rows"], r["qty"]):
        assert x["minimum"] <= x["stock"] + q <= min(x["maximum"], x["cap"])
    assert r["optimized"]["shortage"] < r["equal"]["shortage"]


def test_optimal():
    def row(target):
        return dict(
            actual=target,
            forecast=target,
            stock=0,
            cap=9,
            maximum=8,
            minimum=1,
            id=target,
        )

    assert solve([row(2), row(5)], 7)["qty"] == [2, 5]
    with pytest.raises(ValueError):
        solve([row(5)], 0)


def test_trace():
    row = dict(
        project="Atlas", model="BM25", prompt_version="v1", duration_ms=23, passed=True
    )
    assert "cost_usd" not in client.post("/events", json=row).json()
    report = client.post(
        "/events",
        json={
            **row,
            "input_tokens": 500,
            "output_tokens": 100,
            "input_rate": 1,
            "output_rate": 2,
        },
    ).json()
    assert report["cost_usd"] == pytest.approx(0.0007)
    assert client.get("/traces").json()[-1]["trace"] == report["trace"]
    assert client.post("/events", json={**row, "duration_ms": -2}).status_code == 422
    assert client.post("/allocation", json={"budget": 0}).status_code == 422


def test_learning():
    report = json.load(open("damga.json", encoding="utf8"))
    assert not set(r[0] for r in report["train"]) & set(r[0] for r in report["test"])
    assert len(report["history"]) == 70
    for model in report["report"].values():
        assert model["correct"] == sum(
            a == b[1] for a, b in zip(model["pred"], report["test"])
        )


def test_lora_predictions():
    for path in ["lora.json", "lora_v2.json"]:
        r = json.load(open(path, encoding="utf8"))
        test = r.get("test") or json.load(open("damga.json", encoding="utf8"))["test"]
        for key in ["base", "adapted"]:
            values = r[key]
            assert len(values["pred"]) == len(test) == values["total"]
            assert values["correct"] == sum(
                x == y[1] for x, y in zip(values["pred"], test)
            )
        if "selected_epoch" in r:
            assert r["selected_epoch"] == 1 + min(
                range(len(r["epochs"])), key=lambda i: r["epochs"][i]["validation"]
            )
