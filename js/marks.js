/* ---------- marks: marking schemes, grades, targets and the formula calculator ---------- */
// Pure maths with no DOM access, unit-tested in tests/unit/marks.test.js.
// The worked example that must always pass: ISE 16/20 + IE 15/20, target 80% → 49 of 60 in End sem.

// ---------- grade tables (highest first): letter, minimum %, grade point ----------
// Mumbai University 10-point scale. Check it against your college's official table.
export const GRADES_MU = [
  { letter: 'O', min: 80, points: 10 },
  { letter: 'A+', min: 75, points: 9 },
  { letter: 'A', min: 70, points: 8 },
  { letter: 'B+', min: 60, points: 7 },
  { letter: 'B', min: 55, points: 6 },
  { letter: 'C', min: 50, points: 5 },
  { letter: 'D', min: 45, points: 4 },
  { letter: 'P', min: 40, points: 4 },
  { letter: 'F', min: 0, points: 0 },
];
export const GRADES_IITM = [
  { letter: 'S', min: 90, points: 10 },
  { letter: 'A', min: 80, points: 9 },
  { letter: 'B', min: 70, points: 8 },
  { letter: 'C', min: 60, points: 7 },
  { letter: 'D', min: 50, points: 6 },
  { letter: 'E', min: 40, points: 4 },
  { letter: 'U', min: 0, points: 0 },
];
export const GRADES_SCHOOL = [
  { letter: 'A1', min: 91, points: 10 },
  { letter: 'A2', min: 81, points: 9 },
  { letter: 'B1', min: 71, points: 8 },
  { letter: 'B2', min: 61, points: 7 },
  { letter: 'C1', min: 51, points: 6 },
  { letter: 'C2', min: 41, points: 5 },
  { letter: 'D', min: 33, points: 4 },
  { letter: 'E', min: 0, points: 0 },
];

const part = (id, name, max, weight, key = name) => ({ id, name, max, weight, key });
// Pass or fail on the whole, for the CA exams (each paper also needs 40: see the scheme's note)
export const GRADES_CA = [
  { letter: 'Pass', min: 50, points: 0 },
  { letter: 'Fail', min: 0, points: 0 },
];
const CHECK_IITM = "Assignments (GAA) don't count toward the total here; IIT Madras uses them to decide who can sit the end term. Check this formula against your course's grading document: IIT Madras changes them between terms.";

/**
 * The preset marking schemes, as fresh copies. Migration 3 copies these into every save,
 * so changing them later only affects new saves: fix old saves with a new migration.
 * In weighted mode, a part counts (score / max) × weight, out of the total weight.
 * In formula mode, each part's key in the formula stands for its score as a percentage.
 */
export const presetSchemes = () => [
  {
    id: 'eng-theory', name: 'Engineering theory', mode: 'weighted', formula: '', note: '',
    parts: [part('ise', 'ISE', 20, 20), part('ie', 'IE', 20, 20), part('end', 'End sem', 60, 60, 'End')],
    grades: structuredClone(GRADES_MU),
  },
  {
    id: 'eng-150', name: 'Engineering with practicals (150)', mode: 'weighted', formula: '', note: '',
    parts: [
      part('ise', 'ISE', 20, 20), part('ie', 'IE', 20, 20), part('end', 'End sem', 60, 60, 'End'),
      part('prac', 'Practical', 25, 25), part('tw', 'Term work', 25, 25, 'TW'),
    ],
    grades: structuredClone(GRADES_MU),
  },
  {
    id: 'iitm-foundation', name: 'IIT Madras BS: maths, stats, English', mode: 'formula', note: CHECK_IITM,
    formula: 'max(0.6*F + 0.3*max(Qz1, Qz2), 0.45*F + 0.25*Qz1 + 0.3*Qz2)',
    parts: [part('gaa', 'Assignments', 100, 10, 'GAA'), part('qz1', 'Quiz 1', 100, 20, 'Qz1'), part('qz2', 'Quiz 2', 100, 20, 'Qz2'), part('f', 'End term', 100, 50, 'F')],
    grades: structuredClone(GRADES_IITM),
  },
  {
    id: 'iitm-python', name: 'IIT Madras BS: Python', mode: 'formula', note: CHECK_IITM,
    formula: '0.15*Qz1 + 0.4*F + 0.25*max(PE1, PE2) + 0.2*min(PE1, PE2)',
    parts: [part('gaa', 'Assignments', 100, 10, 'GAA'), part('qz1', 'Quiz 1', 100, 15, 'Qz1'), part('pe1', 'OPPE 1', 100, 25, 'PE1'), part('pe2', 'OPPE 2', 100, 20, 'PE2'), part('f', 'End term', 100, 40, 'F')],
    grades: structuredClone(GRADES_IITM),
  },
  {
    id: 'school', name: 'School (80 + 20)', mode: 'weighted', formula: '', note: '',
    parts: [part('internal', 'Internal', 20, 20), part('board', 'Board paper', 80, 80, 'Board')],
    grades: structuredClone(GRADES_SCHOOL),
  },
  {
    id: 'blank', name: 'One exam out of 100', mode: 'weighted', formula: '', note: '',
    parts: [part('exam', 'Exam', 100, 100)],
    grades: structuredClone(GRADES_MU),
  },
];

