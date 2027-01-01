import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { STARTER_TEMPLATES } from '../../js/starter-templates.js';
import { ADDRESSES, NOT_ADDRESSES } from '../addresses.js';
import { addsText, publishData, readListing, readPublished, subjectsText, webAddress, applyTemplate, chaptersText, countsOf, countsText, makeTemplate, outline, packTemplate, readTemplate, readTemplateFile, starterUrl, templateFile, templateInAddress, templateUrl, unpackTemplate } from '../../js/templates.js';
import { migrate } from '../../js/store.js';
import { progress } from '../../js/chapters.js';
import { evaluate, schemeLibrary } from '../../js/marks.js';
import { exampleState } from '../engineering-state.js';

const ids = () => {
  let next = 0;
  return () => `new-${(next += 1)}`;
};
const fresh = () => migrate({});
const jee = () => readTemplate(STARTER_TEMPLATES[0]).template;
const all = template => template.subjects.map((subject, index) => index);

test('adding JEE Main gives three untouched subjects that add up to a 300-mark paper', () => {
  const state = fresh();
  applyTemplate(state, jee(), { picked: [0, 1, 2], makeId: ids() });
  assert.equal(state.terms.length, 1, 'the empty term is used, not left behind');
  assert.equal(state.terms[0].name, 'JEE Main 2027');
  assert.deepEqual(state.subjects.map(subject => subject.name), ['Physics', 'Chemistry', 'Mathematics']);
  for (const subject of state.subjects) {
    assert.deepEqual([subject.scores, subject.scoreDates, subject.credits, subject.target], [{}, {}, null, 75]);
    assert.equal(progress(subject).done, 0);
  }
  const scheme = state.schemes.find(item => item.id === state.subjects[0].schemeId);
  assert.equal(new Set(state.subjects.map(subject => subject.schemeId)).size, 1, 'they share one scheme');
  assert.equal(evaluate(scheme, { [scheme.parts[0].id]: 60 }).secured, 60);
  const made = state.subjects.flatMap(subject => [subject.id, ...subject.chapters.flatMap(chapter => [chapter.id, ...chapter.topics.map(topic => topic.id)])]);
  assert.equal(new Set(made).size, made.length, 'every id is new and different');
});

test('only the ticked subjects are added, and to the term you chose', () => {
  const state = fresh();
  state.subjects.push({ id: 'mine', termId: state.terms[0].id, schemeId: 'blank', name: 'Mine', chapters: [], scores: {} });
  const before = structuredClone(state.terms);
  applyTemplate(state, jee(), { picked: [1], termId: state.terms[0].id, makeId: ids() });
  assert.deepEqual(state.subjects.map(subject => subject.name), ['Mine', 'Chemistry']);
  assert.deepEqual(state.terms, before, 'the term keeps its own name and target');
});

test('a new term is added beside one that has subjects, and adding twice reuses the scheme', () => {
  const state = fresh();
  const makeId = ids();
  applyTemplate(state, jee(), { picked: [0], makeId });
  const schemes = state.schemes.length;
  applyTemplate(state, jee(), { picked: [0], makeId });
  assert.equal(state.terms.length, 2);
  assert.equal(state.prefs.termId, state.terms[1].id);
  assert.equal(state.schemes.length, schemes);
});

test('a shared template carries the syllabus and scheme, and nothing personal', () => {
  const state = exampleState();
  const subject = state.subjects[0];
  subject.target = 91.5;
  subject.chapters[0].topics[0].notes = 'PRIVATE-NOTE';
  subject.chapters[0].topics[0].due = '2099-01-02';
  state.terms[0].target = 93;
  const { template } = makeTemplate(state, { subjectIds: [subject.id], name: 'My maths', about: 'Sem 1' });
  const text = JSON.stringify(template);
  for (const secret of ['PRIVATE-NOTE', '2099', '91.5', '93', 'scores', 'status', 'doneAt', subject.id]) assert.ok(!text.includes(secret), secret);
  assert.deepEqual(Object.keys(template).sort(), ['about', 'name', 'schemes', 'subjects', 'term']);
  assert.deepEqual(outline(template.subjects[0]).map(chapter => chapter.title), subject.chapters.map(chapter => chapter.title));
});

