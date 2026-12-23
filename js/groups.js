/* ---------- groups: study groups' codes, check-ins, goals and the progress board ---------- */
// Pure logic with no DOM or network access, unit-tested in tests/unit/groups.test.js.
// Everything a group page shows came from the server, so readGroup() checks every value first.
import { addDays, weekStart } from './dates.js';
import { duration } from './focus.js';
import { KINDS, readCard } from './social.js';

export const GROUP_KINDS = [
  { value: 'study', label: 'Study group' },
  { value: 'exam', label: 'Exam prep' },
  { value: 'project', label: 'Project' },
];
export const kindLabel = kind => GROUP_KINDS.find(item => item.value === kind)?.label ?? 'Study group';

export const ROLE_LABELS = { owner: 'Owner', admin: 'Admin', member: 'Member' };
/** 'You’re the owner', 'You’re an admin', 'You’re a member'. */
export const youAre = role => `You’re ${role === 'owner' ? 'the owner' : role === 'admin' ? 'an admin' : 'a member'}`;
/** '1 person', '4 people'. */
export const peopleCount = count => `${count} ${count === 1 ? 'person' : 'people'}`;

/** What a new member is asked to share with a group to begin with (they can untick it). */
export const SUGGESTED_GROUP_SHARE = ['progress', 'streak'];

/** How long you studied, for the check-in choice. */
export const CHECKIN_MINUTES = [0, 30, 60, 90, 120, 180, 240, 300, 360, 480];

/** ' k7mq 2xrp ' → 'K7MQ2XRP'. */
export const cleanCode = text => String(text ?? '').toUpperCase().replace(/[\s-]/g, '');

export const checkCode = text => (/^[A-Z0-9]{8}$/.test(cleanCode(text)) ? '' : 'An invite code has 8 letters and numbers, like K7MQ2XRP.');

export const checkGroup = ({ name }) => (String(name ?? '').trim() ? '' : 'Give the group a name.');

/** 'Studied 2 h today', 'Didn’t study today', 'Studied 45 min yesterday'. */
export const checkinText = (checkin, today) => {
  if (!checkin) return 'No check-in today';
  const when = checkin.day === today ? 'today' : checkin.day === addDays(today, -1) ? 'yesterday' : 'on another day';
  return checkin.minutes ? `Studied ${duration(checkin.minutes)} ${when}` : `Didn’t study ${when}`;
};

/** The latest check-in from today or yesterday (a friend in another time zone may be a day off). */
export const latestCheckin = (checkins, today) => checkins.find(item => item.day === today) ?? checkins.find(item => item.day === addDays(today, -1)) ?? null;

/** Minutes checked in over the last 7 days, today included. */
export const weekMinutes = (checkins, today) => {
  const from = addDays(today, -6);
  return checkins.filter(item => item.day >= from && item.day <= today).reduce((sum, item) => sum + item.minutes, 0);
};

/** '3 of 5 done' for a goal or task. */
export const itemDone = (item, memberCount) => `${item.done.length} of ${memberCount} done`;

/** May `role` remove someone whose role is `theirs`? The owner anyone, an admin only members. */
export const canRemove = (role, theirs) => theirs !== 'owner' && (role === 'owner' || (role === 'admin' && theirs === 'member'));

/** The kinds' names, for "You share Syllabus progress and Study streak with this group". */
export const kindNames = keys => {
  const names = KINDS.filter(kind => keys.includes(kind.key)).map(kind => kind.label);
  if (!names.length) return 'nothing';
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
};

// ---- Reading what the server sent ----

const text = (value, length) => String(value ?? '').slice(0, length);
const isId = value => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value);
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const shareList = value => (Array.isArray(value) ? KINDS.map(kind => kind.key).filter(key => value.includes(key)) : []);
const role = value => (['owner', 'admin', 'member'].includes(value) ? value : 'member');
const kind = value => (GROUP_KINDS.some(item => item.value === value) ? value : 'study');
const whole = (value, max) => (Number.isFinite(Number(value)) ? Math.min(max, Math.max(0, Math.round(Number(value)))) : 0);