// ---------- the scheme library ----------
// More starting points, copied into a save only when a student picks one (in Guided setup,
// the subject window or Add a scheme), so saves don't fill up with schemes nobody uses.
// Entrance exams have no grades: Padhai shows marks and %, since ranks and percentiles
// depend on everyone else's marks. Patterns change: each note says what to check.
const ENTRANCE = 'Enter your marks after negative marking. A total below 0 counts as 0. Your rank or percentile depends on everyone who sat the paper, so Padhai shows marks and % only.';
const CA_RULE = 'You also need at least 40 in each paper. A paper with 60 or more is exempt in later attempts. Check the rules for your attempt on icai.org.';
// ICAI exempts papers only in Intermediate and Final. Foundation is passed in one sitting
const CA_FOUNDATION_RULE = 'You also need at least 40 in each paper, all in one sitting. In Papers 3 and 4, each wrong answer loses 0.25. Check the rules for your attempt on icai.org.';
const caScheme = (id, name, papers, note = CA_RULE) => ({
  id, name, mode: 'weighted', formula: '', note,
  parts: papers.map(([key, title], index) => part(`p${index + 1}`, title, 100, 100, key)),
  grades: structuredClone(GRADES_CA),
});
const moreSchemes = () => [
  {
    id: 'general', name: 'Coursework, midterm and final', mode: 'weighted', formula: '', note: '',
    parts: [part('work', 'Coursework', 20, 20), part('mid', 'Midterm', 30, 30), part('final', 'Final exam', 50, 50, 'Final')],
    grades: structuredClone(GRADES_MU),
  },
  {
    id: 'school-70-30', name: 'School with practicals (70 + 30)', mode: 'weighted', formula: '', note: 'Most boards need 33% to pass, in theory and practical separately.',
    parts: [part('practical', 'Practical', 30, 30), part('board', 'Board paper', 70, 70, 'Board')],
    grades: structuredClone(GRADES_SCHOOL),
  },
  {
    id: 'jee-main', name: 'JEE Main (300)', mode: 'weighted', formula: '', note: `+4 for a right answer, −1 for a wrong one. ${ENTRANCE}`,
    parts: [part('phy', 'Physics', 100, 100, 'Phy'), part('chem', 'Chemistry', 100, 100, 'Chem'), part('maths', 'Maths', 100, 100, 'Maths')],
    grades: [],
  },
  {
    id: 'jee-adv', name: 'JEE Advanced (both papers)', mode: 'weighted', formula: '', note: `The marks change every year: in 2025 each paper was 180, so 120 per subject over both papers. Change the maximums to match your year. ${ENTRANCE}`,
    parts: [part('phy', 'Physics', 120, 120, 'Phy'), part('chem', 'Chemistry', 120, 120, 'Chem'), part('maths', 'Maths', 120, 120, 'Maths')],
    grades: [],
  },
  {
    id: 'neet-ug', name: 'NEET UG (720)', mode: 'weighted', formula: '', note: `+4 for a right answer, −1 for a wrong one. ${ENTRANCE}`,
    parts: [part('phy', 'Physics', 180, 180, 'Phy'), part('chem', 'Chemistry', 180, 180, 'Chem'), part('bot', 'Botany', 180, 180, 'Bot'), part('zoo', 'Zoology', 180, 180, 'Zoo')],
    grades: [],
  },
  {
    id: 'cat', name: 'CAT (204)', mode: 'weighted', formula: '', note: `+3 for a right answer, −1 for a wrong multiple-choice answer, nothing off for typed answers. ${ENTRANCE}`,
    parts: [part('varc', 'Verbal and reading (VARC)', 72, 72, 'VARC'), part('dilr', 'Data and reasoning (DILR)', 66, 66, 'DILR'), part('qa', 'Quantitative (QA)', 66, 66, 'QA')],
    grades: [],
  },
  {
    id: 'gate', name: 'GATE (100)', mode: 'weighted', formula: '', note: `Wrong multiple-choice answers lose a third of their marks. Your GATE score out of 1000 is worked out from everyone's marks. ${ENTRANCE}`,
    parts: [part('ga', 'General aptitude', 15, 15, 'GA'), part('subject', 'Your subject', 85, 85, 'Subject')],
    grades: [],
  },
  {
    id: 'upsc-pre', name: 'UPSC prelims', mode: 'weighted', formula: '', note: `CSAT only needs 33% (66 of 200) and doesn't count toward your score. Wrong answers lose a third of their marks. The cut-off changes every year. ${ENTRANCE}`,
    parts: [part('gs', 'General Studies I', 200, 200, 'GS'), part('csat', 'CSAT', 200, 0, 'CSAT')],
    grades: [],
  },
  {
    id: 'upsc-mains', name: 'UPSC mains and interview (out of 2025)', mode: 'weighted', formula: '', note: 'The two language papers only need to be passed (25% each) and don’t count toward your rank. Check the notification for your year.',
    parts: [
      part('essay', 'Essay', 250, 250, 'Essay'), part('gs1', 'GS I', 250, 250, 'GS1'), part('gs2', 'GS II', 250, 250, 'GS2'), part('gs3', 'GS III', 250, 250, 'GS3'),
      part('gs4', 'GS IV', 250, 250, 'GS4'), part('opt1', 'Optional I', 250, 250, 'Opt1'), part('opt2', 'Optional II', 250, 250, 'Opt2'),
      part('interview', 'Interview', 275, 275, 'Interview'), part('lang', 'Indian language', 300, 0, 'Lang'), part('english', 'English', 300, 0, 'English'),
    ],
    grades: [],
  },
  caScheme('ca-foundation', 'CA Foundation', [['Acc', 'Accounting'], ['Law', 'Business laws'], ['Quant', 'Quantitative aptitude'], ['Eco', 'Business economics']], CA_FOUNDATION_RULE),
  caScheme('ca-inter-1', 'CA Intermediate, group I', [['Acc', 'Advanced accounting'], ['Law', 'Corporate and other laws'], ['Tax', 'Taxation']]),
  caScheme('ca-inter-2', 'CA Intermediate, group II', [['Cost', 'Cost and management accounting'], ['Audit', 'Auditing and ethics'], ['FMSM', 'Financial and strategic management']]),
  caScheme('ca-final-1', 'CA Final, group I', [['FR', 'Financial reporting'], ['AFM', 'Advanced financial management'], ['Audit', 'Advanced auditing and ethics']]),
  caScheme('ca-final-2', 'CA Final, group II', [['DT', 'Direct tax and international taxation'], ['IDT', 'Indirect tax laws'], ['IBS', 'Integrated business solutions']]),
];

