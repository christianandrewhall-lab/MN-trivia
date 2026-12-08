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

export function squareFor(points, levelKey) {
  const share = points / LEVELS[levelKey].maxPerClue;
  if (share >= 0.8) return '🟩';
  if (share >= 0.5) return '🟨';
  if (share >= 0.2) return '🟧';
  return '🟥';
}

export function maxTotal(levelKey) {
  return LEVELS[levelKey].maxPerClue * CLUES_PER_PUZZLE;
}

// Never includes answers: only number, level, score and squares.
export function shareText({ puzzleNumber, levelKey, cluePoints, url }) {
  const total = cluePoints.reduce((sum, points) => sum + points, 0);
  const squares = cluePoints.map((points) => squareFor(points, levelKey)).join('');
  const format = (n) => n.toLocaleString('en-US');
  return [
    `Ten Thousand Clues #${puzzleNumber} (${LEVELS[levelKey].name}) ${format(total)}/${format(maxTotal(levelKey))}`,
    squares,
    url,
  ].filter(Boolean).join('\n');
}
