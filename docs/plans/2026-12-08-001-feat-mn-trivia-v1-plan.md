---
title: "feat: MN Trivia v1 — daily Minnesota map-guessing game"
type: feat
status: active
date: 2026-12-08
origin: docs/brainstorms/mn-trivia-requirements.md
---

# feat: MN Trivia v1 — daily Minnesota map-guessing game

## Overview
Build and launch, by 2026-12-09, a static web game on GitHub Pages. Each day has 5 Minnesota clues. The player clicks a blank Minnesota map, and points depend on distance and on the label level. The game has an archive of past days, label-based levels, stats and share text. Content is 30 approved facts (6 days of puzzles).

## Problem Frame
A casual daily puzzle for friends and family, played once a day and shared like Wordle. The fact bank is the ongoing work, not the code. (see origin: docs/brainstorms/mn-trivia-requirements.md)

## Requirements Trace
| Req | Covered by |
|---|---|
| R1–R4 daily puzzle, numbering, archive, one play per day | Units 1, 3, 4, 5 |
| R5–R8 guess, reveal, scoring, share | Units 1, 5 |
| R9–R12 unlabeled map, toggles, labels set the level, locked at first guess | Units 1, 2, 5 |
| R13–R14 saved in browser, stats | Unit 4 |
| R15–R18 fact format, approved only, category/spread rules, no reuse | Unit 3 |
| Success: 3–5 min first play, 30 facts at launch, map gives nothing away, phone + desktop, free hosting | Units 2, 3, 5, 6 |

## Scope Boundaries
- Everything excluded in the origin doc stays excluded: no accounts, backend, leaderboards, themed days, random practice mode or area answers, and no copying Factmap.world's branding.
- No map zoom or pan in v1. The map fills the width of the screen.
- No drawn lake or river shapes. Landmarks are point labels only.
- No analytics.

### Deferred to Separate Tasks
- Fact batches after launch (day 7 onward): an ongoing content task that starts the day after launch.

## Context & Research

### Relevant Code and Patterns
- New repo. There's no app code yet. Fact format: `content/facts/README.md`, examples: `content/facts/facts.sample.json`.
- Local tools: **Python 3.14 is installed. Node/npm and the GitHub CLI are not.** This drives the no-build decision below.

### Institutional Learnings
- None. This repo has no `docs/solutions/`. The research agents for this step aren't installed, so I scanned the repo and checked tools by hand.

### External References
- US Census Cartographic Boundary Files (KML, 1:20,000,000): `cb_<year>_us_county_20m` and `cb_<year>_us_state_20m`. These are official, already simplified, and in plain XML, so Python's standard library can parse them.

## Key Technical Decisions
- **No build step: plain HTML, CSS and ES-module JavaScript, served straight from the repo root.** There's no Node to install, GitHub Pages serves it as-is, and there's nothing to break the night before launch. Cost: no hot reload. For local testing, use Python's built-in web server.
- **Map is our own SVG, not a tile-map library.** It has no labels unless we add them, so no answers leak (R9). It has no third-party tiles, keys or dependencies.
- **Projection: simple equirectangular, centered on Minnesota and scaled by cos(46°).** The distortion is negligible at this size, and it reverses exactly when turning a click into lat/lon. **Scoring uses great-circle (haversine) distance in miles, not screen pixels.**
- **Map data is prepared once by a Python script and committed.** The script reads the Census KML, keeps Minnesota (STATEFP 27), projects it, and writes SVG path data to `public/map/`. Nothing is fetched from outside at runtime.
- **The schedule is a committed `content/schedule.json` built by a Python script.** It's built from approved facts only and is append-only: days already scheduled never change. The script enforces R17 and R18, so the browser only has to look up today's date.
- **"Today" means the date in America/Chicago, found with the browser's built-in date and time-zone support.** Puzzle # = days since 2026-12-09 + 1.
- **Level comes from the labels (R11):** city names on → Easy (max 600 per clue). Landmarks on, cities off → Medium (800). No labels → Hard (1,000). It's locked at the first guess and saved with the in-progress puzzle.
- **Scoring curve (directional, can be tuned):** full points within 5 miles. After that, points = max × e^(−(d−5)/75), rounded. That gives about 55% at 50 miles, 28% at 100 miles and 7% at 200 miles. The same curve applies to every level, scaled to that level's max.
- **Share squares by % of the clue's max:** 🟩 ≥80%, 🟨 ≥50%, 🟧 ≥20%, 🟥 below that. Format: `MN Trivia #N (Level) score/max` + squares + URL. The answers never appear.
- **Streak counts only puzzles played on their own day.** Archive plays don't add to it, as in Wordle. (Not settled in the origin doc. Easy to flip.)
- **Progress is saved after every guess.** A reload continues the puzzle with the same level lock, so a player can't start over to get better points.
- **Tests without installing anything:** the Python scripts use the standard `unittest` module. The JS logic is tested on a test page that runs assertions in the browser (`tests/index.html`).
- **The GitHub repo must be public.** GitHub Pages is free only for public repos, so facts and future answers can be seen in the repo. The origin doc already accepts this.

