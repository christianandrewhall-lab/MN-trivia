import { addDays } from './core/daily.js';
import { CLUES_PER_PUZZLE } from './core/scoring.js';

const STORAGE_KEY = 'mntrivia:v1';

const emptyState = () => ({
  version: 1,
  settings: { cities: false, landmarks: false },
  puzzles: {}, // date -> { playedOn, guesses: [{ lat, lon, miles, points, level }] }
});

function browserStorage() {
  try {
    const probe = '__mntrivia_probe__';
    window.localStorage.setItem(probe, probe);
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null; // private mode or blocked: play still works, nothing persists
  }
}

export function createStore(backend = browserStorage()) {
  let state = emptyState();
  if (backend) {
    try {
      const saved = JSON.parse(backend.getItem(STORAGE_KEY));
      if (saved?.version === 1) state = { ...emptyState(), ...saved };
    } catch {
      state = emptyState(); // corrupt data: start fresh rather than crash
    }
  }

  const persist = () => {
    if (!backend) return;
    try { backend.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* quota/blocked */ }
  };

  return {
    persistent: Boolean(backend),

    getSettings: () => ({ ...state.settings }),
    setSettings(settings) { state.settings = { ...state.settings, ...settings }; persist(); },

    getPuzzle: (date) => state.puzzles[date] ?? null,
    isComplete: (date) => (state.puzzles[date]?.guesses.length ?? 0) >= CLUES_PER_PUZZLE,

    // Each guess carries its own level (labels showing when it was confirmed).
    saveGuess(date, guess, playedOn) {
      const puzzle = state.puzzles[date] ?? { playedOn, guesses: [] };
      if (puzzle.guesses.length >= CLUES_PER_PUZZLE) return puzzle;
      puzzle.guesses.push(guess);
      state.puzzles[date] = puzzle;
      persist();
      return puzzle;
    },

    stats(todayString) {
      return computeStats(state.puzzles, todayString);
    },
  };
}

export function computeStats(puzzles, todayString) {
  const complete = Object.entries(puzzles).filter(([, p]) => p.guesses.length >= CLUES_PER_PUZZLE);

  const totals = complete.map(([, p]) => p.guesses.reduce((sum, g) => sum + g.points, 0));
  const averageScore = totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : null;
  const bestScore = totals.length ? Math.max(...totals) : null;

  // Streaks only count puzzles finished on their own day (archive plays don't).
  const onTimeDates = new Set(complete.filter(([date, p]) => p.playedOn === date).map(([date]) => date));
  const sorted = [...onTimeDates].sort();
  let bestStreak = 0;
  let run = 0;
  sorted.forEach((date, i) => {
    run = i > 0 && addDays(sorted[i - 1], 1) === date ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
  });

  // Current streak survives until today's puzzle is missed, so start from yesterday if today isn't done.
  let cursor = onTimeDates.has(todayString) ? todayString : addDays(todayString, -1);
  let currentStreak = 0;
  while (onTimeDates.has(cursor)) { currentStreak += 1; cursor = addDays(cursor, -1); }

  return { played: complete.length, currentStreak, bestStreak, averageScore, bestScore };
}
