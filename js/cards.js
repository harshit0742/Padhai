/* ---------- cards: flashcards and simple spaced review ---------- */
// No DOM. Each card sits in a box from 0 (new or forgotten) to 5. "Knew it" moves it up a box
// and waits longer before showing it again: 1, 3, 7, 14, then 30 days. "Again" sends it back
// to box 0, due today, so it comes round again in the same review.
import { addDays } from './dates.js';

export const INTERVALS = [1, 3, 7, 14, 30];
export const MAX_CARDS = 2000;
export const MAX_SIDE = 500;

export const makeCard = (values, id, today) => ({
  id,
  subjectId: values.subjectId || null,
  front: String(values.front ?? '').trim().slice(0, MAX_SIDE),
  back: String(values.back ?? '').trim().slice(0, MAX_SIDE),
  box: Number.isInteger(values.box) ? Math.min(5, Math.max(0, values.box)) : 0,
  due: typeof values.due === 'string' ? values.due : today,
});

/** Problems with a card from the form: [{ field, message }]. */
export const checkCard = card => {
  const errors = [];
  if (!card.front) errors.push({ field: 'front', message: 'Write the question or word for the front.' });
  if (!card.back) errors.push({ field: 'back', message: 'Write the answer for the back.' });
  return errors;
};

/** The card after a review (a new object). */
export const review = (card, knewIt, today) => {
  if (!knewIt) return { ...card, box: 0, due: today };
  const box = Math.min(INTERVALS.length, card.box + 1);
  return { ...card, box, due: addDays(today, INTERVALS[box - 1]) };
};

/** Cards due today or earlier, oldest due first, optionally for one subject ('none' for no subject). */
export const dueCards = (cards, today, subjectId = 'all') =>
  (cards ?? [])
    .filter(card => card.due <= today && matches(card, subjectId))
    .sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box);

export const matches = (card, subjectId) => subjectId === 'all' || (subjectId === 'none' ? !card.subjectId : card.subjectId === subjectId);

/** 'Due today', 'Due tomorrow', 'Due in 5 days' or 'Due 2 days ago'. */
export const dueText = (card, today) => {
  const days = Math.round((Date.parse(`${card.due}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000);
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days > 1) return `Due in ${days} days`;
  return 'Due today';
};

/**
 * One review session as a queue of card ids. answer() takes the card at the front off the
 * queue; "Again" puts it back at the end so it's seen once more before the session ends.
 */
export const startQueue = cards => ({ ids: cards.map(card => card.id), total: cards.length, done: 0 });

export const answer = (queue, knewIt) => {
  const [first, ...rest] = queue.ids;
  if (!first) return queue;
  return knewIt ? { ...queue, ids: rest, done: queue.done + 1 } : { ...queue, ids: [...rest, first] };
};

/** How many cards are in each box, for a quick sense of progress: [new, 1, 2, 3, 4, 5]. */
export const boxCounts = cards => {
  const counts = [0, 0, 0, 0, 0, 0];
  for (const card of cards ?? []) counts[card.box] += 1;
  return counts;
};
