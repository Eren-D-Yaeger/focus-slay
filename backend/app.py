from __future__ import annotations

import sqlite3
import time
from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "web"
DB_PATH = ROOT / "data" / "focusslay.sqlite3"
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="FocusSlay Anti-Burnout Calendar Defragmenter", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def init_db() -> None:
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS defrag_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at REAL NOT NULL,
                cluster_edge TEXT NOT NULL,
                before_deep INTEGER NOT NULL,
                after_deep INTEGER NOT NULL
            )
            """
        )


init_db()

SAMPLE_DAY = [
    {"id": "M1", "title": "Client Kickoff (Pinned)", "start_min": 30, "dur_min": 30, "pinned": True},
    {"id": "M2", "title": "Design Check-In", "start_min": 120, "dur_min": 30, "pinned": False},
    {"id": "M3", "title": "Weekly Sync", "start_min": 210, "dur_min": 30, "pinned": False},
    {"id": "M4", "title": "1:1 Catchup", "start_min": 300, "dur_min": 30, "pinned": False},
    {"id": "M5", "title": "Release Standup (Pinned)", "start_min": 420, "dur_min": 30, "pinned": True},
]


class DefragReq(BaseModel):
    cluster_edge: str = Field(default="morning", pattern="^(morning|afternoon)$")


def measure_day(ms: list[dict[str, Any]]) -> tuple[int, int]:
    ordered = sorted(ms, key=lambda x: x["start_min"])
    longest = 0
    switches = 0
    cur = 0
    for i, m in enumerate(ordered):
        gap = m["start_min"] - cur
        if gap > longest:
            longest = gap
        if i > 0 and m["start_min"] > ordered[i - 1]["start_min"] + ordered[i - 1]["dur_min"]:
            switches += 1
        cur = max(cur, m["start_min"] + m["dur_min"])
    longest = max(longest, 480 - cur)
    return longest, switches


def defrag(cluster_edge: str) -> dict[str, Any]:
    before_deep, before_sw = measure_day(SAMPLE_DAY)
    pinned = [dict(m) for m in SAMPLE_DAY if m["pinned"]]
    movable = [dict(m) for m in SAMPLE_DAY if not m["pinned"]]
    occ = [False] * 480
    for p in pinned:
        for t in range(p["start_min"], min(480, p["start_min"] + p["dur_min"])):
            occ[t] = True

    placed = list(pinned)
    for mv in movable:
        rng = range(480 - mv["dur_min"], -1, -1) if cluster_edge == "afternoon" else range(0, 480 - mv["dur_min"] + 1)
        for s in rng:
            if all(not occ[t] for t in range(s, s + mv["dur_min"])):
                for t in range(s, s + mv["dur_min"]):
                    occ[t] = True
                mv["start_min"] = s
                placed.append(mv)
                break

    placed.sort(key=lambda x: x["start_min"])
    after_deep, after_sw = measure_day(placed)
    return {
        "status": "DEFRAGGED_OK",
        "cluster_edge": cluster_edge,
        "before_longest_deep_min": before_deep,
        "after_longest_deep_min": after_deep,
        "deep_work_gained_min": after_deep - before_deep,
        "before_context_switches": before_sw,
        "after_context_switches": after_sw,
        "before": SAMPLE_DAY,
        "after": placed,
    }


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"ok": True, "service": "FocusSlay", "offline_mode": True}


@app.post("/api/defrag")
def api_defrag(req: DefragReq) -> dict[str, Any]:
    res = defrag(req.cluster_edge)
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO defrag_runs (created_at, cluster_edge, before_deep, after_deep) VALUES (?, ?, ?, ?)",
            (time.time(), req.cluster_edge, res["before_longest_deep_min"], res["after_longest_deep_min"]),
        )
    return res


if (WEB_DIR / "dist").exists():
    app.mount("/dist", StaticFiles(directory=str(WEB_DIR / "dist")), name="dist")


@app.get("/styles.css")
def styles_css() -> FileResponse:
    return FileResponse(WEB_DIR / "styles.css")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(WEB_DIR / "index.html")
