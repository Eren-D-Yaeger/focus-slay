from fastapi.testclient import TestClient

from backend.app import app

client = TestClient(app)


def test_defrag_unlocks_contiguous_deep_work():
    res = client.post("/api/defrag", json={"cluster_edge": "morning"}).json()
    assert res["after_longest_deep_min"] >= res["before_longest_deep_min"] * 2
    assert res["after_context_switches"] < res["before_context_switches"]


def test_afternoon_cluster_keeps_pinned_anchors():
    res = client.post("/api/defrag", json={"cluster_edge": "afternoon"}).json()
    m1 = next(m for m in res["after"] if m["id"] == "M1")
    m5 = next(m for m in res["after"] if m["id"] == "M5")
    assert m1["start_min"] == 30 and m5["start_min"] == 420
