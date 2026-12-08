# MN Trivia — Project Guide

## Key Facts
- **What:** Daily Minnesota map-guessing game. 5 clues a day: click the map, score by distance.
- **Status:** Requirements done (2026-12-08). Not planned or built yet.
- **Requirements:** `docs/brainstorms/mn-trivia-requirements.md` (source of truth for product behavior)
- **Hosting:** GitHub Pages (static, no backend)
- **Content:** `content/facts/` — Claude drafts, owner approves. Only `approved` facts are scheduled.
- **Difficulty:** Easy/Med/Hard = label defaults + scoring radius (same clues for all)

## Layout
| Path | Purpose |
|---|---|
| `docs/brainstorms/` | Requirements docs |
| `docs/plans/` | Implementation plans (from /ce:plan) |
| `content/facts/` | Fact bank + format README |
| `src/` | App source (stack chosen in planning) |
| `public/` | Static assets (map data, icons) |

## Open Decisions
- Do manual label changes make a result "Custom"?
- Launch date and how many approved days are needed at launch (~30 suggested)

## Next Steps
1. Answer the open decisions, then run `/ce:plan` on the requirements doc
2. Draft the first batch of facts for review