/** The Groups page list: [{ id, name, kind, role, members, share }] and nudges [{ name, handle, group, gid, at }]. */
export const readGroups = raw => ({
  groups: (Array.isArray(raw?.groups) ? raw.groups : [])
    .filter(item => isId(item?.id))
    .slice(0, 50)
    .map(item => ({ id: item.id, name: text(item.name, 60), kind: kind(item.kind), role: role(item.role), members: whole(item.members, 999), share: shareList(item.share) })),
  pokes: (Array.isArray(raw?.pokes) ? raw.pokes : [])
    .filter(item => isId(item?.gid))
    .slice(0, 50)
    .map(item => ({ name: text(item.name, 40), handle: text(item.handle, 20), group: text(item.group, 60), gid: item.gid, at: typeof item.at === 'string' ? item.at : null })),
});

/** One group as padhai_group sent it, with every value checked. Null if it isn't a group. */
export const readGroup = raw => {
  if (!isId(raw?.id)) return null;
  const members = (Array.isArray(raw.members) ? raw.members : [])
    .filter(item => isId(item?.id))
    .slice(0, 30)
    .map(item => ({
      id: item.id,
      name: text(item.name, 40),
      handle: text(item.handle, 20),
      role: role(item.role),
      card: readCard(item.card),
      nudged: item.nudged === true,
      cheered: item.cheered === true,
      checkins: (Array.isArray(item.checkins) ? item.checkins : [])
        .filter(entry => isDate(entry?.day))
        .slice(0, 8)
        .map(entry => ({ day: entry.day, minutes: whole(entry.minutes, 1440), note: text(entry.note, 140) })),
    }));
  const ids = new Set(members.map(item => item.id));
  return {
    id: raw.id,
    name: text(raw.name, 60),
    about: text(raw.about, 300),
    kind: kind(raw.kind),
    code: String(raw.code ?? '').replace(/[^A-Z0-9]/g, '').slice(0, 8),
    role: role(raw.role),
    share: shareList(raw.share),
    members,
    items: (Array.isArray(raw.items) ? raw.items : [])
      .filter(item => isId(item?.id))
      .slice(0, 50)
      .map(item => ({
        id: item.id,
        kind: item.kind === 'goal' ? 'goal' : 'task',
        title: text(item.title, 120),
        due: isDate(item.due) ? item.due : null,
        mine: item.mine === true,
        done: (Array.isArray(item.done) ? item.done : []).filter(id => ids.has(id)),
      })),
  };
};

/* ---------- the v1-style group page: week dots, shared progress, the group calendar ---------- */

/** Monday to Sunday of this week, each with the minutes checked in that day (null if none). */
export const weekStrip = (checkins, today) => {
  const monday = weekStart(today);
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(monday, index);
    const entry = checkins.find(item => item.day === day);
    return { day, minutes: entry ? entry.minutes : null, future: day > today };
  });
};

/** How much of the group's goals and tasks is ticked off, as a whole percent of every tick possible. */
export const groupProgress = (items, memberCount) => {
  const possible = items.length * memberCount;
  if (!possible) return 0;
  const ticks = items.reduce((sum, item) => sum + Math.min(item.done.length, memberCount), 0);
  return Math.round((ticks / possible) * 100);
};

/** Subjects that two or more members share their syllabus for, matched by name, side by side. */
export const sharedSubjects = members => {
  const rows = new Map();
  for (const person of members) {
    for (const subject of person.card?.progress?.subjects ?? []) {
      const key = subject.name.trim().toLowerCase();
      if (!key) continue;
      if (!rows.has(key)) rows.set(key, { name: subject.name, people: [] });
      const row = rows.get(key);
      if (!row.people.some(item => item.id === person.id)) row.people.push({ id: person.id, name: person.name, pct: subject.pct, hue: subject.hue });
    }
  }
  return [...rows.values()].filter(row => row.people.length > 1).slice(0, 12);
};

/** Everyone's shared exams from today on, soonest first, with whose they are. */
export const groupExams = (members, today, limit = 10) =>
  members
    .flatMap(person => (person.card?.exams ?? []).filter(exam => exam.date >= today).map(exam => ({ ...exam, who: person.name, id: person.id })))
    .sort((a, b) => a.date.localeCompare(b.date) || a.who.localeCompare(b.who))
    .slice(0, limit);
