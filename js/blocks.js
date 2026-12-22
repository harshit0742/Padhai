/* ---------- blocks: v1's "/" blocks, kept as plain text ---------- */
// No DOM. A note is still one piece of text, and each line of it is one block:
//
//   # Heading      - Bullet      [ ] To-do      [x] Done to-do      > Quote      ---
//
// Anything else is plain text. Keeping text (not a list of objects) means search,
// backups, sync and old notes work as before, and nothing has to be migrated.
// A line read and written back comes out exactly the same.

export const BLOCK_KINDS = [
  { id: 'p', label: 'Text', hint: 'Just start writing', words: ['text', 'paragraph', 'plain'] },
  { id: 'h', label: 'Heading', hint: 'A title for a part', words: ['heading', 'title', 'h1'] },
  { id: 'b', label: 'Bullet', hint: 'A point in a list', words: ['bullet', 'list', 'point'] },
  { id: 't', label: 'To-do', hint: 'Something to tick off', words: ['to-do', 'todo', 'task', 'checkbox'] },
  { id: 'q', label: 'Quote', hint: 'A line that stands out', words: ['quote', 'callout'] },
  { id: 'd', label: 'Divider', hint: 'A line between parts', words: ['divider', 'line', 'hr', 'rule'] },
];

export const kindLabel = kind => BLOCK_KINDS.find(item => item.id === kind)?.label ?? 'Text';

const PREFIX = { h: '# ', b: '- ', q: '> ' };

/** One saved line → { kind, text, done }. */
export const readLine = line => {
  if (line === '---') return { kind: 'd', text: '', done: false };
  const todo = /^\[( |x)\] /.exec(line);
  if (todo) return { kind: 't', text: line.slice(4), done: todo[1] === 'x' };
  for (const [kind, prefix] of Object.entries(PREFIX)) {
    if (line.startsWith(prefix)) return { kind, text: line.slice(prefix.length), done: false };
  }
  return { kind: 'p', text: line, done: false };
};

/** One block → its saved line. New lines inside a block become spaces. */
export const writeLine = block => {
  const text = String(block.text ?? '').replace(/\r?\n/g, ' ');
  if (block.kind === 'd') return '---';
  if (block.kind === 't') return `[${block.done ? 'x' : ' '}] ${text}`;
  return (PREFIX[block.kind] ?? '') + text;
};

/** A note's text → its blocks. Empty text is one empty text block, so there's somewhere to type. */
export const parseBlocks = text => String(text ?? '').replace(/\r\n?/g, '\n').split('\n').map(readLine);

/** Blocks → the text that's saved, cut to max characters. */
export const writeBlocks = (blocks, max = Infinity) => blocks.map(writeLine).join('\n').slice(0, max);

/**
 * What the "/" menu shows for what's typed after the slash. Every kind for a bare "/",
 * otherwise the kinds whose name or another word for it starts with what's typed.
 */
export const slashMatches = query => {
  const wanted = String(query ?? '').trim().toLowerCase();
  if (!wanted) return BLOCK_KINDS;
  return BLOCK_KINDS.filter(kind => [kind.label.toLowerCase(), ...kind.words].some(word => word.startsWith(wanted)));
};

/**
 * Markdown-style shortcuts while typing in a text block: "# ", "- ", "> ", "[] " and "[ ] "
 * at the start turn it into that kind. Returns { kind, cut } or null.
 */
export const shortcutFor = text => {
  if (/^\[ ?\] /.test(text)) return { kind: 't', cut: text.indexOf(']') + 2 };
  for (const [kind, prefix] of Object.entries(PREFIX)) if (text.startsWith(prefix)) return { kind, cut: prefix.length };
  return null;
};

/** The words of a note without the block marks, for previews and titles. Dividers are left out. */
export const plainLines = text =>
  parseBlocks(text)
    .filter(block => block.kind !== 'd')
    .map(block => block.text);
