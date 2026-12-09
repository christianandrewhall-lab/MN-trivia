export const LEVELS = Object.freeze({
  easy: { name: 'Easy', maxPerClue: 600 },
  medium: { name: 'Medium', maxPerClue: 800 },
  hard: { name: 'Hard', maxPerClue: 1000 },
});

export const CLUES_PER_PUZZLE = 5;
const FULL_POINTS_RADIUS_MILES = 5;
const DECAY_MILES = 75; // ~55% at 50 mi, ~28% at 100 mi

// City names are the bigger giveaway, so they alone drop the level to Easy.
export function levelFromLabels({ cities, landmarks }) {
  if (cities) return 'easy';
  if (landmarks) return 'medium';
  return 'hard';
}

export function pointsFor(distanceMiles, levelKey) {
  const max = LEVELS[levelKey].maxPerClue;
  if (distanceMiles <= FULL_POINTS_RADIUS_MILES) return max;
  return Math.round(max * Math.exp(-(distanceMiles - FULL_POINTS_RADIUS_MILES) / DECAY_MILES));
}

// Squares compare against the Hard max, so using labels on a clue shows as a weaker square.
export const PUZZLE_MAX = LEVELS.hard.maxPerClue * CLUES_PER_PUZZLE;

export function squareFor(points) {
  const share = points / LEVELS.hard.maxPerClue;
  if (share >= 0.8) return '🟩';
  if (share >= 0.5) return '🟨';
  if (share >= 0.2) return '🟧';
  return '🟥';
}

// Never includes answers: only number, score, squares and how many clues used labels.
export function shareText({ puzzleNumber, clueResults, url }) {
  const total = clueResults.reduce((sum, result) => sum + result.points, 0);
  const squares = clueResults.map((result) => squareFor(result.points)).join('');
  const labeledCount = clueResults.filter((result) => result.level !== 'hard').length;
  const format = (n) => n.toLocaleString('en-US');
  const labelNote = labeledCount ? ` · labels on ${labeledCount}` : '';
  return [
    `10,000 Clues #${puzzleNumber} ${format(total)}/${format(PUZZLE_MAX)}${labelNote}`,
    squares,
    url,
  ].filter(Boolean).join('\n');
}
