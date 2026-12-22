/* ---------- block editor: v1's "/" blocks for notes and topic notes ---------- */
// Each line of a note is a block (see js/blocks.js). Type / at the start of a line for the
// menu, Enter starts a new block (bullets and to-dos carry on), Backspace at the start turns a
// block back into text and then joins it to the one above, Up and Down move between blocks.
//
// Saving redraws the whole page, which would move the cursor while you type, so the editor
// saves when you leave it, tick a to-do, switch tabs or go to another page: the same
// moments the old note box saved at. "Edit as plain text" brings back the old box.
import { esc } from '../ui.js';
import { kindLabel, parseBlocks, shortcutFor, slashMatches, writeBlocks } from '../blocks.js';

const PLACEHOLDER = 'Write something, or press / for commands';

// contenteditable="plaintext-only" keeps typed and pasted text plain. Older Firefox doesn't
// know it (the box would be read-only there), so it gets "true" and the paste handler keeps
// text plain. Text is only ever read with textContent and written with esc().
const EDITABLE = (() => {
  if (typeof document === 'undefined') return 'true';
  const probe = document.createElement('div');
  try {
    probe.contentEditable = 'plaintext-only';
  } catch {
    return 'true';
  }
  return probe.contentEditable === 'plaintext-only' ? 'plaintext-only' : 'true';
})();

// Editors shown as a plain text box, for this visit only
const plainMode = new Set();

// The save functions of the editors on screen, so leaving the tab or the page saves them all
const live = new Map();
const flushAll = () => {
  for (const [editor, flush] of [...live]) if (!flush()) live.delete(editor);
};

// A click that moved focus out of the editor must reach its button before the page redraws
let pointerDown = false;
const afterPointer = [];
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
  const release = () => {
    pointerDown = false;
    // After the click that follows this pointerup
    setTimeout(() => afterPointer.splice(0).forEach(run => run()), 0);
  };
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    // The plain box saves on its change event, which leaving it fires
    if (document.activeElement?.dataset?.blockPlain) document.activeElement.blur();
    flushAll();
  });
  // Runs before app.js draws the next page, while this editor is still on screen
  window.addEventListener('hashchange', flushAll);
  window.addEventListener('pagehide', flushAll);
}

/* ---------- drawing ---------- */

const blockHtml = (id, block, index) => {
  const blockId = `${id}-b${index}`;
  if (block.kind === 'd') {
    return `<div class="blk blk-d" data-kind="d" id="${blockId}" tabindex="0" role="separator" aria-label="Divider. Backspace removes it"><hr aria-hidden="true"></div>`;
  }
  const mark =
    block.kind === 't'
      ? `<input type="checkbox" class="blk-check" id="${blockId}-check" aria-labelledby="${blockId}"${block.done ? ' checked' : ''}>`
      : block.kind === 'b'
        ? '<span class="blk-mark" aria-hidden="true">•</span>'
        : '';
  const placeholder = block.kind === 'p' ? PLACEHOLDER : kindLabel(block.kind);
  return `<div class="blk blk-${block.kind}${block.done ? ' is-done' : ''}" data-kind="${block.kind}">${mark}<div class="blk-text" id="${blockId}" contenteditable="${EDITABLE}" role="textbox" aria-label="${kindLabel(block.kind)}" spellcheck="true" data-placeholder="${placeholder}"${block.text ? '' : ' data-blank'}>${esc(block.text)}</div></div>`;
};

const blocksHtml = (id, blocks) => blocks.map((block, index) => blockHtml(id, block, index)).join('');

const modeButton = (id, plain) =>
  `<button type="button" class="link-btn block-mode" id="${id}-mode" data-block-mode="${id}">${plain ? 'Back to blocks' : 'Edit as plain text'}</button>`;

/**
 * The editor for one piece of text. `id` names it (and the plain box is `<id>-plain`);
 * `max` caps what's saved. Bind it with bindBlockEditor() in the page's mount().
 */