## Open Questions

### Resolved During Planning
- Map data source → Census 20m KML (official, small, standard-library parsing).
- Map style → our own SVG, no tile library.
- How the schedule is made → a pre-built JSON from a script that enforces the rules.
- Scoring curve → the exponential decay above.
- Spread rule (R17) → no more than 2 answers within 25 miles of downtown Minneapolis (44.98, −93.27), and no two answers within 15 miles of each other.

### Deferred to Implementation
- Exact scoring numbers (75-mile decay, 5-mile full-points radius): tune after a few test plays.
- The year of the Census files: use the latest available.
- How much to simplify county outlines: pick by file size (aim for under 150 KB).
- Which cities and landmarks to label (about 20 each): Claude drafts the lists and the owner checks them.

## Output Structure

    MN Trivia/
    ├── index.html                 # app shell (Pages serves the repo root)
    ├── src/
    │   ├── core/
    │   │   ├── geo.js             # projection, haversine
    │   │   ├── scoring.js         # curve, level from labels, share squares
    │   │   └── daily.js           # Central-Time date → puzzle #, schedule lookup
    │   ├── storage.js             # browser saving, progress, stats, streak
    │   ├── map.js                 # SVG rendering, click → lat/lon, pins/lines/labels
    │   ├── app.js                 # screens + game flow
    │   └── styles.css
    ├── public/map/
    │   ├── mn-map.json            # projected county + state paths (generated)
    │   └── labels.json            # cities + landmarks (lat/lon, type)
    ├── content/
    │   ├── facts/facts.json       # fact bank (approved/draft/rejected)
    │   └── schedule.json          # date → 5 fact ids (generated)
    ├── scripts/
    │   ├── build_map.py
    │   ├── validate_facts.py
    │   └── build_schedule.py
    └── tests/
        ├── index.html             # browser test page for src/core
        ├── core.test.js
        ├── test_build_map.py
        ├── test_validate_facts.py
        └── test_build_schedule.py

## High-Level Technical Design
> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

```mermaid
flowchart LR
  subgraph Offline["Python scripts (on your PC)"]
    KML[Census KML] --> BM[build_map.py] --> MAP[public/map/mn-map.json]
    F[facts.json] --> VF[validate_facts.py]
    F --> BS[build_schedule.py] --> S[schedule.json]
  end
  subgraph Browser
    S & F & MAP & L[labels.json] --> APP[app.js]
    APP --> D[daily.js: today → puzzle]
    APP --> M[map.js: click → lat/lon]
    M --> SC[scoring.js + geo.js]
    APP <--> ST[storage.js: browser storage]
  end
```

Puzzle states: `not started → in progress (level locked, guesses 1–5 saved) → complete (result shown on revisit)`.

## Implementation Units

- [ ] **Unit 1: Core logic (geo, scoring, daily)**

**Goal:** Pure functions with no screen code, used by everything else.
**Requirements:** R1, R2, R3, R7, R8, R11, R12
**Dependencies:** None
**Files:** Create `src/core/geo.js`, `src/core/scoring.js`, `src/core/daily.js`. Test: `tests/core.test.js`, `tests/index.html`
**Approach:** Projection forward and inverse. Haversine in miles. `pointsFor(distance, level)`. `levelFromLabels({cities, landmarks})`. Share text builder. Central-Time "today", puzzle # from the launch date, and a list of archive dates (launch → today, only dates in the schedule).
**Test scenarios:**
- Happy path: projecting a point and reversing it returns the same lat/lon within 0.0001° (Itasca, Austin, Grand Portage).
- Happy path: haversine Minneapolis→Duluth ≈ 137 miles (±3).
- Happy path: distance 0 → full points. 50 miles → about 55% of max. Hard max 1000, Medium 800, Easy 600.
- Edge case: distance exactly 5 miles → full points. Huge distance (500 miles) → 0 or more, never negative.
- Happy path: labels {cities on} → Easy, even with landmarks off. {landmarks only} → Medium. {none} → Hard.
- Edge case: 2026-12-09 23:30 Central (05:30 UTC on Dec 10) → puzzle #1, not #2.
- Edge case: before the launch date → no puzzle (the "starts tomorrow" state).
- Edge case: today is after the last scheduled date → no puzzle today, and the archive still lists the past days.
- Happy path: share text has #, level, score/max and 5 squares, and none of the answer names. Square thresholds checked at 80% and 50% boundaries.
**Verification:** `tests/index.html` shows all passing when opened through the local server.

