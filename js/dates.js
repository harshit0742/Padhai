/* ---------- dates: local calendar dates as 'YYYY-MM-DD' strings ---------- */
// Pure helpers with no DOM access. Every date in Padhai is a local date string.
// Never use new Date().toISOString().slice(0, 10): that is a UTC date, which in
// India gives yesterday's date before 5:30 am.

const pad = number => String(number).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A Date (in local time) as 'YYYY-MM-DD'. */
export const ymd = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Today's local date as 'YYYY-MM-DD'. Pass `now` in tests. */
export const today = (now = new Date()) => ymd(now);

/** 'YYYY-MM-DD' to a Date at local midnight. */
export const parseYmd = text => {
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/** Move a date string by a number of days (negative goes back). */
export const addDays = (text, days) => {
  const date = parseYmd(text);
  date.setDate(date.getDate() + days);
  return ymd(date);
};

/** The Monday of the week that contains this date. */
export const weekStart = text => {
  const date = parseYmd(text);
  const daysSinceMonday = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - daysSinceMonday);
  return ymd(date);
};

/** A friendly label: 'Today', 'Tomorrow', 'Yesterday', or 'Sat, 19 Dec' (plus the year if it differs). */
export const nice = (text, now = new Date()) => {
  const current = today(now);
  if (text === current) return 'Today';
  if (text === addDays(current, 1)) return 'Tomorrow';
  if (text === addDays(current, -1)) return 'Yesterday';
  const date = parseYmd(text);
  const label = `${DAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? label : `${label} ${date.getFullYear()}`;
};

/** A short date for chart axes and tables, like '28 Aug' (with the year if it isn't this year). */
export const shortDate = (text, now = new Date()) => {
  const date = parseYmd(text);
  const label = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? label : `${label} ${date.getFullYear()}`;
};

/** Whole days from one date string to another (negative if `to` is earlier). Safe across clock changes. */
export const daysBetween = (from, to) => Math.round((parseYmd(to) - parseYmd(from)) / 86400000);

/** A countdown for an exam card: 'Today', 'Tomorrow', 'In 5 days', or '3 days ago'. */
export const countdown = (date, current) => {
  const days = daysBetween(current, date);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
};
