import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INTERVALS, answer, boxCounts, checkCard, dueCards, dueText, makeCard, review, startQueue } from '../../js/cards.js';
import { bookCounts, bookPercent, checkBook, checkResource, excerpt, guessKind, hostOf, makeBook, makeNote, makeResource, noteTitle, safeUrl } from '../../js/materials.js';

const TODAY = '2026-12-16';

test('a new card is due today, and checkCard wants both sides', () => {
  const card = makeCard({ front: '  Rank of a matrix ', back: 'Largest number of independent rows', subjectId: 'maths' }, 'c1', TODAY);
  assert.deepEqual(card, { id: 'c1', subjectId: 'maths', front: 'Rank of a matrix', back: 'Largest number of independent rows', box: 0, due: TODAY });
  assert.deepEqual(checkCard(makeCard({}, 'c2', TODAY)).map(error => error.field), ['front', 'back']);
  assert.equal(makeCard({ front: 'x'.repeat(900), back: 'y' }, 'c3', TODAY).front.length, 500);
});

test('Knew it waits 1, 3, 7, 14 then 30 days; Again starts over today', () => {
  let card = makeCard({ front: 'a', back: 'b' }, 'c', TODAY);
  const waits = [];
  for (let step = 0; step < 6; step++) {
    card = review(card, true, TODAY);
    waits.push(card.due);
  }
  assert.deepEqual(waits, ['2026-12-17', '2026-12-19', '2026-12-23', '2026-12-30', '2027-01-15', '2027-01-15']);
  assert.equal(card.box, INTERVALS.length);
  card = review(card, false, '2027-01-15');
  assert.deepEqual([card.box, card.due], [0, '2027-01-15']);
});

test('due cards, oldest first and by subject, and how due dates read', () => {
  const cards = [
    { id: 'a', subjectId: 'maths', box: 2, due: '2026-12-16' },
    { id: 'b', subjectId: 'phys', box: 0, due: '2026-12-10' },
    { id: 'c', subjectId: null, box: 0, due: '2026-12-20' },
    { id: 'd', subjectId: null, box: 1, due: '2026-12-15' },
  ];
  assert.deepEqual(dueCards(cards, TODAY).map(card => card.id), ['b', 'd', 'a']);
  assert.deepEqual(dueCards(cards, TODAY, 'maths').map(card => card.id), ['a']);
  assert.deepEqual(dueCards(cards, TODAY, 'none').map(card => card.id), ['d']);
  assert.equal(dueText(cards[0], TODAY), 'Due today');
  assert.equal(dueText({ due: '2026-12-17' }, TODAY), 'Due tomorrow');
  assert.equal(dueText(cards[2], TODAY), 'Due in 4 days');
  assert.equal(dueText(cards[1], TODAY), 'Due today', 'an overdue card is simply due now');
  assert.deepEqual(boxCounts(cards), [2, 1, 1, 0, 0, 0]);
});

test('a review queue sends Again cards to the back until they are known', () => {
  let queue = startQueue([{ id: 'a' }, { id: 'b' }]);
  queue = answer(queue, false);
  assert.deepEqual(queue.ids, ['b', 'a']);
  queue = answer(queue, true);
  queue = answer(queue, true);
  assert.deepEqual(queue, { ids: [], total: 2, done: 2 });
  assert.equal(answer(queue, true), queue);
});

test('notes: titles, excerpts and limits', () => {
  const note = makeNote({ title: '  ', body: 'Rank\nThe number of independent rows   of a matrix.' }, 'n', TODAY);
  assert.equal(noteTitle(note), 'Rank');
  assert.equal(excerpt(note), 'Rank The number of independent rows of a matrix.');
  assert.equal(noteTitle(makeNote({ body: '' }, 'm', TODAY)), 'Untitled note');
  assert.equal(makeNote({ body: 'x'.repeat(30000) }, 'n', TODAY).body.length, 20000);
});

test('safeUrl allows only web addresses, and adds https:// to bare ones', () => {
  assert.equal(safeUrl('https://nptel.ac.in/courses/111'), 'https://nptel.ac.in/courses/111');
  assert.equal(safeUrl('nptel.ac.in/courses'), 'https://nptel.ac.in/courses');
  assert.equal(safeUrl('http://example.com'), 'http://example.com/');
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<b>x</b>', 'file:///C:/notes.pdf', 'not a link', '', 'hello', 'https://exa mple.com']) {
    assert.equal(safeUrl(bad), null, bad);
  }
});

test('resources guess their kind and show their host', () => {
  assert.equal(guessKind('https://www.youtube.com/watch?v=abc'), 'video');
  assert.equal(guessKind('https://youtu.be/abc'), 'video');
  assert.equal(guessKind('https://college.example/syllabus/FE.PDF'), 'pdf');
  assert.equal(guessKind('https://en.wikipedia.org/wiki/Matrix'), 'site');
  assert.equal(hostOf('https://www.youtube.com/watch'), 'youtube.com');
  const resource = makeResource({ url: 'youtube.com/watch?v=1', title: '' }, 'r');
  assert.deepEqual(resource, { id: 'r', subjectId: null, url: 'https://youtube.com/watch?v=1', title: 'youtube.com', kind: 'video' });
  assert.equal(makeResource({ url: 'https://x.org/a.pdf', kind: 'site' }, 'r').kind, 'site', 'a chosen kind wins');
  assert.match(checkResource(makeResource({ url: 'javascript:alert(1)' }, 'r'), 'javascript:alert(1)')[0].message, /isn’t a web address/);
  assert.match(checkResource(makeResource({ url: '' }, 'r'), '')[0].message, /Paste the link/);
});

test('books: a title is needed, the status defaults to Want to read, and counts by status', () => {
  assert.deepEqual(makeBook({ title: ' Higher Engineering Mathematics ', author: 'B. S. Grewal' }, 'b'), { id: 'b', title: 'Higher Engineering Mathematics', author: 'B. S. Grewal', subjectId: null, status: 'want', pages: null, page: 0 });
  assert.deepEqual(checkBook(makeBook({}, 'b')).map(error => error.field), ['title']);
  assert.deepEqual(bookCounts([{ status: 'reading' }, { status: 'done' }, { status: 'done' }]), { reading: 1, want: 0, done: 2 });
});

test('books keep page progress, capped at the length, and bookPercent reads it', () => {
  const book = makeBook({ title: 'Grewal', status: 'reading', pages: '1200', page: '300' }, 'b');
  assert.deepEqual([book.pages, book.page], [1200, 300]);
  assert.equal(bookPercent(book), 25);
  assert.equal(makeBook({ title: 'x', pages: '100', page: '250' }, 'b').page, 100);
  assert.deepEqual(makeBook({ title: 'x', pages: '', page: '-3' }, 'b'), { id: 'b', title: 'x', author: '', subjectId: null, status: 'want', pages: null, page: 0 });
  assert.equal(bookPercent({ status: 'done', pages: null, page: 0 }), 100);
  assert.equal(bookPercent({ status: 'reading', pages: null, page: 40 }), 0);
});