- [ ] **Unit 2: Map data and labels**

**Goal:** A Minnesota county map with no labels, plus label data for the toggles.
**Requirements:** R9, R10, success criterion "map gives nothing away"
**Dependencies:** **The owner approves downloading** the two Census KML zips (filenames, source and size confirmed at that time).
**Files:** Create `scripts/build_map.py`, `public/map/mn-map.json`, `public/map/labels.json`. Test: `tests/test_build_map.py`
**Approach:** Parse the KML with Python's standard library. Keep STATEFP 27. Project with the same constants as `geo.js`. Put those constants in one shared spot in the JSON so JS and Python can't drift apart. Output SVG path strings + viewBox. `labels.json` has about 20 cities and 20 landmarks (big lakes, state parks, Lake Superior, etc.) as points with a `type`.
**Test scenarios:**
- Happy path: the output has 87 county paths and 1 state outline.
- Happy path: the viewBox includes projected points for the far NW corner (Northwest Angle) and SE corner (near La Crescent).
- Edge case: the projection constants written to the JSON match what `geo.js` expects (checked by the browser test page in Unit 1).
- Happy path: every label in `labels.json` lies inside Minnesota's bounding box (43.5–49.4°N, 89.5–97.2°W).
**Verification:** The map renders correctly and no labels appear when both toggles are off. The JSON is under about 150 KB.

- [ ] **Unit 3: Fact bank, validator and schedule (content track — can run in parallel)**

**Goal:** 30 approved facts and a valid 6-day schedule starting 2026-12-09.
**Requirements:** R15–R18, success criterion "30 facts at launch"
**Dependencies:** **Owner review of the drafts.** This is the critical path for launch.
**Files:** Create `content/facts/facts.json`, `content/schedule.json`, `scripts/validate_facts.py`, `scripts/build_schedule.py`. Test: `tests/test_validate_facts.py`, `tests/test_build_schedule.py`
**Approach:** Claude drafts about 36 facts (extra in case some are rejected) across at least 6 categories, spread around the state. Each one has a source. The owner sets `status` to approved. The validator checks the fields, the Minnesota bounding box, unique ids, and that a clue doesn't contain its own answer. The schedule builder adds days from approved, unused facts and checks the category cap and spread rules. It never changes days already scheduled.
**Test scenarios:**
- Happy path: 30 valid approved facts → 6 days scheduled, 5 unique ids each, with no fact used twice.
- Error path: a fact missing `source`, or with lat outside Minnesota → the validator fails and names the id.
- Error path: duplicate `id` → fails.
- Edge case: a clue containing its answer's name (case doesn't matter) → warning.
- Edge case: draft or rejected facts are never scheduled.
- Edge case: 3 facts in the same category available for one day → no more than 2 placed.
- Edge case: 3 metro answers → no more than 2 placed in a day.
- Happy path: running the builder again with new approved facts adds days at the end, and existing days are unchanged.
- Error path: not enough approved facts for a full day → stops cleanly and says how many more are needed.
**Verification:** The validator passes on `facts.json`, and `schedule.json` covers 2026-12-09 → 2026-12-14.

- [ ] **Unit 4: Saving, progress and stats**

**Goal:** No accounts. Everything is saved in the browser.
**Requirements:** R4, R11a, R13, R14
**Dependencies:** Unit 1
**Files:** Create `src/storage.js`. Test: add to `tests/core.test.js`
**Approach:** One versioned storage key. It holds settings (label toggles), progress by puzzle # (level, guesses), and finished results. Stats are worked out from the results.
**Test scenarios:**
- Happy path: save guess 2 of puzzle #3, reload → continues at clue 3 with the same level.
- Happy path: a finished puzzle shows its saved result and can't be replayed.
- Happy path: streak counts puzzles played on consecutive days. Missing a day resets it to 0. Best streak is kept.
- Edge case: archive plays count in games played and averages, but not in the streak.
- Edge case: averages are per level. A level never played shows "—".
- Error path: browser storage blocked or damaged → the game still plays, a "progress won't be saved" note shows, and nothing crashes.
**Verification:** The tests pass. A manual reload partway through a puzzle continues it.

- [ ] **Unit 5: Game UI**

