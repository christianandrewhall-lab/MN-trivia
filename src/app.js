import { milesBetween } from './core/geo.js';
import { LEVELS, CLUES_PER_PUZZLE, PUZZLE_MAX, levelFromLabels, pointsFor, squareFor, shareText } from './core/scoring.js';
import { LAUNCH_DATE, centralDateString, puzzleNumberFor, playableDates } from './core/daily.js';
import { createStore } from './storage.js';
import { createMap } from './map.js';

// ?dev uses the uncommitted draft schedule and allows ?date=YYYY-MM-DD to fake "today".
const params = new URLSearchParams(location.search);
const devMode = params.has('dev');
const today = (devMode && params.get('date')) || centralDateString();
const shareUrl = `${location.origin}${location.pathname}`;

const store = createStore();
const card = document.getElementById('card');
const toggles = {
  cities: document.getElementById('toggle-cities'),
  landmarks: document.getElementById('toggle-landmarks'),
};

let factsById;
let schedule;
let map;
const session = { date: null, pendingGuess: null, revealed: false };

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (key === 'onclick') node.addEventListener('click', value);
    else if (key === 'className') node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

const formatNumber = (n) => n.toLocaleString('en-US');
const formatDate = (dateString) =>
  new Date(`${dateString}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

async function loadJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

// --- level & labels -------------------------------------------------------

// Labels can change before every guess; the labels showing at Confirm set that clue's max.
function currentLevel() {
  return levelFromLabels(store.getSettings());
}

// Older saved games stored one level per puzzle instead of per guess.
const guessLevel = (guess, puzzle) => guess.level ?? puzzle.level ?? 'hard';

// Toggles freeze only while a clue's answer is shown or the puzzle is finished.
const labelsLocked = () => session.revealed || !session.date || store.isComplete(session.date);

function renderLabelControls() {
  const locked = labelsLocked();
  const settings = store.getSettings();
  toggles.cities.checked = settings.cities;
  toggles.landmarks.checked = settings.landmarks;
  toggles.cities.disabled = locked;
  toggles.landmarks.disabled = locked;
  document.getElementById('lock-note').hidden = !session.revealed || store.isComplete(session.date);
  map.setLabels(settings);
  const levelKey = currentLevel();
  document.getElementById('level-badge').textContent =
    `${LEVELS[levelKey].name} · this clue max ${formatNumber(LEVELS[levelKey].maxPerClue)}`;
}

for (const [key, input] of Object.entries(toggles)) {
  input.addEventListener('change', () => {
    if (labelsLocked()) return;
    store.setSettings({ [key]: input.checked });
    renderLabelControls();
  });
}

// --- puzzle flow ----------------------------------------------------------

function cluesFor(date) {
  return schedule.days[date].map((id) => factsById[id]);
}

function progressDots(doneCount) {
  return el('div', { className: 'progress-dots', 'aria-label': `Clue ${doneCount + 1} of ${CLUES_PER_PUZZLE}` },
    ...Array.from({ length: CLUES_PER_PUZZLE }, (_, i) =>
      el('span', { className: i < doneCount ? 'done' : i === doneCount ? 'current' : '' })));
}

function openPuzzle(date) {
  session.date = date;
  session.pendingGuess = null;
  session.revealed = false;
  document.getElementById('puzzle-meta').textContent = `#${puzzleNumberFor(date)} · ${formatDate(date)}`;
  renderLabelControls();
  if (store.isComplete(date)) renderSummary();
  else renderClue();
}

function renderClue() {
  const guesses = store.getPuzzle(session.date)?.guesses ?? [];
  const fact = cluesFor(session.date)[guesses.length];
  renderLabelControls();
  map.clearMarks();
  map.setInteractive(true);
  if (session.pendingGuess) map.showGuess(session.pendingGuess);
  const confirm = el('button', { onclick: confirmGuess, disabled: '' }, 'Confirm guess');
  card.replaceChildren(
    progressDots(guesses.length),
    el('h2', {}, `Clue ${guesses.length + 1} of ${CLUES_PER_PUZZLE}`),
    el('p', { className: 'clue' }, fact.clue),
    el('p', { className: 'hint' }, 'Tap the map to drop your pin. Tap again to move it.'),
    el('div', { className: 'actions' }, confirm),
  );
}

function onMapPick(latLon) {
  if (session.revealed || store.isComplete(session.date)) return;
  session.pendingGuess = latLon;
  map.showGuess(latLon);
  card.querySelector('button')?.removeAttribute('disabled');
}

