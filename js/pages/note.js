/* ---------- note: write one note (#note/<id>) ---------- */
import { esc, pageLayout } from '../ui.js';
import { nice, today } from '../dates.js';
import { S, edit } from '../store.js';
import { icon } from '../icons.js';
import { MAX_NOTE_BODY, MAX_NOTE_TITLE, noteTitle } from '../materials.js';
import { subjectOptions } from '../features/materials-ui.js';
import { bindBlockEditor, blockEditor } from '../features/block-editor.js';

// When the student switches tabs or closes the app mid-sentence, leave the box so its
// change event fires and the note is saved. Runs once, when this module loads.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && document.activeElement?.dataset?.noteField) document.activeElement.blur();
});

const missing = () =>
  pageLayout(
    { title: 'Note not found', iconName: 'notes', help: 'It may have been deleted.', action: { label: 'Back to Notes', id: 'go-notes', href: '#notes' } },
    '',
  );

const save = (noteId, field, value) => {
  const note = S.notes.find(item => item.id === noteId);
  if (!note) return;
  const clean = field === 'title' ? value.trim().slice(0, MAX_NOTE_TITLE) : field === 'body' ? value.slice(0, MAX_NOTE_BODY) : value || null;
  if (note[field] === clean) return;
  edit(state => {
    const target = state.notes.find(item => item.id === noteId);
    target[field] = clean;
    target.updated = today();
  });
};

export default {
  title: (state, [noteId]) => {
    const note = state.notes.find(item => item.id === noteId);
    return note ? noteTitle(note) : 'Note not found';
  },
  iconName: 'notes',
  render: (state, [noteId]) => {
    const note = state.notes.find(item => item.id === noteId);
    if (!note) return missing();
    return pageLayout(
      { title: noteTitle(note), iconName: 'notes', help: 'Your note saves by itself whenever you click away. Type / at the start of a line for a heading, bullet, to-do, quote or divider.' },
      `<section class="card note-editor" aria-label="Note">
        <a class="back-link" href="#notes">${icon('back')}<span>Notes</span></a>
        <div class="field-row note-head">
          <div class="field">
            <label for="note-title">Title</label>
            <input id="note-title" data-note-field="title" value="${esc(note.title)}" maxlength="${MAX_NOTE_TITLE}" autocomplete="off">
          </div>
          <div class="field">
            <label for="note-subject">Subject</label>
            <select id="note-subject" data-note-field="subjectId">${subjectOptions(state, note.subjectId)}</select>
          </div>
        </div>
        ${blockEditor({ id: 'note-body', text: note.body, label: 'Note', max: MAX_NOTE_BODY, placeholder: 'Write anything: definitions, steps, a worked example…' })}
        <div class="note-foot">
          <span class="home-note" data-testid="note-updated">Edited ${esc(nice(note.updated))}</span>
          <button type="button" class="btn danger" id="delete-note" data-action="delete-note">Delete note</button>
        </div>
      </section>`,
    );
  },
  mount: (root, [noteId]) => {
    bindBlockEditor(root, { id: 'note-body', max: MAX_NOTE_BODY, onSave: text => save(noteId, 'body', text) });
    root.addEventListener('change', event => {
      const field = event.target.dataset?.noteField;
      if (field) save(noteId, field, event.target.value);
    });
    root.addEventListener('click', event => {
      if (!event.target.closest('[data-action=delete-note]')) return;
      const note = S.notes.find(item => item.id === noteId);
      if (!note) return;
      location.hash = '#notes';
      edit(state => {
        state.notes = state.notes.filter(item => item.id !== noteId);
      }, `Deleted ${noteTitle(note)}`);
    });
  },
};