/** The library's groups, in the order pickers show them. */
export const SCHEME_GROUPS = [
  { label: 'Any course', ids: ['general', 'blank'] },
  { label: 'College', ids: ['eng-theory', 'eng-150', 'iitm-foundation', 'iitm-python'] },
  { label: 'School', ids: ['school', 'school-70-30'] },
  { label: 'Entrance and competitive exams', ids: ['jee-main', 'jee-adv', 'neet-ug', 'cat', 'gate', 'upsc-pre', 'upsc-mains', 'ca-foundation', 'ca-inter-1', 'ca-inter-2', 'ca-final-1', 'ca-final-2'] },
];

/** What a new subject counts by until the student picks something else. */
export const DEFAULT_SCHEME = 'blank';

/** Every scheme a student can start from, as fresh copies: the presets, then the rest. */
export const schemeLibrary = () => [...presetSchemes(), ...moreSchemes()];

/** A fresh copy of one library scheme, or null. */
export const libraryScheme = id => schemeLibrary().find(scheme => scheme.id === id) ?? null;

/**
 * Make sure a save has the library scheme `id`, adding a copy if it doesn't (a scheme the
 * student already has, even an edited one, is kept as it is). Returns the scheme's id, or null.
 */
export const adoptScheme = (state, id) => {
  if (state.schemes.some(scheme => scheme.id === id)) return id;
  const scheme = libraryScheme(id);
  if (!scheme) return null;
  state.schemes.push(scheme);
  return id;
};