function confirmGuess() {
  if (!session.pendingGuess) return;
  const levelKey = currentLevel();
  const guesses = store.getPuzzle(session.date)?.guesses ?? [];
  const fact = cluesFor(session.date)[guesses.length];
  const miles = milesBetween(session.pendingGuess, fact);
  const points = pointsFor(miles, levelKey);
  store.saveGuess(session.date, { ...session.pendingGuess, miles, points, level: levelKey }, today);
  session.pendingGuess = null;
  session.revealed = true;
  renderLabelControls(); // frozen until the next clue
  renderReveal(fact, miles, points, levelKey);
}

function renderReveal(fact, miles, points, levelKey) {
  const guesses = store.getPuzzle(session.date).guesses;
  const last = guesses[guesses.length - 1];
  map.setInteractive(false);
  map.showResults([{ guess: last, answer: fact }]);
  const isFinal = guesses.length >= CLUES_PER_PUZZLE;
  const next = () => { session.revealed = false; isFinal ? renderSummary() : renderClue(); };
  card.replaceChildren(
    progressDots(guesses.length),
    el('h2', {}, fact.clue),
    el('p', { className: 'answer' }, fact.answer),
    el('div', { className: 'result-line' },
      el('span', {}, `${formatNumber(Math.round(miles))} mi away`),
      el('span', {}, `${squareFor(points)} ${formatNumber(points)} / ${formatNumber(LEVELS[levelKey].maxPerClue)}`
        + (levelKey === 'hard' ? '' : ` (${LEVELS[levelKey].name})`))),
    el('p', { className: 'explanation' }, fact.explanation, ' ',
      el('a', { href: fact.source, target: '_blank', rel: 'noopener' }, 'Source')),
    el('div', { className: 'actions' }, el('button', { onclick: next }, isFinal ? 'See results' : 'Next clue')),
  );
}

function renderSummary() {
  const puzzle = store.getPuzzle(session.date);
  const facts = cluesFor(session.date);
  const clueResults = puzzle.guesses.map((g) => ({ points: g.points, level: guessLevel(g, puzzle) }));
  const cluePoints = clueResults.map((r) => r.points);
  const total = cluePoints.reduce((a, b) => a + b, 0);
  const text = shareText({ puzzleNumber: puzzleNumberFor(session.date), clueResults, url: shareUrl });
  renderLabelControls();

  map.setInteractive(false);
  map.showResults(puzzle.guesses.map((guess, i) => ({ guess, answer: facts[i], answerName: String(i + 1) })));

  const shareStatus = el('p', { className: 'hint' });
  const share = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); shareStatus.textContent = 'Copied! Paste it anywhere.'; }
    } catch {
      shareStatus.replaceChildren(el('textarea', { rows: 4, cols: 30, readonly: '' }, text));
    }
  };

  card.replaceChildren(
    el('h2', {}, `#${puzzleNumberFor(session.date)} · Final score`),
    el('p', { className: 'total' }, `${formatNumber(total)} / ${formatNumber(PUZZLE_MAX)}`),
    el('p', { className: 'squares' }, cluePoints.map((p) => squareFor(p)).join('')),
    el('ol', { className: 'summary' }, ...facts.map((fact, i) =>
      el('li', {},
        el('span', {}, `${i + 1}. ${fact.answer}`),
        el('span', {}, `${formatNumber(Math.round(puzzle.guesses[i].miles))} mi · ${formatNumber(cluePoints[i])}`
          + (clueResults[i].level === 'hard' ? '' : ` · ${LEVELS[clueResults[i].level].name}`))))),
    el('div', { className: 'actions' },
      el('button', { onclick: share }, 'Share result'),
      el('button', { className: 'secondary', onclick: () => openDialog('archive-dialog') }, 'Play past days')),
    shareStatus,
  );
}

function renderNoPuzzle(message) {
  document.getElementById('puzzle-meta').textContent = formatDate(today);
  map.setInteractive(false);
  card.replaceChildren(el('h2', {}, 'No puzzle right now'), el('p', { className: 'clue' }, message));
}

// --- dialogs ----------------------------------------------------------------

