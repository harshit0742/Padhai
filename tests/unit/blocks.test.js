import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK_KINDS, parseBlocks, plainLines, readLine, shortcutFor, slashMatches, writeBlocks, writeLine } from '../../js/blocks.js';
import { excerpt, noteTitle, plainText } from '../../js/materials.js';

test('each kind of line reads as its block', () => {
  assert.deepEqual(parseBlocks('# Optics\n- Lens formula\n[ ] Revise mirrors\n[x] Read notes\n> 1/f = 1/v - 1/u\n---\nPlain line'), [
    { kind: 'h', text: 'Optics', done: false },
    { kind: 'b', text: 'Lens formula', done: false },
    { kind: 't', text: 'Revise mirrors', done: false },
    { kind: 't', text: 'Read notes', done: true },
    { kind: 'q', text: '1/f = 1/v - 1/u', done: false },
    { kind: 'd', text: '', done: false },
    { kind: 'p', text: 'Plain line', done: false },
  ]);
});

test('any note reads and writes back exactly as it was', () => {
  const notes = [
    '',
    'Rank\nThe number of independent rows   of a matrix.',
    '# Heading\n\n- a\n- \n[ ] \n[x] done\n> q\n---\n',
    // Lines that look close to a mark but aren't one stay plain text
    '#No space\n## Two hashes\n* star\n-dash\n[X] capital\n[] empty\n>no space\n----\n --- \n<b>not bold</b>',
    '   indented\n\ttab\nemoji 📐 and Σ',
  ];
  for (const note of notes) assert.equal(writeBlocks(parseBlocks(note)), note, JSON.stringify(note));
  for (const line of ['## Two hashes', '[] empty', '----']) assert.equal(readLine(line).kind, 'p');
});

test('empty text is one empty text block; Windows line ends are read too', () => {
  assert.deepEqual(parseBlocks(''), [{ kind: 'p', text: '', done: false }]);
  assert.deepEqual(parseBlocks(undefined), [{ kind: 'p', text: '', done: false }]);
  assert.equal(writeBlocks(parseBlocks('- a\r\n- b')), '- a\n- b');
});

test('writing blocks: new lines inside a block become spaces, and the cap holds', () => {
  assert.equal(writeLine({ kind: 'b', text: 'two\nlines' }), '- two lines');
  assert.equal(writeLine({ kind: 't', text: 'x', done: true }), '[x] x');
  assert.equal(writeLine({ kind: 'd', text: 'ignored' }), '---');
  assert.equal(writeLine({ kind: 'mystery', text: 'kept' }), 'kept');
  assert.equal(writeBlocks([{ kind: 'p', text: 'x'.repeat(50) }], 20).length, 20);
});

test('the "/" menu filters by name and by other words', () => {
  assert.equal(slashMatches('').length, BLOCK_KINDS.length);
  assert.deepEqual(slashMatches('head').map(kind => kind.id), ['h']);
  assert.deepEqual(slashMatches('TODO').map(kind => kind.id), ['t']);
  assert.deepEqual(slashMatches('check').map(kind => kind.id), ['t']);
  assert.deepEqual(slashMatches('li').map(kind => kind.id), ['b', 'd']);
  assert.deepEqual(slashMatches('zebra'), []);
});

test('typing shortcuts at the start of a text line', () => {
  assert.deepEqual(shortcutFor('- milk'), { kind: 'b', cut: 2 });
  assert.deepEqual(shortcutFor('# Title'), { kind: 'h', cut: 2 });
  assert.deepEqual(shortcutFor('> said'), { kind: 'q', cut: 2 });
  assert.deepEqual(shortcutFor('[] a'), { kind: 't', cut: 3 });
  assert.deepEqual(shortcutFor('[ ] a'), { kind: 't', cut: 4 });
  assert.equal(shortcutFor('-no'), null);
  assert.equal(shortcutFor('plain'), null);
});

test('previews and titles leave the marks out', () => {
  assert.deepEqual(plainLines('# Optics\n---\n- lens'), ['Optics', 'lens']);
  assert.equal(plainText('# Optics\n\n- Lens   formula\n[x] Revise'), 'Optics Lens formula Revise');
  assert.equal(noteTitle({ title: '', body: '\n# Fourier series\n- a0/2' }), 'Fourier series');
  assert.equal(noteTitle({ title: '', body: '---\n' }), 'Untitled note');
  assert.equal(excerpt({ title: 'T', body: '[ ] Ask about Q3\n> Remember units' }), 'Ask about Q3 Remember units');
});