// ---------- the formula calculator ----------
// Reads formulas like 0.1*GAA + max(0.6*F, 0.4*F + 0.3*Qz2) without eval(): it only
// understands numbers, part keys, + - * / ( ), and max() / min(). Anything else is refused.
export class FormulaError extends Error {}
export const MAX_FORMULA = 300;

const tokenize = text => {
  const tokens = [];
  const pattern = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|([-+*/(),]))/y;
  let index = 0;
  while (index < text.length) {
    if (/^\s*$/.test(text.slice(index))) break;
    pattern.lastIndex = index;
    const match = pattern.exec(text);
    if (!match) throw new FormulaError(`The formula can't use "${text.slice(index).trim()[0]}". Use numbers, part names, + - * / ( ) and max() or min().`);
    index = pattern.lastIndex;
    if (match[1] !== undefined) tokens.push({ type: 'number', value: Number(match[1]) });
    else if (match[2] !== undefined) tokens.push({ type: 'name', value: match[2].toLowerCase() });
    else tokens.push({ type: match[3] });
  }
  return tokens;
};

/** Turn a formula into a function of { key: percent }. Throws FormulaError with a plain message. */
export const compileFormula = (text, keys) => {
  if (!String(text ?? '').trim()) throw new FormulaError('Write a formula, for example 0.4*F + 0.6*Qz1.');
  if (text.length > MAX_FORMULA) throw new FormulaError(`Keep the formula under ${MAX_FORMULA} characters.`);
  const known = new Set(keys.map(key => key.toLowerCase()));
  const tokens = tokenize(text);
  let position = 0;
  const peek = () => tokens[position];
  const take = type => {
    const token = tokens[position];
    if (!token || token.type !== type) {
      throw new FormulaError(token ? 'The formula has something in the wrong place. Check its brackets and signs.' : 'The formula ends too early. Check its brackets and signs.');
    }
    position += 1;
    return token;
  };
  // expression = term (('+'|'-') term)* ; term = factor (('*'|'/') factor)* ; factor = number | name | name(args) | (expr) | -factor
  const expression = () => {
    let node = term();
    while (peek()?.type === '+' || peek()?.type === '-') {
      const op = take(peek().type).type;
      node = { op, left: node, right: term() };
    }
    return node;
  };
  const term = () => {
    let node = factor();
    while (peek()?.type === '*' || peek()?.type === '/') {
      const op = take(peek().type).type;
      node = { op, left: node, right: factor() };
    }
    return node;
  };
  const factor = () => {
    const token = peek();
    if (!token) throw new FormulaError('The formula ends too early. Check its brackets and signs.');
    if (token.type === '-') {
      take('-');
      return { op: 'neg', value: factor() };
    }
    if (token.type === 'number') return { op: 'num', value: take('number').value };
    if (token.type === '(') {
      take('(');
      const node = expression();
      take(')');
      return node;
    }
    if (token.type === 'name') {
      const name = take('name').value;
      if (peek()?.type === '(') {
        if (name !== 'max' && name !== 'min') throw new FormulaError(`The formula can only use max() and min(), not ${name}().`);
        take('(');
        const args = [expression()];
        while (peek()?.type === ',') {
          take(',');
          args.push(expression());
        }
        take(')');
        return { op: name, args };
      }
      if (!known.has(name)) throw new FormulaError(`The formula uses "${name}", which isn't one of this scheme's parts. Use: ${keys.join(', ')}.`);
      return { op: 'var', name };
    }
    throw new FormulaError('The formula has something in the wrong place. Check its brackets and signs.');
  };
  const tree = expression();
  if (position < tokens.length) throw new FormulaError('The formula has something in the wrong place. Check its brackets and signs.');
  const run = (node, values) => {
    switch (node.op) {
      case 'num': return node.value;
      case 'var': return values[node.name] ?? 0;
      case 'neg': return -run(node.value, values);
      case '+': return run(node.left, values) + run(node.right, values);
      case '-': return run(node.left, values) - run(node.right, values);
      case '*': return run(node.left, values) * run(node.right, values);
      case '/': return run(node.left, values) / run(node.right, values);
      case 'max': return Math.max(...node.args.map(arg => run(arg, values)));
      case 'min': return Math.min(...node.args.map(arg => run(arg, values)));
      default: return NaN;
    }
  };
  return values => {
    const lower = {};
    for (const [key, value] of Object.entries(values)) lower[key.toLowerCase()] = value;
    return run(tree, lower);
  };
};

