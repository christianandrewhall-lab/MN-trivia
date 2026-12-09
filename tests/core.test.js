import { PROJECTION, project, unproject, milesBetween } from '../src/core/geo.js';
import { levelFromLabels, pointsFor, squareFor, shareText, PUZZLE_MAX } from '../src/core/scoring.js';
import { centralDateString, puzzleNumberFor, dateForPuzzle, playableDates } from '../src/core/daily.js';
import { createStore, computeStats } from '../src/storage.js';

const results = [];
const test = (name, fn) => {
  try { fn(); results.push({ name, ok: true }); }
  catch (error) { results.push({ name, ok: false, error: error.message }); }
};
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const near = (actual, expected, tolerance, label) =>
  assert(Math.abs(actual - expected) <= tolerance, `${label}: expected ${expected}±${tolerance}, got ${actual}`);

// --- geo ---
test('project → unproject round-trips', () => {
  for (const point of [{ lat: 47.2394, lon: -95.2075 }, { lat: 43.6694, lon: -92.9747 }, { lat: 47.9625, lon: -89.6847 }]) {
    const back = unproject(project(point));
    near(back.lat, point.lat, 1e-4, 'lat');
    near(back.lon, point.lon, 1e-4, 'lon');
  }
});
test('Minneapolis → Duluth ≈ 137 miles', () => {
  near(milesBetween({ lat: 44.9778, lon: -93.2650 }, { lat: 46.7867, lon: -92.1005 }), 137, 3, 'miles');
});
test('distance to self is 0', () => {
  assert(milesBetween({ lat: 45, lon: -94 }, { lat: 45, lon: -94 }) === 0, 'not zero');
});

// --- scoring ---
test('full points within 5 miles, per level max', () => {
  assert(pointsFor(0, 'hard') === 1000, 'hard 0');
  assert(pointsFor(5, 'hard') === 1000, 'hard 5');
  assert(pointsFor(0, 'medium') === 800, 'medium 0');
  assert(pointsFor(0, 'easy') === 600, 'easy 0');
});
test('50 miles ≈ 55% of max; 500 miles never negative', () => {
  near(pointsFor(50, 'hard'), 549, 5, 'hard 50');
  assert(pointsFor(500, 'hard') >= 0, 'negative');
  assert(pointsFor(100, 'hard') < pointsFor(50, 'hard'), 'not decreasing');
});
test('labels set level: cities→easy, landmarks→medium, none→hard', () => {
  assert(levelFromLabels({ cities: true, landmarks: false }) === 'easy', 'cities only');
  assert(levelFromLabels({ cities: true, landmarks: true }) === 'easy', 'both');
  assert(levelFromLabels({ cities: false, landmarks: true }) === 'medium', 'landmarks');
  assert(levelFromLabels({ cities: false, landmarks: false }) === 'hard', 'none');
});
test('square thresholds at 80/50/20%', () => {
  assert(squareFor(800) === '🟩', '80%');
  assert(squareFor(799) === '🟨', '79.9%');
  assert(squareFor(500) === '🟨', '50%');
  assert(squareFor(200) === '🟧', '20%');
  assert(squareFor(199) === '🟥', '19.9%');
  assert(squareFor(600) === '🟨', 'perfect Easy clue (600) is only yellow vs the Hard max');
});
test('share text: number, score/5,000, squares, label count, no answers', () => {
  const clueResults = [[1000, 'hard'], [600, 'easy'], [100, 'hard'], [900, 'hard'], [850, 'medium']]
    .map(([points, level]) => ({ points, level }));
  const text = shareText({ puzzleNumber: 3, clueResults, url: 'https://x.test' });
  assert(text.startsWith('10,000 Clues #3 3,450/5,000 · labels on 2'), text);
  const clean = shareText({ puzzleNumber: 1, clueResults: clueResults.map((r) => ({ ...r, level: 'hard' })) });
  assert(!clean.includes('labels'), 'no-label puzzle should not mention labels');
  assert(text.includes('🟩🟨🟥🟩🟩'), text);
  assert(!/Itasca|Duluth/.test(text), 'answer leaked');
  assert(PUZZLE_MAX === 5000, 'puzzle max');
});