**Goal:** A puzzle a new player can finish in 3–5 minutes on a phone or a desktop.
**Requirements:** R3, R5, R6, R8, R10, R11a, R12, R14, success criteria for play time and phone + desktop
**Dependencies:** Units 1, 2, 4. Unit 3 is needed for real content. The sample facts work for development.
**Files:** Create `index.html`, `src/app.js`, `src/map.js`, `src/styles.css`
**Approach:** One page that switches screens. Header: puzzle #/date, Archive, Stats, Help. Play: clue card → tap the map to place or move a pin → Confirm. Reveal: answer pin, a line from the guess, miles, points, explanation, source link → Next. End: total, a line per clue, a Share button that copies to the clipboard (falls back to showing the text). Label toggles sit next to the map, are disabled after the first guess, and show the current level and max. The archive lists past scheduled days and their status. Keep the touch flow to tap, then Confirm.
**Test scenarios** (manual checklist; the screen code isn't unit-tested):
- Happy path: play all 5 clues on Hard → total ≤ 5,000, and the share text is right.
- Happy path: turn on city names before the first guess → level shows Easy and max 3,000. After guess 1 the toggles are locked.
- Edge case: open the page when today has no puzzle → friendly message and a link to the archive.
- Edge case: leave the tab open past midnight Central → the puzzle you're playing stays the same. Today's new puzzle appears after a reload.
- Edge case: phone width (375 px) → the whole map fits without scrolling sideways, and taps land where the finger is.
- Error path: facts or schedule fail to load → a clear error message, not a blank page.
- Integration: a guess on the Itasca clue at Lake Itasca scores near the max, using real map and real fact data.
**Verification:** The manual checklist passes in desktop Chrome and on a phone-size view. No console errors.

- [ ] **Unit 6: Deploy to GitHub Pages**

**Goal:** A public URL is live on 2026-12-09.
**Requirements:** Success criterion "free hosting"
**Dependencies:** Units 1–5. **Owner actions:** create a public GitHub repo, approve the push, and turn on Pages (branch `main`, folder `/` root).
**Files:** Modify `MN_TRIVIA.md` (live URL and the "how to add facts" steps)
**Approach:** Push with git over HTTPS (Git for Windows' credential manager handles sign-in; the owner signs in). Pages serves the repo root as-is. The URL in the share text points to the Pages URL.
**Test expectation:** none, because this is configuration only. Check it by opening the live URL.
**Verification:** The live URL loads puzzle #1 on 2026-12-09 on desktop and phone, and the share link works.

## Sequencing for launch tomorrow
| Order | Code track | Content track |
|---|---|---|
| 1 | Unit 1 core logic | Claude drafts about 36 facts |
| 2 | Unit 2 map (after the download is approved) | **Owner reviews the facts** |
| 3 | Unit 4 saving | Unit 3 validator + schedule |
| 4 | Unit 5 UI with sample facts → switch to real facts | — |
| 5 | Unit 6 deploy | — |

## System-Wide Impact
- **State lifecycle:** progress is saved after each guess, so a reload can't undo a guess or the level lock. The storage key has a version so future changes can migrate it.
- **Unchanged invariants:** a day already scheduled never changes, so share results stay consistent. Puzzle # is tied to the launch date for good.
- **Integration coverage:** projection constants are shared between Python (map build) and JS (click → lat/lon). If they drift, every score is wrong. The Unit 2 test and the Unit 5 Itasca scenario catch this.

## Risks & Dependencies
| Risk | Mitigation |
|---|---|
| Fact review isn't done in time | Draft extras. Launch is possible with only puzzle #1 approved; the rest can follow before each day. |
| Census download not approved or unavailable | Ask early. A fallback is an official MN Geospatial Commons county layer, also with approval. |
| A wrong fact or coordinate goes live | The validator checks the bounding box. The owner's review checklist checks coordinates on a map. A fact can be fixed after launch without changing the schedule. |
| Players see future answers in the public repo | Accepted in the origin doc for a casual game. |
| Personal project in a work OneDrive folder pushed to a personal GitHub | Owner's call. Nothing work-related is in this repo. |
| GitHub Pages cache delays a hotfix | Minor. Pages updates within minutes. |

## Documentation / Operational Notes
- `MN_TRIVIA.md`: add the local run command (Python web server), the "add a fact batch" steps (draft → review → validate → build schedule → push), and the live URL.
- Ongoing: run the schedule builder whenever approved facts are fewer than about 2 weeks ahead of today.

## Sources & References
- **Origin document:** [docs/brainstorms/mn-trivia-requirements.md](../brainstorms/mn-trivia-requirements.md)
- Fact format: [content/facts/README.md](../../content/facts/README.md)
- US Census Cartographic Boundary Files (county and state, 1:20M, KML)