// ---------- results ----------
const isScore = value => typeof value === 'number' && Number.isFinite(value);
const round1 = value => Math.round(value * 10) / 10;

/** A function from { partId: percent 0–100 } to the final %, or an error message. */
export const finalFunction = scheme => {
  if (scheme.mode === 'formula') {
    try {
      const run = compileFormula(scheme.formula, scheme.parts.map(item => item.key));
      return {
        // A course total can't go past 100%, even when a formula's weights add up to more
        final: percents => Math.min(100, Math.max(0, run(Object.fromEntries(scheme.parts.map(item => [item.key, percents[item.id] ?? 0]))))),
      };
    } catch (error) {
      if (error instanceof FormulaError) return { error: error.message };
      throw error;
    }
  }
  const totalWeight = scheme.parts.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0);
  if (!totalWeight) return { error: 'Give at least one part a weight above 0.' };
  return {
    final: percents => scheme.parts.reduce((sum, item) => sum + ((percents[item.id] ?? 0) / 100) * Math.max(0, Number(item.weight) || 0), 0) * (100 / totalWeight),
  };
};

/** The grade for a percentage, from a grade table (highest first). */
export const gradeFor = (percent, grades) => {
  if (!isScore(percent)) return null;
  const sorted = [...grades].sort((a, b) => b.min - a.min);
  return sorted.find(grade => percent >= grade.min - 1e-9) ?? sorted[sorted.length - 1] ?? null;
};

/**
 * Everything Padhai shows about one subject's marks.
 * scores: { partId: marks } (missing or blank means the exam hasn't happened yet).
 * Returns { error } for a broken scheme, otherwise:
 *  secured   – the final % if every pending exam scored 0
 *  best      – the final % if every pending exam scored full marks
 *  current   – how you're doing in the exams so far, as a % (null before any marks)
 *  grade     – the grade for `current`; final and finalGrade once every part has a mark
 *  needed    – for the target: { status: 'secured' | 'reachable' | 'out-of-reach' | 'no-target', parts: [{ part, marks }] }
 */
export const evaluate = (scheme, scores = {}, target = null) => {
  const fn = finalFunction(scheme);
  if (fn.error) return { error: fn.error };
  const percents = {};
  const entered = [];
  const pending = [];
  for (const item of scheme.parts) {
    const value = scores[item.id];
    if (isScore(value) && item.max > 0) {
      percents[item.id] = (Math.min(Math.max(value, 0), item.max) / item.max) * 100;
      entered.push(item);
    } else pending.push(item);
  }
  const withPending = percent => fn.final({ ...percents, ...Object.fromEntries(pending.map(item => [item.id, percent])) });
  const secured = withPending(0);
  const best = withPending(100);
  // "So far": weighted mode uses only the parts already marked; formula mode can't
  // split a formula into parts, so it shows the final % once everything is in
  let current = null;
  if (entered.length) {
    if (scheme.mode === 'formula') current = pending.length ? null : secured;
    else {
      const weight = entered.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0);
      current = weight ? entered.reduce((sum, item) => sum + (percents[item.id] / 100) * Math.max(0, Number(item.weight) || 0), 0) * (100 / weight) : null;
    }
  }
  const final = pending.length ? null : secured;
  return {
    secured: round1(secured),
    best: round1(best),
    current: current === null ? null : round1(current),
    grade: gradeFor(current, scheme.grades),
    final: final === null ? null : round1(final),
    finalGrade: gradeFor(final, scheme.grades),
    entered,
    pending,
    needed: neededFor(target, { secured, best, pending, withPending, final: fn.final, percents }),
  };
};

/**
 * Marks needed in each pending exam to reach `target` %, if you score the same % in each.
 * Finds that % by halving the range (it works for any formula that never goes down when
 * a mark goes up), then rounds each part up to whole marks and checks the result.
 */
