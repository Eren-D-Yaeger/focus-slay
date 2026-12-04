# FocusSlay

**Anti-Burnout Calendar Defragmenter & Deep-Work Scheduler** built for **SLAY HACKS (\$4,500)**.

## Architecture
- **Go 1.22 Core (`go/main.go`, `go/main_test.go`)**: Deterministic interval defragmenter clustering movable meetings adjacent to pinned anchors, unlocking **4.5 hours** of contiguous deep work while strictly locking external anchors (`4/4` Go tests PASS).
- **Python FastAPI + SQLite WAL (`backend/app.py`)**: Local API (`/api/health`, `/api/defrag`) with zero cloud calendar PII.
- **TypeScript Sticky-Note Desk Planner UI (`web/` & `docs/`)**: Before/After SVG timeline and reschedule diff with zero-backend GitHub Pages parity.
