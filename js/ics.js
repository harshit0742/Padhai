/* ---------- ics: write calendar files (.ics) ---------- */
// Pure, no DOM. Reading .ics files comes in Phase 4 with the timetable.
import { addDays } from './dates.js';

const LINE_LIMIT = 75;

/** Escape text for an .ics field: backslash, semicolon, comma and line breaks. */
export const escapeText = value =>
  String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

/** Fold a line to at most 75 bytes, continuing with a space, as the .ics standard asks. */
export const foldLine = line => {
  const encoder = new TextEncoder();
  const parts = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length ? LINE_LIMIT - 1 : LINE_LIMIT;
    if (encoder.encode(current + char).length > limit) {
      parts.push(current);
      current = char;
    } else current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
};

const compactDate = date => date.replaceAll('-', '');
const stamp = now => now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/**
 * Write all-day events as an .ics file.
 * events: [{ uid, title, date: 'YYYY-MM-DD', description?, alarms?: ['-P2D', '-PT6H'] }]
 * Alarms count from the start of the day, so -PT6H is 6 pm the evening before.
 */
export const writeIcs = (events, { now = new Date(), name = 'Padhai' } = {}) => {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Padhai//Padhai v2//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapeText(name)}`];
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(event.uid)}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${compactDate(event.date)}`,
      `DTEND;VALUE=DATE:${compactDate(addDays(event.date, 1))}`,
      `SUMMARY:${escapeText(event.title)}`,
    );
    if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
    for (const trigger of event.alarms ?? []) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(event.title)}`, `TRIGGER:${trigger}`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
};

/** Exams and starred tasks from today on, as events with alarms 2 days and 6 hours before. */
export const examEvents = (state, today) =>
  (state.tasks ?? [])
    .filter(task => !task.done && task.scope === 'day' && task.date >= today && (task.kind === 'exam' || task.star > 0))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(task => {
      const subject = (state.subjects ?? []).find(item => item.id === task.subjectId);
      return {
        uid: `${task.id}@padhai`,
        title: task.kind === 'exam' ? `Exam: ${task.title}` : task.title,
        date: task.date,
        description: subject ? subject.name : '',
        alarms: ['-P2D', '-PT6H'],
      };
    });