const neededFor = (target, { secured, best, pending, withPending, final, percents }) => {
  if (!isScore(target)) return { status: 'no-target', parts: [] };
  if (secured >= target - 1e-9) return { status: 'secured', parts: [] };
  if (!pending.length || best < target - 1e-9) return { status: 'out-of-reach', parts: [] };
  let low = 0;
  let high = 100;
  for (let step = 0; step < 60; step++) {
    const middle = (low + high) / 2;
    if (withPending(middle) >= target - 1e-9) high = middle;
    else low = middle;
  }
  const marks = Object.fromEntries(pending.map(item => [item.id, Math.min(item.max, Math.ceil((high / 100) * item.max - 1e-6))]));
  // Whole marks can fall a hair short; add one mark at a time until the target is met
  const reaches = () => final({ ...percents, ...Object.fromEntries(pending.map(item => [item.id, (marks[item.id] / item.max) * 100])) }) >= target - 1e-9;
  for (let guard = 0; guard < 1000 && !reaches(); guard++) {
    const next = pending.find(item => marks[item.id] < item.max);
    if (!next) break;
    marks[next.id] += 1;
  }
  return { status: 'reachable', parts: pending.map(item => ({ part: item, marks: marks[item.id] })) };
};

/** Credits are optional: null means none were entered. 0 is a real answer: "doesn't count". */
export const hasCredits = subject => subject.credits !== null && subject.credits !== undefined && subject.credits !== '';

/** '3 credits', '1 credit', or '' when none were entered. */
export const creditsText = subject => (hasCredits(subject) ? `${subject.credits} credit${Number(subject.credits) === 1 ? '' : 's'}` : '');

/**
 * How much each of a term's subjects counts towards its SGPA or average.
 * With no credits entered anywhere, every subject counts the same. Once some have credits, the ones
 * without are left out, because guessing a number would give a wrong SGPA.
 * Returns { weighted, weightOf(subject), skipped: subjects left out }.
 */
export const creditWeights = subjects => {
  const weighted = subjects.some(subject => Number(subject.credits) > 0);
  return {
    weighted,
    weightOf: subject => (hasCredits(subject) ? Number(subject.credits) || 0 : weighted ? 0 : 1),
    skipped: weighted ? subjects.filter(subject => !hasCredits(subject)) : [],
  };
};

/** 'Maths has no credits, so it isn’t counted.' or '' when nothing is left out. */
export const skippedNote = skipped => {
  if (!skipped.length) return '';
  const names = skipped.map(subject => subject.name);
  const list = names.length > 3 ? `${names.length} subjects` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return names.length > 1 ? `${list} have no credits, so they aren’t counted.` : `${list} has no credits, so it isn’t counted.`;
};

/**
 * Credit-weighted grade point average over subjects that have a grade.
 * items: [{ credits, points }]. Returns { gpa, credits, count } or null when there's nothing to count.
 */
export const gpa = items => {
  const counted = items.filter(item => item.credits > 0 && isScore(item.points));
  const credits = counted.reduce((sum, item) => sum + item.credits, 0);
  if (!credits) return null;
  return { gpa: Math.round((counted.reduce((sum, item) => sum + item.credits * item.points, 0) / credits) * 100) / 100, credits, count: counted.length };
};

/** Credit-weighted average %, for terms measured in per cent. items: [{ credits, percent }]. */
export const averagePercent = items => {
  const counted = items.filter(item => item.credits > 0 && isScore(item.percent));
  const credits = counted.reduce((sum, item) => sum + item.credits, 0);
  if (!credits) return null;
  return { percent: round1(counted.reduce((sum, item) => sum + item.credits * item.percent, 0) / credits), credits, count: counted.length };
};

/** A number for display: at most one decimal place, no trailing ".0". */
export const formatNumber = value => (isScore(value) ? String(round1(value)) : '');

// ---------- Step B: every grade, and checking a scheme someone edited ----------

/** The grade tables a scheme can use, for the scheme editor. */
export const GRADE_TABLES = [
  { id: 'mu', name: 'Mumbai University 10-point (O, A+ … F)', grades: GRADES_MU },
  { id: 'iitm', name: 'IIT Madras BS (S, A … U)', grades: GRADES_IITM },
  { id: 'school', name: 'CBSE school (A1, A2 … E)', grades: GRADES_SCHOOL },
  { id: 'ca', name: 'CA: pass at 50% overall', grades: GRADES_CA },
  { id: 'none', name: 'No grades (marks and % only)', grades: [] },
];

/** Which of GRADE_TABLES a grade list is, or null if it's a custom one. */
export const gradeTableId = grades =>
  GRADE_TABLES.find(table => JSON.stringify(table.grades) === JSON.stringify(grades))?.id ?? null;

/**
 * Marks needed for every grade above 0%, highest first: [{ grade, needed }],
 * where needed is evaluate()'s needed object for that grade's minimum %.
 */
export const neededForGrades = (scheme, scores = {}) =>
  [...scheme.grades]
    .sort((a, b) => b.min - a.min)
    .filter(grade => grade.min > 0)
    .map(grade => ({ grade, needed: evaluate(scheme, scores, grade.min).needed }));

