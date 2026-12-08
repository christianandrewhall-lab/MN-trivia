export const LAUNCH_DATE = '2026-12-09';
export const TIME_ZONE = 'America/Chicago';
const MS_PER_DAY = 86_400_000;

// "Today" is the calendar date in Minnesota, regardless of the player's time zone.
export function centralDateString(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

const dateToUtcMs = (dateString) => {
  const [year, month, day] = dateString.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
};

export function puzzleNumberFor(dateString) {
  const number = Math.round((dateToUtcMs(dateString) - dateToUtcMs(LAUNCH_DATE)) / MS_PER_DAY) + 1;
  return number >= 1 ? number : null;
}

export function dateForPuzzle(puzzleNumber) {
  return new Date(dateToUtcMs(LAUNCH_DATE) + (puzzleNumber - 1) * MS_PER_DAY).toISOString().slice(0, 10);
}

// Scheduled dates the player may open: launch through today, newest first.
export function playableDates(schedule, todayString) {
  return Object.keys(schedule.days)
    .filter((date) => date >= LAUNCH_DATE && date <= todayString)
    .sort()
    .reverse();
}

export function addDays(dateString, days) {
  return new Date(dateToUtcMs(dateString) + days * MS_PER_DAY).toISOString().slice(0, 10);
}
