import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_TEMPLATES } from '../../js/starter-templates.js';
import { MAX_CHAPTERS, MAX_TITLE, MAX_TOPICS, parseChapters } from '../../js/chapters.js';
import { checkScheme, evaluate, libraryScheme } from '../../js/marks.js';

const syllabus = subject => {
  let next = 0;
  return parseChapters(subject.chapters, () => `id-${(next += 1)}`);
};
const find = id => STARTER_TEMPLATES.find(template => template.id === id);
const units = id => Object.fromEntries(find(id).subjects.map(subject => [subject.name, syllabus(subject).chapters.length]));

test('the starter templates each have a note to check the official syllabus', () => {
  assert.deepEqual(STARTER_TEMPLATES.map(template => template.id), ['jee-main', 'neet-ug', 'cbse-12-science', 'cbse-10', 'gate-cs', 'ca-foundation']);
  for (const template of STARTER_TEMPLATES) {
    assert.ok(template.name && template.about, template.id);
    assert.match(template.check, /(nta|cbseacademic)\.nic\.in|gate2027\.iitm\.ac\.in|boslive\.icai\.org/, template.id);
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

test('CBSE Class 12 has the chapters in its syllabus, and its 70 + 30 and 80 + 20 papers', () => {
  assert.deepEqual(units('cbse-12-science'), { Physics: 14, Chemistry: 10, Mathematics: 13, Biology: 13 });
  const schemes = Object.fromEntries(find('cbse-12-science').subjects.map(subject => [subject.name, subject.schemeId]));
  assert.deepEqual(schemes, { Physics: 'school-70-30', Chemistry: 'school-70-30', Mathematics: 'school', Biology: 'school-70-30' });
});

test('CBSE Class 10 has its chapters, and says which are never in the board exam', () => {
  assert.deepEqual(units('cbse-10'), { Science: 13, Mathematics: 15, 'Social Science': 22 });
  const social = syllabus(find('cbse-10').subjects[2]).chapters.map(chapter => chapter.title);
  const count = part => social.filter(title => title.startsWith(`${part}: `)).length;
  assert.deepEqual(['History', 'Geography', 'Political Science', 'Economics'].map(count), [5, 7, 5, 5]);
  assert.deepEqual(social.filter(title => title.includes('internal only')), ['History: The Age of Industrialisation (internal only)', 'Economics: Consumer Rights (project, internal only)']);
});

test('GATE is one subject out of 100: four parts of maths, nine CS sections and four of aptitude', () => {
  const { subjects, schemes } = find('gate-cs');
  assert.equal(subjects.length, 1);
  const titles = syllabus(subjects[0]).chapters.map(chapter => chapter.title);
  assert.equal(titles.filter(title => title.startsWith('Maths: ')).length, 4);
  assert.equal(titles.filter(title => title.startsWith('Aptitude: ')).length, 4);
  assert.equal(titles.length, 17);
  assert.deepEqual(schemes[0].parts.map(part => part.max), [15, 85]);
});

test('CA Foundation has ICAI’s chapters for its four papers', () => {
  assert.deepEqual(units('ca-foundation'), { Accounting: 11, 'Business Laws': 7, 'Quantitative Aptitude': 18, 'Business Economics': 10 });
  const quant = syllabus(find('ca-foundation').subjects[2]).chapters.map(chapter => chapter.title);
  const count = part => quant.filter(title => title.startsWith(`${part}: `)).length;
  assert.deepEqual(['Maths', 'Reasoning', 'Statistics'].map(count), [8, 4, 6]);
});

test('only CA Intermediate and Final mention an exemption: Foundation is passed in one sitting', () => {
  for (const id of ['ca-inter-1', 'ca-inter-2', 'ca-final-1', 'ca-final-2']) assert.match(libraryScheme(id).note, /60 or more is exempt/, id);
  for (const scheme of [libraryScheme('ca-foundation'), find('ca-foundation').schemes[0]]) {
    assert.match(scheme.note, /in one sitting/);
    assert.doesNotMatch(scheme.note, /exempt/);
  }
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
      assert.equal(evaluate(scheme, Object.fromEntries(scheme.parts.map(part => [part.id, part.max]))).secured, 100);
      return sum + scheme.parts.reduce((all, part) => all + part.max, 0);
    }, 0);
  }
  assert.deepEqual(totals, { 'jee-main': 300, 'neet-ug': 720, 'cbse-12-science': 400, 'cbse-10': 300, 'gate-cs': 100, 'ca-foundation': 400 });
});

test('a starter template holds no marks, dates, progress or notes', () => {
  for (const template of STARTER_TEMPLATES) {
    for (const subject of template.subjects) {
      assert.deepEqual(Object.keys(subject).sort(), ['chapters', 'credits', 'hue', 'name', 'schemeId']);
    }
  }
});
