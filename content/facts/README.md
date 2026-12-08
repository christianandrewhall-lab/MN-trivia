# Fact Bank

Claude writes draft facts. The owner reviews them. Only `"status": "approved"` facts can be scheduled into a daily puzzle.

## Fact format
| Field | Type | Notes |
|---|---|---|
| `id` | string | Stable and never reused, e.g. `geo-0001` |
| `clue` | string | Text shown to the player. Must not name the answer. |
| `answer` | string | Place name shown after the guess |
| `lat`, `lon` | number | WGS84 decimal degrees. For areas, a representative point. |
| `category` | string | geography, history, sports, culture, nature, food, industry, people |
| `explanation` | string | 1–2 sentences shown after the guess |
| `source` | string | URL used to check the fact |
| `status` | string | `draft`, `approved` or `rejected` |

## Review checklist
- Is the fact true? Check the source link.
- Do the coordinates match the answer? Check on a map.
- Does the clue give away the answer?
- Is the clue fair without labels on Hard?

`facts.sample.json` holds format examples only (status `draft`, coordinates not checked yet).