/** A formula key made from a part's name: letters and digits only, starting with a letter, not used yet. */
export const keyFor = (name, used = []) => {
  const taken = new Set(used.map(key => key.toLowerCase()));
  let base = String(name ?? '').replace(/[^A-Za-z0-9]/g, '').replace(/^[0-9]+/, '').slice(0, 12) || 'Part';
  if (['max', 'min'].includes(base.toLowerCase())) base = `${base}1`;
  let key = base;
  for (let count = 2; taken.has(key.toLowerCase()); count++) key = `${base}${count}`;
  return key;
};

export const MAX_PARTS = 12;
export const MAX_MARKS = 1000;

/**
 * Check a scheme from the editor. Returns a list of { field, message } (empty when it's fine).
 * field is 'name', 'parts', 'formula', or `part-<index>-<name|max|weight|key>`.
 */
export const checkScheme = scheme => {
  const errors = [];
  const add = (field, message) => errors.push({ field, message });
  if (!String(scheme.name ?? '').trim()) add('name', 'Give the scheme a name.');
  const parts = scheme.parts ?? [];
  if (!parts.length) add('parts', 'Add at least one exam.');
  if (parts.length > MAX_PARTS) add('parts', `A scheme can have up to ${MAX_PARTS} exams.`);
  const seenKeys = new Set();
  parts.forEach((item, index) => {
    if (!String(item.name ?? '').trim()) add(`part-${index}-name`, 'Name this exam.');
    if (!(Number.isFinite(item.max) && item.max > 0 && item.max <= MAX_MARKS)) add(`part-${index}-max`, `Enter marks from 1 to ${MAX_MARKS}.`);
    if (scheme.mode === 'formula') {
      const key = String(item.key ?? '');
      if (!/^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(key) || ['max', 'min'].includes(key.toLowerCase())) {
        add(`part-${index}-key`, 'Use a short name with letters and digits, starting with a letter.');
      } else if (seenKeys.has(key.toLowerCase())) add(`part-${index}-key`, `Another exam already uses ${key}.`);
      seenKeys.add(key.toLowerCase());
    } else if (!(Number.isFinite(item.weight) && item.weight >= 0 && item.weight <= MAX_MARKS)) {
      add(`part-${index}-weight`, `Enter a weight from 0 to ${MAX_MARKS}.`);
    }
  });
  if (errors.length) return errors;
  if (scheme.mode === 'formula') {
    try {
      const run = compileFormula(scheme.formula, parts.map(item => item.key));
      const top = run(Object.fromEntries(parts.map(item => [item.key, 100])));
      if (!Number.isFinite(top)) add('formula', 'The formula divides by zero. Check it.');
      else if (top < 1) add('formula', 'Full marks in every exam should give more than 0%. Check the formula.');
    } catch (error) {
      if (!(error instanceof FormulaError)) throw error;
      add('formula', error.message);
    }
  } else if (!parts.some(item => item.weight > 0)) add('parts', 'Give at least one exam a weight above 0.');
  return errors;
};

// ---------- Step C: trend over time, and a term goal shared out between subjects ----------

/**
 * How a subject's marks moved: after each date a mark was entered, the % across the exams
 * marked so far, each counting its weight (or equally, if none of them has a weight).
 * Returns [{ date, percent }] oldest first. Marks without a date are left out.
 */
export const trendPoints = (scheme, scores = {}, scoreDates = {}) => {
  const marked = scheme.parts.filter(item => isScore(scores[item.id]) && item.max > 0 && /^\d{4}-\d{2}-\d{2}$/.test(scoreDates[item.id] ?? ''));
  const dates = [...new Set(marked.map(item => scoreDates[item.id]))].sort();
  return dates.map(date => {
    const sofar = marked.filter(item => scoreDates[item.id] <= date);
    const weights = sofar.map(item => Math.max(0, Number(item.weight) || 0));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const share = (item, index) => (total ? weights[index] / total : 1 / sofar.length);
    const percent = sofar.reduce((sum, item, index) => sum + (Math.min(scores[item.id], item.max) / item.max) * 100 * share(item, index), 0);
    return { date, percent: round1(percent) };
  });
};

/**
 * The credit-weighted average of several subjects' trends: on each date, every subject
 * with a mark by then counts its latest %. items: [{ credits, points: [{ date, percent }] }].
 */