// --- daily ---
test('Dec 9 23:30 Central (05:30 UTC Dec 10) is puzzle #1', () => {
  const date = centralDateString(new Date('2026-12-10T05:30:00Z'));
  assert(date === '2026-12-09', date);
  assert(puzzleNumberFor(date) === 1, 'not #1');
});
test('before launch has no puzzle number; dateForPuzzle inverts', () => {
  assert(puzzleNumberFor('2026-12-08') === null, 'pre-launch');
  assert(puzzleNumberFor('2026-12-14') === 6, '#6');
  assert(dateForPuzzle(6) === '2026-12-14', 'date for #6');
  assert(puzzleNumberFor('2027-01-01') === 24, 'across year');
});
test('playable dates: scheduled, launch..today, newest first', () => {
  const schedule = { days: { '2026-12-09': [], '2026-12-10': [], '2026-12-11': [] } };
  assert(playableDates(schedule, '2026-12-10').join() === '2026-12-10,2026-12-09', 'mid');
  assert(playableDates(schedule, '2026-12-30').length === 3, 'after schedule ends');
  assert(playableDates(schedule, '2026-12-08').length === 0, 'pre-launch');
});

// --- storage ---
const memoryBackend = () => {
  const data = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
};
const guess = (points, level = 'hard') => ({ lat: 45, lon: -94, miles: 1, points, level });

test('progress resumes after reload; each guess keeps its own level', () => {
  const backend = memoryBackend();
  const store = createStore(backend);
  store.saveGuess('2026-12-11', guess(900, 'hard'), '2026-12-11');
  store.saveGuess('2026-12-11', guess(500, 'easy'), '2026-12-11');
  const reloaded = createStore(backend).getPuzzle('2026-12-11');
  assert(reloaded.guesses.length === 2, 'guesses');
  assert(reloaded.guesses[0].level === 'hard' && reloaded.guesses[1].level === 'easy', 'per-guess levels lost');
});
test('completed puzzle cannot take more guesses', () => {
  const store = createStore(memoryBackend());
  for (let i = 0; i < 6; i++) store.saveGuess('2026-12-09', guess(100), '2026-12-09');
  assert(store.getPuzzle('2026-12-09').guesses.length === 5, 'extra guess saved');
  assert(store.isComplete('2026-12-09'), 'not complete');
});
test('streaks count same-day plays only; best streak kept', () => {
  const done = (date, playedOn, points = 500) => ({ playedOn, guesses: [1, 2, 3, 4, 5].map(() => guess(points)) });
  const puzzles = {
    '2026-12-09': done('2026-12-09', '2026-12-09'),
    '2026-12-10': done('2026-12-10', '2026-12-10'),
    '2026-12-11': done('2026-12-11', '2026-12-11'),
    '2026-12-13': done('2026-12-13', '2026-12-13'),
    '2026-12-12': done('2026-12-12', '2026-12-14'), // archive play: no streak credit
    '2026-12-14': done('2026-12-14', '2026-12-14', 800),
  };
  const stats = computeStats(puzzles, '2026-12-14');
  assert(stats.played === 6, `played ${stats.played}`);
  assert(stats.bestStreak === 3, `best ${stats.bestStreak}`);
  assert(stats.currentStreak === 2, `current ${stats.currentStreak}`);
  assert(stats.averageScore === 2750, `average ${stats.averageScore}`);
  assert(stats.bestScore === 4000, `best ${stats.bestScore}`);
  assert(computeStats({}, '2026-12-14').averageScore === null, 'no games should be null');
  assert(computeStats(puzzles, '2026-12-15').currentStreak === 2, 'streak should survive until today is missed');
  assert(computeStats(puzzles, '2026-12-16').currentStreak === 0, 'streak should reset');
});
test('blocked or corrupt storage does not crash', () => {
  const store = createStore(null);
  assert(store.persistent === false, 'should report non-persistent');
  store.saveGuess('2026-12-09', guess(1), '2026-12-09');
  const corrupt = memoryBackend();
  corrupt.setItem('mntrivia:v1', '{not json');
  assert(createStore(corrupt).getPuzzle('2026-12-09') === null, 'corrupt not reset');
});

// --- map data shares projection constants with geo.js ---
const mapCheck = fetch('../public/map/mn-map.json').then((r) => r.json()).then((map) => {
  test('mn-map.json projection matches geo.js', () => {
    for (const key of Object.keys(PROJECTION)) near(map.projection[key], PROJECTION[key], 1e-9, key);
  });
  test('map has 87 counties', () => assert(map.counties.length === 87, `${map.counties.length}`));
}).catch((error) => test('mn-map.json loads', () => { throw error; }));

export const done = mapCheck.then(() => results);