test('a subject comes back the same after sharing, including its marking scheme', () => {
  const from = exampleState();
  const { template } = makeTemplate(from, { subjectIds: from.subjects.map(subject => subject.id), name: 'Everything' });
  const to = fresh();
  applyTemplate(to, template, { picked: all(template), makeId: ids() });
  to.subjects.forEach((subject, index) => {
    const original = from.subjects[index];
    const scheme = (state, item) => state.schemes.find(entry => entry.id === item.schemeId);
    assert.equal(subject.name, original.name);
    assert.equal(chaptersText(subject), chaptersText(original));
    assert.equal(scheme(to, subject).name, scheme(from, original).name);
  });
  assert.equal(to.schemes.length, fresh().schemes.length, 'preset schemes aren’t added a second time');
});

test('a chapter name that starts with a dash doesn’t turn into a topic', () => {
  const text = chaptersText({ chapters: [{ title: '- Waves', topics: [{ title: '* Beats' }, { title: 'A\nB' }] }] });
  assert.equal(text, 'Waves\n- Beats\n- A B');
});

test('a link opens as the same template, and the ready-made ones have a short link', async () => {
  const template = jee();
  const url = templateUrl('https://x.test/Padhai/#subjects', await packTemplate(template));
  assert.ok(url.startsWith('https://x.test/Padhai/#templates?t=z'));
  const { packed } = templateInAddress(new URL(url).hash);
  assert.deepEqual((await unpackTemplate(packed)).template, readTemplate(template).template);
  assert.deepEqual(templateInAddress(new URL(starterUrl('https://x.test/', 'jee-main')).hash), { starter: 'jee-main' });
  assert.equal(templateInAddress('#templates'), null);
  assert.equal(templateInAddress('#friends?t=z1'), null);
});

test('Hindi and symbols survive a link', async () => {
  const { template } = readTemplate({ name: 'गणित ∑', subjects: [{ name: 'भौतिकी', chapters: 'प्रकाश\n- अपवर्तन' }] });
  const back = (await unpackTemplate(await packTemplate(template))).template;
  assert.equal(back.name, 'गणित ∑');
  assert.deepEqual(outline(back.subjects[0]), [{ title: 'प्रकाश', topics: ['अपवर्तन'] }]);
  assert.match(templateFile(template).name, /^padhai-template-.+\.json$/);
});

test('broken, cut, oversized and swelling links are refused with a sentence', async () => {
  const good = await packTemplate(jee());
  const bomb = `z${deflateSync(Buffer.alloc(20_000_000, 'a')).toString('base64url')}`;
  for (const bad of [undefined, '', 'z', 'x123', 'z!!', good.slice(0, good.length / 2), `z${'A'.repeat(70_000)}`, bomb, `j${btoa('null')}`, `j${btoa('[1]').replace(/=/g, '')}`]) {
    const { template, error } = await unpackTemplate(bad);
    assert.equal(template, undefined, String(bad).slice(0, 20));
    assert.match(error, /\.$/);
  }
});

test('a hostile template is rebuilt from safe fields only', () => {
  const { template } = readTemplate({
    name: '  <img src=x onerror=alert(1)>\n\n  ',
    evil: true,
    term: { name: {}, kind: 'nope', target: 9999 },
    schemes: [
      { id: 'a', name: 'Bad', mode: 'formula', formula: 'alert(1)', parts: [{ id: '__proto__', name: 'X', max: 10, key: 'X' }] },
      { id: 'b', name: 'Fine', parts: [{ id: '"><script>', name: 'Exam', max: 50, weight: 100, key: 'E', extra: 1 }], grades: [{ letter: 'A', min: 'x' }, null] },
    ],
    subjects: [
      null,
      { name: 7 },
      { name: 'One', hue: 99, credits: -4, schemeId: 'a', chapters: { toString: 'x' }, scores: { exam: 3 } },
      { name: 'Two', schemeId: 'b', chapters: 'C1' },
      ...Array.from({ length: 30 }, (_, index) => ({ name: `S${index}` })),
    ],
  });
  assert.equal(template.name, '<img src=x onerror=alert(1)>', 'kept as text; pages escape it');
  assert.equal('evil' in template, false);
  assert.deepEqual([template.term.kind, template.term.target, template.term.name], ['pct', 75, template.name]);
  assert.ok(template.subjects.length <= 12);
  const [one, two] = template.subjects;
  assert.deepEqual([one.credits, one.schemeId, one.chapters, 'scores' in one], [null, null, '', false]);
  assert.ok(one.hue < 6);
  assert.deepEqual(template.schemes.map(scheme => [scheme.name, scheme.parts[0].id, scheme.grades.length]), [['Fine', 'p1', 0]]);
  assert.equal(two.schemeId, template.schemes[0].id);
  // A subject whose scheme was refused gets one exam out of 100
  const state = fresh();
  applyTemplate(state, template, { picked: [0], makeId: ids() });
  assert.equal(state.subjects[0].schemeId, 'blank');
});