function renderStats() {
  const stats = store.stats(today);
  const scoreOrDash = (score) => (score === null ? '—' : formatNumber(score));
  document.getElementById('stats-body').replaceChildren(
    el('div', { className: 'stat-grid' },
      el('div', {}, el('b', {}, String(stats.played)), 'Played'),
      el('div', {}, el('b', {}, String(stats.currentStreak)), 'Streak'),
      el('div', {}, el('b', {}, String(stats.bestStreak)), 'Best streak')),
    el('table', {},
      el('tr', {}, el('th', {}, 'Average score'), el('td', {}, `${scoreOrDash(stats.averageScore)} / ${formatNumber(PUZZLE_MAX)}`)),
      el('tr', {}, el('th', {}, 'Best score'), el('td', {}, `${scoreOrDash(stats.bestScore)} / ${formatNumber(PUZZLE_MAX)}`))),
    el('p', { className: 'hint' }, 'Streaks count puzzles finished on their own day.'),
  );
}

function renderArchive() {
  const dates = playableDates(schedule, today);
  const items = dates.map((date) => {
    const puzzle = store.getPuzzle(date);
    const status = !puzzle ? 'Not played'
      : store.isComplete(date)
        ? `${formatNumber(puzzle.guesses.reduce((s, g) => s + g.points, 0))} / ${formatNumber(PUZZLE_MAX)}`
        : 'In progress';
    return el('li', {}, el('button', {
      onclick: () => { document.getElementById('archive-dialog').close(); openPuzzle(date); },
    }, el('span', {}, `#${puzzleNumberFor(date)} · ${formatDate(date)}`), el('span', {}, status)));
  });
  document.getElementById('archive-list').replaceChildren(
    ...(items.length ? items : [el('li', {}, 'No puzzles yet.')]));
}

function openDialog(id) {
  if (id === 'stats-dialog') renderStats();
  if (id === 'archive-dialog') renderArchive();
  document.getElementById(id).showModal();
}

document.querySelectorAll('[data-open]').forEach((button) =>
  button.addEventListener('click', () => openDialog(button.dataset.open)));

// --- theme --------------------------------------------------------------------

const THEMES = [
  { key: 'old-map', name: 'Old Map', icon: '🧭' },
  { key: 'northwoods', name: 'Northwoods Night', icon: '🏀' },
];
const themeButton = document.getElementById('theme-toggle');

function applyTheme(key) {
  const index = Math.max(0, THEMES.findIndex((theme) => theme.key === key));
  const next = THEMES[(index + 1) % THEMES.length];
  document.documentElement.dataset.theme = THEMES[index].key;
  themeButton.textContent = next.icon;
  themeButton.title = `Switch to ${next.name} theme`;
  themeButton.setAttribute('aria-label', themeButton.title);
}

themeButton.addEventListener('click', () => {
  const current = document.documentElement.dataset.theme ?? THEMES[0].key;
  const next = THEMES[(THEMES.findIndex((theme) => theme.key === current) + 1) % THEMES.length];
  store.setSettings({ theme: next.key });
  applyTheme(next.key);
});
applyTheme(store.getSettings().theme);

// --- start ------------------------------------------------------------------

async function start() {
  try {
    const scheduleFile = devMode ? 'content/schedule.dev.json' : 'content/schedule.json';
    const [facts, scheduleData, mapData, labels] = await Promise.all([
      loadJson('content/facts/facts.json'), loadJson(scheduleFile),
      loadJson('public/map/mn-map.json'), loadJson('public/map/labels.json'),
    ]);
    factsById = Object.fromEntries(facts.map((f) => [f.id, f]));
    schedule = scheduleData;
    map = createMap(document.getElementById('map'), mapData, labels, onMapPick);
  } catch (error) {
    card.replaceChildren(el('h2', {}, 'Something went wrong'),
      el('p', {}, "The game data didn't load. Please refresh the page."), el('p', { className: 'hint' }, String(error)));
    return;
  }

  document.getElementById('storage-warning').hidden = store.persistent;
  if (!store.getSettings().seenHelp) {
    store.setSettings({ seenHelp: true });
    openDialog('help-dialog');
  }

  if (schedule.days[today] && today >= LAUNCH_DATE) {
    openPuzzle(today);
  } else if (today < LAUNCH_DATE) {
    renderNoPuzzle(`The first puzzle comes out ${formatDate(LAUNCH_DATE)}. See you then!`);
  } else {
    renderNoPuzzle(playableDates(schedule, today).length
      ? "Today's puzzle isn't ready yet. Try a past day from the Archive."
      : 'Check back soon!');
  }
}

start();