export const blockEditor = ({ id, text, label, placeholder = PLACEHOLDER, max }) => {
  if (plainMode.has(id)) {
    return `
      <div class="field block-field">
        <div class="block-field-head"><label for="${id}-plain">${esc(label)}</label>${modeButton(id, true)}</div>
        <textarea id="${id}-plain" class="block-plain" data-block-plain="${id}" rows="14" maxlength="${max}" placeholder="${esc(placeholder)}">${esc(text)}</textarea>
      </div>`;
  }
  const blocks = parseBlocks(text);
  return `
    <div class="field block-field">
      <div class="block-field-head"><span class="field-label" id="${id}-label">${esc(label)}</span>${modeButton(id, false)}</div>
      <div class="block-editor${blocks.length === 1 ? ' is-single' : ''}" id="${id}" data-block-editor role="group" aria-labelledby="${id}-label" aria-describedby="${id}-tip">
        <div class="blocks" data-blocks>${blocksHtml(id, blocks)}</div>
        <div class="slash-menu" id="${id}-menu" role="listbox" aria-label="Turn this line into" hidden></div>
      </div>
      <p class="sr-only" id="${id}-tip">Each line is a block. Type a slash at the start of an empty line to make a heading, bullet, to-do, quote or divider.</p>
    </div>`;
};

/* ---------- the caret ---------- */

const textOf = box => (box ? box.textContent.replace(/\n$/, '').replace(/\r?\n/g, ' ') : '');

/** Where the selection is inside a block's box: { start, end }, or null. */
const caretIn = box => {
  const selection = getSelection();
  if (!selection.rangeCount || !box.contains(selection.anchorNode)) return null;
  const range = selection.getRangeAt(0);
  const before = document.createRange();
  before.selectNodeContents(box);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return { start, end: start + range.toString().length };
};

const setCaret = (box, offset) => {
  const range = document.createRange();
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  let left = Math.max(0, offset);
  let node = walker.nextNode();
  while (node && left > node.length) {
    left -= node.length;
    node = walker.nextNode();
  }
  if (node) range.setStart(node, left);
  else {
    range.selectNodeContents(box);
    range.collapse(false);
  }
  range.collapse(true);
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
};

/** Is the caret on the first (or last) line of a block that wraps over several? */
const onEdgeLine = (box, edge) => {
  const selection = getSelection();
  const caret = caretIn(box);
  const length = textOf(box).length;
  if (!selection.rangeCount || !caret) return true;
  if (edge === 'first' && caret.start === 0) return true;
  if (edge === 'last' && caret.end === length) return true;
  const range = selection.getRangeAt(0).cloneRange();
  range.collapse(edge === 'first');
  const rect = range.getClientRects()[0];
  if (!rect) return false;
  const boxRect = box.getBoundingClientRect();
  const line = parseFloat(getComputedStyle(box).lineHeight) || 24;
  return edge === 'first' ? rect.top - boxRect.top < line * 0.75 : boxRect.bottom - rect.bottom < line * 0.75;
};

/* ---------- binding ---------- */

/** The plain text box, saved on change like the old one. */
const bindPlain = (root, id, max, onSave) => {
  root.addEventListener('change', event => {
    if (event.target.dataset?.blockPlain === id) onSave(event.target.value.slice(0, max));
  });
};

/**
 * Make the editor `id` inside root work. onSave(text) gets the whole text whenever it's
 * saved; it should write it with edit(), which redraws the page.
 */
