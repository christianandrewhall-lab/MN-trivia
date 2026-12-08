# Ten Thousand Clues — Project Guide

## Key Facts
- **Name:** Ten Thousand Clues (repo folder stays `MN Trivia`; storage key `mntrivia:v1` is internal and unchanged)
- **What:** Daily Minnesota map-guessing game. 5 clues a day: click the map, score by distance.
- **Status:** Planned (2026-12-08): `docs/plans/2026-12-08-001-feat-mn-trivia-v1-plan.md`. Not built yet.
- **Stack:** no-build static HTML/JS (no Node here); Python 3.14 scripts for map, facts, schedule
- **Requirements:** `docs/brainstorms/mn-trivia-requirements.md` (source of truth for product behavior)
- **Hosting:** GitHub Pages (static, no backend)
- **Content:** `content/facts/` — Claude drafts, owner approves. Only `approved` facts are scheduled.
- **Levels:** Labels set the level. Hard = no labels (max 5,000), Medium = landmarks only (4,000), Easy = cities on (3,000). Locked at the first guess.
- **Launch:** 2026-12-09 with 30 approved facts (6 days)

## Layout
| Path | Purpose |
|---|---|
| `docs/brainstorms/` | Requirements docs |
| `docs/plans/` | Implementation plans (from /ce:plan) |
| `content/facts/` | Fact bank + format README |
| `src/` | App source (stack chosen in planning) |
| `public/` | Static assets (map data, icons) |

## Next Steps
1. `/ce:plan` the requirements doc
2. Draft 30 facts for review (can happen at the same time as the build)

## Run & Test Locally
- Serve: `python -m http.server 8765` from this folder → http://localhost:8765
- Test before approval / launch: `http://localhost:8765/?dev&date=2026-12-09` (uses `content/schedule.dev.json`, gitignored)
- JS tests: http://localhost:8765/tests/index.html · Python tests: `python -m unittest discover -s tests -p "test_*.py"`

## Add a Fact Batch
1. Claude drafts facts into `content/facts/facts.json` (`status: draft`)
2. Owner reviews → sets `approved` / `rejected`
3. `python scripts/validate_facts.py`
4. `cd scripts && python build_schedule.py` (appends days; never edits existing ones)
5. Commit + push → GitHub Pages updates in minutes
