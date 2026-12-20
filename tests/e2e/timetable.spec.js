import { test, expect, seed, saved } from './fixtures.js';
import { exampleState } from '../../js/features/example.js';
import { readFileSync } from 'node:fs';

// Wednesday 16 December 2026 at 10 am
const NOW = new Date('2026-12-16T10:00:00');
const own = (extra = {}) => ({ ...exampleState(NOW), example: false, ...extra });
const dialogBox = page => page.locator('dialog[open]');
const toastWith = (page, text) => page.locator('.toast', { hasText: text });

const icsFile = (name, lines) => ({ name, mimeType: 'text/calendar', buffer: Buffer.from(`${['BEGIN:VCALENDAR', 'VERSION:2.0', ...lines, 'END:VCALENDAR'].join('\r\n')}\r\n`) });
const COLLEGE = icsFile('college.ics', [
  'BEGIN:VEVENT', 'UID:dsa-1', 'DTSTART:20260720T140000', 'DTEND:20260720T150000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TH', 'SUMMARY:Engineering Mechanics', 'LOCATION:Room 305', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:club', 'DTSTART:20260722T170000', 'DTEND:20260722T180000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Coding club <b>', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:hack', 'DTSTART:20261218T100000', 'DTEND:20261218T170000', 'SUMMARY:Hackathon', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:old', 'DTSTART:20250106T090000', 'RRULE:FREQ=WEEKLY;UNTIL=20250430T000000Z', 'SUMMARY:Last term', 'END:VEVENT',
]);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test('this week shows classes in time order, with tasks, exams and events', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#timetable');
  await expect(page.locator('h1')).toHaveText('Timetable');
  await expect(page.locator('#tt-week-label')).toHaveText('14–20 Dec 2026');
  const days = page.getByTestId('week-day');
  await expect(days).toHaveCount(7);
  const wednesday = days.nth(2);
  await expect(wednesday).toHaveClass(/is-today/);
  await expect(wednesday.locator('.tt-class .tt-title')).toHaveText(['Engineering Mechanics', 'Engineering Physics-I', 'Engineering Mathematics-I']);
  await expect(wednesday.locator('.tt-class .tt-time').first()).toHaveText('9 am–10 am');
  await expect(wednesday.locator('.tt-task')).toContainText(['Solve 10 problems on maxima and minima']);
  // The orientation talk tomorrow, the Mechanics exam on Saturday
  await expect(days.nth(3).locator('.tt-event')).toContainText('Department orientation talk');
  await expect(days.nth(5).locator('.tt-task')).toContainText('Exam');
  await expect(days.nth(6)).toContainText('Nothing on');

  await page.locator('#week-next').click();
  await expect(page.locator('#tt-week-label')).toHaveText('21–27 Dec 2026');
  await expect(page.locator('#week-next')).toBeFocused();
  await expect(days.nth(1).locator('.tt-event')).toContainText('Sports day');
  await page.locator('#week-next').click();
  await expect(page.locator('#tt-week-label')).toHaveText('28 Dec – 3 Jan 2027');
  await page.locator('#week-this').click();
  await expect(page.locator('#tt-week-label')).toHaveText('14–20 Dec 2026');

  // A task opens its edit dialog
  await wednesday.getByRole('button', { name: 'Solve 10 problems on maxima and minima' }).click();
  await expect(dialogBox(page).locator('h2')).toHaveText('Edit task');
});

test('add a class, see a clash warning, then edit and delete it with Undo', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#timetable');
  await page.locator('#tab-grid').click();
  await expect(page.locator('#tab-grid')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#add-class').click();
  const box = dialogBox(page);
  await expect(box.locator('h2')).toHaveText('Add class');

  // Something else needs a name, and the end must come after the start
  await box.getByLabel('Subject').selectOption({ label: 'Something else (type a name)' });
  await box.getByLabel('Day').selectOption('Tuesday');
  await box.getByLabel('Starts').fill('11:30');
  await box.getByLabel('Ends').fill('11:00');
  await box.getByRole('button', { name: 'Add class' }).click();
  await expect(box.locator('#class-name-error')).toHaveText('Pick a subject or type a name for the class.');
  await expect(box.locator('#class-end-error')).toHaveText('The class should end after it starts.');
  await box.getByLabel('Ends').fill('12:00');
  await expect(box.locator('#class-clash')).toContainText('This overlaps Basic Electrical Engineering (11:15 am)');

  await box.getByLabel('Class name').fill('Mentoring');
  await box.getByLabel('Starts').fill('16:00');
  await box.getByLabel('Ends').fill('17:00');
  await box.getByLabel('Room (optional)').fill('Staff room');
  await expect(box.locator('#class-clash')).toBeHidden();
  await box.getByRole('button', { name: 'Add class' }).click();
  await expect(box).toHaveCount(0);
  await expect(toastWith(page, 'Added Mentoring')).toBeVisible();
  const added = (await saved(page)).slots.at(-1);
  expect(added).toMatchObject({ day: 1, start: '16:00', end: '17:00', subjectId: null, name: 'Mentoring', room: 'Staff room' });

  const mentoring = page.getByRole('button', { name: /^Edit Mentoring/ }).filter({ visible: true });
  await mentoring.click();
  await expect(dialogBox(page).getByLabel('Class name')).toHaveValue('Mentoring');
  await dialogBox(page).getByLabel('Subject').selectOption({ label: 'Engineering Mechanics' });
  await dialogBox(page).getByRole('button', { name: 'Save' }).click();
  expect((await saved(page)).slots.find(slot => slot.id === added.id)).toMatchObject({ subjectId: 'ex-mech', name: '' });

  await page.getByRole('button', { name: /^Edit Engineering Mechanics, Tuesday/ }).filter({ visible: true }).click();
  await dialogBox(page).getByRole('button', { name: 'Delete class' }).click();
  expect((await saved(page)).slots.some(slot => slot.id === added.id)).toBe(false);
  await toastWith(page, 'Deleted Engineering Mechanics').getByRole('button', { name: 'Undo' }).click();
  expect((await saved(page)).slots.some(slot => slot.id === added.id)).toBe(true);
});