export const bindBlockEditor = (root, { id, max, onSave }) => {
  root.addEventListener('click', event => {
    if (!event.target.closest(`[data-block-mode="${id}"]`)) return;
    flushAll();
    if (plainMode.has(id)) plainMode.delete(id);
    else plainMode.add(id);
    window.dispatchEvent(new Event('padhai:redraw'));
    document.getElementById(`${id}-mode`)?.focus();
  });
  if (plainMode.has(id)) {
    bindPlain(root, id, max, onSave);
    return;
  }
  const editor = root.querySelector(`#${id}`);
  if (!editor) return;
  const list = editor.querySelector('[data-blocks]');
  const menu = editor.querySelector('.slash-menu');
  let dirty = false;
  let open = null; // the "/" menu: { box, matches, active }

  const rows = () => [...list.querySelectorAll('.blk')];
  const read = () =>
    rows().map(row => ({
      kind: row.dataset.kind,
      text: textOf(row.querySelector('.blk-text')),
      done: row.querySelector('.blk-check')?.checked ?? false,
    }));
  const lengthNow = () => writeBlocks(read()).length;

  const focusBlock = (index, offset = 'end') => {
    const row = rows()[Math.max(0, Math.min(index, rows().length - 1))];
    if (!row) return;
    const box = row.querySelector('.blk-text');
    if (!box) {
      row.focus();
      return;
    }
    box.focus();
    setCaret(box, offset === 'end' ? textOf(box).length : offset);
  };

  /** Draw the blocks again after a change of shape, and put the caret back. */
  const paint = (blocks, index, offset) => {
    if (!blocks.length) blocks.push({ kind: 'p', text: '', done: false });
    list.innerHTML = blocksHtml(id, blocks);
    editor.classList.toggle('is-single', blocks.length === 1);
    dirty = true;
    focusBlock(index, offset);
  };

  const flush = () => {
    if (!editor.isConnected) return false;
    if (!dirty) return true;
    dirty = false;
    closeMenu();
    // Saving redraws the page; come back to the same place in the same block
    const active = editor.contains(document.activeElement) ? document.activeElement : null;
    const back = active && { id: active.id, offset: active.matches('.blk-text') ? caretIn(active)?.start : null };
    onSave(writeBlocks(read(), max));
    if (back?.id) {
      const again = document.getElementById(back.id);
      again?.focus();
      if (again && back.offset != null) setCaret(again, back.offset);
    }
    return true;
  };
  for (const shown of live.keys()) if (!shown.isConnected) live.delete(shown);
  live.set(editor, flush);

  /* ----- the "/" menu ----- */

  const closeMenu = () => {
    if (!open) return;
    open.box.removeAttribute('aria-activedescendant');
    open.box.removeAttribute('aria-controls');
    open.box.setAttribute('aria-expanded', 'false');
    menu.hidden = true;
    menu.innerHTML = '';
    open = null;
  };

  const showMenu = () => {
    menu.innerHTML = open.matches
      .map(
        (kind, index) => `
        <div class="slash-opt${index === open.active ? ' is-active' : ''}" role="option" id="${id}-opt-${kind.id}" data-pick="${kind.id}" aria-selected="${index === open.active}">
          <span class="slash-name">${kind.label}</span><span class="slash-hint">${kind.hint}</span>
        </div>`,
      )
      .join('');
    const row = open.box.closest('.blk');
    menu.style.top = `${row.offsetTop + row.offsetHeight + 4}px`;
    menu.hidden = false;
    open.box.setAttribute('aria-controls', menu.id);
    open.box.setAttribute('aria-expanded', 'true');
    open.box.setAttribute('aria-activedescendant', `${id}-opt-${open.matches[open.active].id}`);
    menu.scrollIntoView?.({ block: 'nearest' });
    // Near the end of the page there may be no room below (a phone's bottom bar covers the
    // last part): then the menu opens above the line instead
    const bar = document.querySelector('.bottombar');
    const floor = (bar?.getClientRects().length ? bar.getBoundingClientRect().top : innerHeight) - 8;
    const rowTop = row.getBoundingClientRect().top;
    if (menu.getBoundingClientRect().bottom > floor && rowTop - menu.offsetHeight - 4 > 64) {
      menu.style.top = `${row.offsetTop - menu.offsetHeight - 4}px`;
    }
    menu.querySelector('.is-active')?.scrollIntoView?.({ block: 'nearest' });
  };

  const pick = kindId => {
    if (!open) return;
    const index = rows().indexOf(open.box.closest('.blk'));
    closeMenu();
    const blocks = read();
    if (kindId === 'd') {
      blocks.splice(index, 1, { kind: 'd', text: '', done: false }, { kind: 'p', text: '', done: false });
      paint(blocks, index + 1, 0);
    } else {
      blocks[index] = { kind: kindId, text: '', done: false };
      paint(blocks, index, 0);
    }
  };

  /* ----- changes of shape ----- */

  const split = box => {
    const index = rows().indexOf(box.closest('.blk'));
    const blocks = read();
    const current = blocks[index];
    const text = current.text;
    const caret = caretIn(box) ?? { start: text.length, end: text.length };
    // Enter on an empty bullet or to-do ends the list
    if ((current.kind === 'b' || current.kind === 't') && !text) {
      blocks[index] = { kind: 'p', text: '', done: false };
      paint(blocks, index, 0);
      return;
    }
    // "---" on its own line becomes a divider
    if (current.kind === 'p' && text === '---') {
      blocks.splice(index, 1, { kind: 'd', text: '', done: false }, { kind: 'p', text: '', done: false });
      paint(blocks, index + 1, 0);
      return;
    }
    // Enter at the start of a line opens an empty line above it
    if (caret.start === 0 && text) {
      blocks.splice(index, 0, { kind: 'p', text: '', done: false });
      paint(blocks, index + 1, 0);
      return;
    }
    const next = current.kind === 'b' || current.kind === 't' ? current.kind : 'p';
    current.text = text.slice(0, caret.start);
    blocks.splice(index + 1, 0, { kind: next, text: text.slice(caret.end), done: false });
    paint(blocks, index + 1, 0);
  };

  const backspaceAtStart = index => {
    const blocks = read();
    const current = blocks[index];
    if (current.kind !== 'p') {
      blocks[index] = { kind: 'p', text: current.text, done: false };
      paint(blocks, index, 0);
      return true;
    }
    if (index === 0) return false;
    const previous = blocks[index - 1];
    if (previous.kind === 'd') {
      blocks.splice(index - 1, 1);
      paint(blocks, index - 1, 0);
      return true;
    }
    const join = previous.text.length;
    previous.text += current.text;
    blocks.splice(index, 1);
    paint(blocks, index - 1, join);
    return true;
  };

  const removeDivider = (index, step) => {
    const blocks = read();
    blocks.splice(index, 1);
    paint(blocks, step < 0 ? index - 1 : index, step < 0 ? 'end' : 0);
  };

  /* ----- typing and keys ----- */

  list.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const row = event.target.closest('.blk');
    if (!row || event.target.matches('.blk-check')) return;
    const index = rows().indexOf(row);
    const count = rows().length;

    if (open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        open.active = (open.active + step + open.matches.length) % open.matches.length;
        showMenu();
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        pick(open.matches[open.active].id);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
        return;
      }
    }

    if (row.dataset.kind === 'd') {
      if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        removeDivider(index, event.key === 'Backspace' ? -1 : 1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const blocks = read();
        blocks.splice(index + 1, 0, { kind: 'p', text: '', done: false });
        paint(blocks, index + 1, 0);
      } else if (event.key === 'ArrowUp' && index > 0) {
        event.preventDefault();
        focusBlock(index - 1, 'end');
      } else if (event.key === 'ArrowDown' && index < count - 1) {
        event.preventDefault();
        focusBlock(index + 1, 0);
      }
      return;
    }

    const box = event.target.closest('.blk-text');
    if (!box) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      split(box);
    } else if (event.key === 'Backspace') {
      const caret = caretIn(box);
      if (caret && caret.start === 0 && caret.end === 0 && backspaceAtStart(index)) event.preventDefault();
    } else if (event.key === 'ArrowUp' && index > 0 && onEdgeLine(box, 'first')) {
      event.preventDefault();
      focusBlock(index - 1, 'end');
    } else if (event.key === 'ArrowDown' && index < count - 1 && onEdgeLine(box, 'last')) {
      event.preventDefault();
      focusBlock(index + 1, 0);
    }
  });

  // Phone keyboards don't always send key names, so Enter and the length cap are caught here too
  list.addEventListener('beforeinput', event => {
    const box = event.target.closest?.('.blk-text');
    if (!box) return;
    if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
      event.preventDefault();
      if (open) pick(open.matches[open.active].id);
      else split(box);
    } else if (event.inputType.startsWith('insert') && event.inputType !== 'insertFromPaste' && lengthNow() >= max) {
      event.preventDefault();
    }
  });

  list.addEventListener('input', event => {
    const box = event.target.closest('.blk-text');
    if (!box) return;
    dirty = true;
    const text = textOf(box);
    box.toggleAttribute('data-blank', !text);
    const row = box.closest('.blk');
    const index = rows().indexOf(row);
    // "- ", "# ", "> " or "[] " at the start of a text line turns it into that block
    const shortcut = row.dataset.kind === 'p' ? shortcutFor(text) : null;
    if (shortcut) {
      const caret = caretIn(box)?.start ?? text.length;
      const blocks = read();
      blocks[index] = { kind: shortcut.kind, text: text.slice(shortcut.cut), done: false };
      closeMenu();
      paint(blocks, index, Math.max(0, caret - shortcut.cut));
      return;
    }
    const slash = /^\/([\w-]*)$/.exec(text);
    const matches = slash ? slashMatches(slash[1]) : [];
    if (!matches.length) {
      closeMenu();
      return;
    }
    open = { box, matches, active: 0 };
    showMenu();
  });

  // Paste as plain text; several lines become several blocks
  list.addEventListener('paste', event => {
    const box = event.target.closest('.blk-text');
    if (!box) return;
    event.preventDefault();
    const room = Math.max(0, max - lengthNow());
    const pasted = (event.clipboardData?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n').slice(0, room);
    if (!pasted) return;
    const index = rows().indexOf(box.closest('.blk'));
    const blocks = read();
    const current = blocks[index];
    const caret = caretIn(box) ?? { start: current.text.length, end: current.text.length };
    const before = current.text.slice(0, caret.start);
    const after = current.text.slice(caret.end);
    const lines = parseBlocks(pasted);
    // One plain line goes in where the caret is
    if (lines.length === 1 && lines[0].kind === 'p') {
      current.text = before + pasted + after;
      paint(blocks, index, before.length + pasted.length);
      return;
    }
    current.text = before;
    // An empty text line takes the first pasted line as it is; a plain first line joins the
    // text before the caret; a pasted bullet or heading starts a line of its own
    if (!before && current.kind === 'p') Object.assign(current, lines.shift());
    else if (lines[0].kind === 'p') current.text += lines.shift().text;
    if (!lines.length) {
      const caretAt = current.text.length;
      current.text += after;
      paint(blocks, index, caretAt);
      return;
    }
    const last = lines[lines.length - 1];
    const caretAt = last.text.length;
    if (last.kind === 'd') lines.push({ kind: 'p', text: after, done: false });
    else last.text += after;
    blocks.splice(index + 1, 0, ...lines);
    paint(blocks, index + lines.length, last.kind === 'd' ? 0 : caretAt);
  });

  // Ticking a to-do saves straight away
  list.addEventListener('change', event => {
    if (!event.target.matches('.blk-check')) return;
    event.target.closest('.blk').classList.toggle('is-done', event.target.checked);
    dirty = true;
    flush();
  });

  menu.addEventListener('mousedown', event => event.preventDefault());
  menu.addEventListener('click', event => {
    const option = event.target.closest('[data-pick]');
    if (option) pick(option.dataset.pick);
  });

  editor.addEventListener('focusout', event => {
    if (event.relatedTarget && editor.contains(event.relatedTarget)) return;
    const leave = () => {
      if (editor.isConnected && !editor.contains(document.activeElement)) flush();
    };
    if (pointerDown) afterPointer.push(leave);
    else setTimeout(leave, 0);
    closeMenu();
  });
};
