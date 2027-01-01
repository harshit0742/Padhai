import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_TEMPLATES } from '../../js/starter-templates.js';
import { MAX_CHAPTERS, MAX_TITLE, MAX_TOPICS, parseChapters } from '../../js/chapters.js';
import { checkScheme, evaluate } from '../../js/marks.js';

const syllabus = subject => {
  let next = 0;
  return parseChapters(subject.chapters, () => `id-${(next += 1)}`);
};
const find = id => STARTER_TEMPLATES.find(template => template.id === id);
const units = id => Object.fromEntries(find(id).subjects.map(subject => [subject.name, syllabus(subject).chapters.length]));

test('the starter templates are JEE Main and NEET UG, each with a note to check the official syllabus', () => {
  assert.deepEqual(STARTER_TEMPLATES.map(template => template.id), ['jee-main', 'neet-ug']);
  for (const template of STARTER_TEMPLATES) {
    assert.ok(template.name && template.about, template.id);
    assert.match(template.check, /nta\.nic\.in/, template.id);
    assert.match(template.updated, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('JEE Main has its 54 units: 20 Physics, 20 Chemistry, 14 Maths', () => {
  assert.deepEqual(units('jee-main'), { Physics: 20, Chemistry: 20, Mathematics: 14 });
});

test('NEET UG has 20 Physics and 20 Chemistry units, with Biology shared into Botany and Zoology', () => {
  const count = units('neet-ug');
  assert.equal(count.Physics, 20);
  assert.equal(count.Chemistry, 20);
  assert.ok(count.Botany && count.Zoology);
});

test('every syllabus fits Padhai’s limits, with nothing skipped, cut short or repeated', () => {
  for (const template of STARTER_TEMPLATES) {
    for (const subject of template.subjects) {
      const where = `${template.id} ${subject.name}`;
      const { chapters, skipped } = syllabus(subject);
      assert.equal(skipped, 0, where);
      assert.ok(chapters.length <= MAX_CHAPTERS, where);
      assert.equal(new Set(chapters.map(chapter => chapter.title)).size, chapters.length, `${where}: a chapter is there twice`);
      for (const line of subject.chapters.split('\n')) assert.ok(line.trim().length < MAX_TITLE, `${where}: ${line}`);
      for (const chapter of chapters) {
        assert.ok(chapter.topics.length <= MAX_TOPICS, where);
        assert.equal(new Set(chapter.topics.map(topic => topic.title)).size, chapter.topics.length, `${where}: ${chapter.title}`);
      }
    }
  }
});

test('each subject uses a valid marking scheme from its own template, and the papers add up', () => {
  const totals = {};
  for (const template of STARTER_TEMPLATES) {
    for (const scheme of template.schemes) assert.deepEqual(checkScheme(scheme), [], scheme.id);
    totals[template.id] = template.subjects.reduce((sum, subject) => {
      const scheme = template.schemes.find(item => item.id === subject.schemeId);
      assert.ok(scheme, `${template.id} ${subject.name}`);
      assert.equal(evaluate(scheme, { paper: scheme.parts[0].max }).secured, 100);
      return sum + scheme.parts[0].max;
    }, 0);
  }
  assert.deepEqual(totals, { 'jee-main': 300, 'neet-ug': 720 });
});

test('a starter template holds no marks, dates, progress or notes', () => {
  for (const template of STARTER_TEMPLATES) {
    for (const subject of template.subjects) {
      assert.deepEqual(Object.keys(subject).sort(), ['chapters', 'credits', 'hue', 'name', 'schemeId']);
    }
  }
});
