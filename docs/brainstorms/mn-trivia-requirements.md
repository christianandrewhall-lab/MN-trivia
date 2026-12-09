---
date: 2026-12-08
topic: mn-trivia
---

# MN Trivia — Daily Minnesota Map Guessing Game

## Problem Frame
A free, browser-based daily puzzle about Minnesota. Each day, players get 5 clues about Minnesota facts and click where on a Minnesota map each one is. Scores depend on how close the click is. Inspired by map-guessing games like Factmap.world, but only about Minnesota and with its own name, look and content. Players are casual, like Wordle players: friends and family who play once a day and share their scores.

## Requirements

**Daily Puzzle**
- R1. Each calendar day (US Central Time) has one puzzle of 5 clues. Every player gets the same clues on the same day.
- R2. Puzzle #1 is the launch date, 2026-12-09. Puzzle numbers count up from there.
- R3. A player can open any past day's puzzle from an archive. Future days are never available.
- R4. Each day's puzzle can be played once. The result is saved and shown again if the player comes back.

**Gameplay**
- R5. Each clue shows short text, such as "The Mississippi River starts here." The player clicks one spot on a Minnesota map and confirms the guess.
- R6. After each guess, the game shows the correct spot, a line from the guess to the answer, the distance in miles, points earned, a 1–2 sentence explanation, and a source link.
- R7. Points per clue go down as distance goes up. A perfect guess gives the maximum points for the player's level (R11). The total is the sum of 5 clues.
- R8. The end screen shows the total score, a summary of each clue, and a Share button. Share copies a text/emoji result with the puzzle #, difficulty and score, but never the answers.

**Map & Difficulty**
- R9. The map shows Minnesota only, with state and county outlines. It shows no place names unless the label settings turn them on, so the map never gives away answers.
- R10. Label toggles: **City names** on/off and **Major landmarks** (big lakes, rivers, state parks) on/off.
- R11. Labels set the level **for each clue**. There is no separate picker. **Hard** = no labels (max 1,000 for that clue). **Medium** = landmarks only (800). **Easy** = city names on (600). The puzzle total is always out of 5,000.
- R11a. The player can change labels before any guess. The labels showing when they press Confirm set that clue's max. Labels are frozen only while an answer is shown. *(Changed 2026-12-09: it used to lock at the first guess.)*
- R12. The results show which clues used labels. The share text says how many (e.g. "· labels on 2"), and its squares are measured against 1,000, so a labeled clue can't earn a green square.

**Player Data**
- R13. No accounts. Results, streak (days in a row played), and settings are saved in the browser.
- R14. Stats screen: games played, current streak, best streak, average score and best score.

**Content (Fact Bank)**
- R15. Each fact has: clue text, answer name, coordinates, category (geography, history, sports, culture, nature, food, etc.), explanation, source URL and review status.
- R16. Claude writes draft facts in batches, and the owner reviews them. Only facts marked **approved** can appear in a daily puzzle.
- R17. Each daily puzzle mixes categories (no more than 2 clues from one category) and spreads answers around the state (not all in the Twin Cities).
- R18. A fact is never used in two different daily puzzles.

## Success Criteria
- A new player can finish a daily puzzle in about 3–5 minutes without instructions.
- At launch: 30 approved facts (6 days of puzzles). After launch, new batches keep approved facts ahead of today.
- With labels off, a player can't answer a clue just by reading the map.
- It runs on phones and desktop computers, and is hosted for free.

## Scope Boundaries
- No accounts, leaderboards or backend in v1.
- No themed days (like "Lakes Monday"). Maybe in v2.
- No practice mode with random clues. The archive of past days is the replay option.
- No areas as answers. Every answer is one point. For large areas (Boundary Waters, Iron Range), a representative point is used.
- The game does not copy Factmap.world's name, branding or visual design.

## Key Decisions
- **Map click guessing** (not multiple choice): the core of the game.
- **Daily format** over unlimited play: brings players back each day and makes scores shareable. The archive gives replay without spoiling future puzzles.
- **Unlabeled map by default on Hard**: a normal web map shows town names and gives answers away. Labels are a difficulty setting.
- **Labels set the level and the max points, same clues for everyone**: fewer settings, a fair penalty for using labels, and content stays at about 1,800 facts per year instead of about 5,500.
- **Per-clue labels (2026-12-09)**: a hint only costs points on the clue where it's used. Share squares use the Hard max, so labeled clues still look weaker than clean ones.
- **Claude drafts, owner reviews**: the only practical way to write ~5 facts a day. Reviewing is the main ongoing work.
- **Static hosting (GitHub Pages)**: no server and no cost. The daily puzzle is picked from the date in the browser.

## Dependencies / Assumptions
- Free public Minnesota boundary data (state, counties, major lakes and rivers) can be used for the map. Not verified yet.
- Since the site is static, players who look at the page source could see future answers. This is fine for a casual game.

## Outstanding Questions

### Resolve Before Planning
- None. (2026-12-08: labels set the level and max points; launch is 2026-12-09 with 30 facts.)

### Deferred to Planning
- [Affects R7][Technical] Scoring curve: how fast points drop with distance (the same curve for every level, scaled to that level's max).
- [Affects R9][Needs research] Where the map data comes from, and whether to use a drawn map (SVG) or a web map library.
- [Affects R1, R17, R18][Technical] How the daily schedule is made: a pre-built calendar file, or picked from the date in the browser.
- [Affects R16][Technical] The review process: file format and how facts are marked approved.

## Next Steps
-> /ce:plan (target: playable on GitHub Pages by 2026-12-09)