export const overallTrend = items => {
  const dates = [...new Set(items.flatMap(item => item.points.map(point => point.date)))].sort();
  return dates.flatMap(date => {
    const latest = items
      .map(item => ({ credits: item.credits, point: item.points.filter(point => point.date <= date).at(-1) }))
      .filter(item => item.point && item.credits > 0);
    const credits = latest.reduce((sum, item) => sum + item.credits, 0);
    if (!credits) return [];
    return [{ date, percent: round1(latest.reduce((sum, item) => sum + item.credits * item.point.percent, 0) / credits) }];
  });
};

/**
 * Share a term goal out between its subjects: one level to aim for in every subject still open.
 * goal: { kind: 'gpa' | 'pct', target }. subjects: [{ id, credits, scheme, scores }].
 * Every subject keeps what it has: a finished subject counts its final %, and an open one
 * can't go below what it has secured or above its best possible.
 * Returns { status: 'secured' | 'reachable' | 'out-of-reach' | 'empty', level, result, best, subjects: [{ id, state, target }] }
 *  level   – the % to aim for in open subjects (null if secured or out of reach)
 *  result  – the GPA or average % that plan gives; best – the most that's still possible
 *  state   – 'finished' | 'secured' (already at the level) | 'aim' (target = % to aim for) | 'short' (can't reach the level)
 */
export const planGoal = (goal, subjects) => {
  const rows = subjects
    .filter(subject => Number(subject.credits) > 0)
    .map(subject => {
      const outcome = evaluate(subject.scheme, subject.scores ?? {}, null);
      return outcome.error ? null : { subject, outcome, credits: Number(subject.credits) };
    })
    .filter(Boolean);
  if (!rows.length) return { status: 'empty', level: null, result: null, best: null, subjects: [] };
  const isGpa = goal.kind === 'gpa';
  // Each open subject's grade threshold at or above a level, within what it can still reach
  const aimFor = (row, level) => {
    if (!row.outcome.pending.length) return row.outcome.final;
    const wanted = isGpa ? [...row.subject.scheme.grades].map(grade => grade.min).filter(min => min >= level - 1e-9).sort((a, b) => a - b)[0] ?? 100 : level;
    return Math.min(Math.max(wanted, row.outcome.secured), row.outcome.best);
  };
  const score = level => {
    const credits = rows.reduce((sum, row) => sum + row.credits, 0);
    const total = rows.reduce((sum, row) => {
      const percent = aimFor(row, level);
      return sum + row.credits * (isGpa ? gradeFor(percent, row.subject.scheme.grades)?.points ?? 0 : percent);
    }, 0);
    return total / credits;
  };
  const shown = value => (isGpa ? Math.round(value * 100) / 100 : round1(value));
  const reaches = level => score(level) >= goal.target - 1e-9;
  const describe = (status, level) => ({
    status,
    level,
    result: level === null ? null : shown(score(level)),
    best: shown(score(100)),
    subjects: rows.map(row => {
      if (!row.outcome.pending.length) return { id: row.subject.id, state: 'finished', target: null };
      if (level === null) return { id: row.subject.id, state: status === 'secured' ? 'secured' : 'short', target: null };
      const wanted = isGpa ? [...row.subject.scheme.grades].map(grade => grade.min).filter(min => min >= level - 1e-9).sort((a, b) => a - b)[0] ?? 100 : level;
      if (row.outcome.secured >= wanted - 1e-9) return { id: row.subject.id, state: 'secured', target: null };
      if (row.outcome.best < wanted - 1e-9) return { id: row.subject.id, state: 'short', target: null };
      return { id: row.subject.id, state: 'aim', target: wanted };
    }),
  });
  if (reaches(0)) return describe('secured', null);
  if (!reaches(100)) return describe('out-of-reach', null);
  if (isGpa) {
    // Try each grade boundary from the lowest up: the first that reaches the goal is the plan
    const levels = [...new Set(rows.flatMap(row => row.subject.scheme.grades.map(grade => grade.min)))].filter(min => min > 0).sort((a, b) => a - b);
    return describe('reachable', levels.find(reaches) ?? 100);
  }
  let low = 0;
  let high = 100;
  for (let step = 0; step < 50; step++) {
    const middle = (low + high) / 2;
    if (reaches(middle)) high = middle;
    else low = middle;
  }
  // Whole per cents are easier to aim for
  const whole = Math.min(100, Math.ceil(high - 1e-6));
  return describe('reachable', reaches(whole) ? whole : high);
};