test('the weekly timetable is a table on wide screens and a list per day on phones', async ({ page }) => {
  await seed(page, own());
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/#timetable');
  await page.locator('#tab-grid').click();
  const table = page.locator('.tt-table');
  await expect(table).toBeVisible();
  await expect(table.locator('thead th')).toHaveText(['Starts', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  await expect(table.locator('tbody th')).toHaveText(['9 am', '10 am', '11:15 am', '1:45 pm']);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(table).toBeHidden();
  await expect(page.locator('.tt-day-lists .tt-day').first()).toContainText('Monday');
});

test('a new student sees an empty timetable that invites them in', async ({ page }) => {
  await seed(page, own({ slots: [], ev: [] }));
  await page.goto('/#timetable');
  await expect(page.locator('.tt-week .section-note')).toContainText('No classes yet');
  await page.locator('#tab-grid').click();
  await expect(page.getByTestId('timetable-empty')).toContainText('Add your classes once and see your week at a glance.');
});

test('importing a calendar file adds classes and events once', async ({ page }) => {
  await seed(page, own({ slots: [], ev: [] }));
  await page.goto('/#timetable');
  await page.locator('#ics-file').setInputFiles(COLLEGE);
  await expect(toastWith(page, 'Added 3 classes and 1 event, skipped 1 already here or cancelled')).toBeVisible();
  await expect(page.locator('#tab-grid')).toHaveAttribute('aria-pressed', 'true');
  const state = await saved(page);
  expect(state.slots.map(slot => [slot.day, slot.start, slot.subjectId, slot.name, slot.room])).toEqual([
    [0, '14:00', 'ex-mech', '', 'Room 305'],
    [3, '14:00', 'ex-mech', '', 'Room 305'],
    [2, '17:00', null, 'Coding club <b>', ''],
  ]);
  expect(state.ev).toEqual([{ uid: 'hack', title: 'Hackathon', date: '2026-12-18', start: '10:00', end: '17:00', allDay: false, location: '' }]);
  // Outside text is shown as text, never as HTML
  await expect(page.getByRole('button', { name: /^Edit Coding club <b>/ }).filter({ visible: true })).toBeVisible();
  await expect(page.locator('.tt-title b')).toHaveCount(0);

  // The same file again adds nothing
  await page.locator('#ics-file').setInputFiles(COLLEGE);
  await expect(toastWith(page, 'Nothing new to add')).toBeVisible();
  expect((await saved(page)).slots).toHaveLength(3);

  // Friday's hackathon shows on this week and on the Calendar page
  await page.locator('#tab-week').click();
  await expect(page.getByTestId('week-day').nth(4).locator('.tt-event')).toContainText('Hackathon');
  await page.goto('/#calendar');
  await expect(page.locator('#day-2026-12-18')).toHaveAttribute('aria-label', /1 event/);
  await page.locator('#day-2026-12-18').click();
  await expect(page.getByTestId('day-events')).toContainText('10 am–5 pm');

  // Imported events can be removed in one go, with Undo
  await page.goto('/#timetable');
  await page.locator('#clear-events').click();
  expect((await saved(page)).ev).toEqual([]);
  await expect(toastWith(page, 'Removed 1 imported event')).toBeVisible();
});

test('a file that is not a calendar gets a clear message', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#timetable');
  await page.locator('#ics-file').setInputFiles({ name: 'marks.csv', mimeType: 'text/csv', buffer: Buffer.from('subject,marks\nmaths,80\n') });
  await expect(toastWith(page, "That isn't a calendar file")).toBeVisible();
});

test('the timetable downloads as a weekly calendar file', async ({ page }) => {
  await seed(page, own());
  await page.goto('/#timetable');
  await page.locator('#export-until').fill('2027-04-30');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#export-ics').click()]);
  expect(file.suggestedFilename()).toBe('padhai-timetable.ics');
  await expect(toastWith(page, 'Downloaded 18 classes')).toBeVisible();
  const text = readFileSync(await file.path(), 'utf8');
  expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(18);
  // Monday's first maths class starts next Monday and repeats until the chosen date
  expect(text).toContain('SUMMARY:Engineering Mathematics-I');
  expect(text).toContain('DTSTART:20261221T090000');
  expect(text).toContain('RRULE:FREQ=WEEKLY;UNTIL=20270430T235959');
  expect(text).toContain('LOCATION:BEE lab');
});

test('Start with my own clears the example classes and events', async ({ page }) => {
  await seed(page, exampleState(NOW));
  await page.goto('/#timetable');
  await page.locator('#example-start').click();
  const state = await saved(page);
  expect(state.slots).toEqual([]);
  expect(state.ev).toEqual([]);
  expect(state.tasks).toEqual([]);
});