test('files: a template opens, and a backup or anything else says what it is', () => {
  const { text } = templateFile(jee());
  assert.equal(readTemplateFile(text).template.name, 'JEE Main 2027');
  assert.match(readTemplateFile(JSON.stringify({ app: 'padhai', kind: 'backup', data: {} })).error, /backup/);
  for (const bad of ['', 'hello', '{}', '[]', 'null', JSON.stringify({ app: 'padhai', kind: 'template', template: { subjects: [] } })]) assert.ok(readTemplateFile(bad).error, bad);
});

test('the counts read naturally', () => {
  assert.equal(countsText(countsOf(jee().subjects)), '3 subjects, 54 chapters, 205 topics');
  assert.equal(countsText({ subjects: 1, chapters: 1, topics: 0 }), '1 subject, 1 chapter');
});

test('web addresses are found, ordinary syllabus words are not', () => {
  for (const text of ADDRESSES) assert.notEqual(webAddress(text), '', text);
  for (const text of NOT_ADDRESSES) assert.equal(webAddress(text), '', text);
  assert.equal(webAddress(undefined), '');
});

test('every ready-made marking scheme and template can be published', () => {
  for (const scheme of schemeLibrary()) {
    const { template } = readTemplate({ name: scheme.name, schemes: [scheme], subjects: [{ name: 'Paper 1', schemeId: scheme.id }] });
    const data = publishData(template);
    assert.equal(webAddress(JSON.stringify(data)), '', scheme.name);
    assert.equal(data.schemes.length, 1);
  }
  for (const starter of STARTER_TEMPLATES) {
    const data = JSON.stringify(publishData(readTemplate(starter).template));
    assert.equal(webAddress(data), '', starter.name);
    assert.ok(new TextEncoder().encode(data).length < 60_000);
  }
});

test('a listing from the server is rebuilt from safe fields, and damaged ones are dropped', () => {
  const by = { id: '00000000-0000-4000-8000-00000000000a', name: 'Riya', handle: 'riya_k' };
  const item = readListing({ code: 'K7MQ2XRP', name: ' Class\n12 ', about: 5, kind: 'nope', subjects: ['Physics', 3, ''], adds: -4, likes: '9', liked: 'yes', by, mine: 'yes', extra: 1 });
  assert.deepEqual(item, { code: 'K7MQ2XRP', name: 'Class 12', about: '', kind: 'other', subjects: ['Physics'], adds: 0, by, likes: 0, liked: false, edited: '', mine: false, hidden: false });
  assert.deepEqual(readListing({ code: 'K7MQ2XRP', name: 'x', by: { id: '"><b>', handle: 'A B' } }).by, { id: '', name: 'Someone', handle: '' });
  for (const raw of [null, 'x', {}, { code: 'a"b', name: 'x' }, { code: 'K7MQ2XRP', name: ' ' }]) assert.equal(readListing(raw), null);
  assert.ok(readPublished({ code: 'K7MQ2XRP', name: 'x', data: null }).error);
  const opened = readPublished({ code: 'K7MQ2XRP', name: 'Mine', data: { name: 'Other', subjects: [{ name: 'Physics' }] } });
  assert.equal(opened.template.name, 'Mine');
});

test('a card’s words: long subject lists are cut short, and adds are counted', () => {
  assert.equal(subjectsText(['A', 'B', 'C', 'D']), 'A, B, C, D');
  assert.equal(subjectsText(['A', 'B', 'C', 'D', 'E']), 'A, B, C and 2 more');
  assert.deepEqual([0, 1, 7].map(addsText), ['Not added yet', 'Added once', 'Added 7 times']);
});
