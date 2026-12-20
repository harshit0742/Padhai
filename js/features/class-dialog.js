/* ---------- class dialog: add and edit a class in the weekly timetable ---------- */
import { dialog, esc, field, fieldError } from '../ui.js';
import { S, edit, newId } from '../store.js';
import { currentTerm } from './terms.js';
import { DAYS, MAX_CLASS_NAME, MAX_ROOM, MAX_SLOTS, checkSlot, clashes, makeSlot, niceTime, slotTitle } from '../timetable.js';

const subjectOptions = (state, chosenId) => {
  const term = currentTerm(state);
  const subjects = state.subjects.filter(subject => subject.termId === term.id || subject.id === chosenId);
  return `${subjects.map(subject => `<option value="${esc(subject.id)}"${subject.id === chosenId ? ' selected' : ''}>${esc(subject.name)}</option>`).join('')}
    <option value=""${chosenId ? '' : ' selected'}>Something else (type a name)</option>`;
};

const classForm = (slot, state) => `
  <div class="field">
    <label for="class-subject">Subject</label>
    <select id="class-subject" name="subjectId">${subjectOptions(state, slot.subjectId)}</select>
  </div>
  <div id="class-name-field"${slot.subjectId ? ' hidden' : ''}>
    ${field({ id: 'class-name', name: 'name', label: 'Class name', value: slot.name, attrs: `maxlength="${MAX_CLASS_NAME}" placeholder="Workshop, Library hour, Mentoring"` })}
  </div>
  <div class="field">
    <label for="class-day">Day</label>
    <select id="class-day" name="day">${DAYS.map((name, index) => `<option value="${index}"${index === slot.day ? ' selected' : ''}>${name}</option>`).join('')}</select>
  </div>
  <div class="field-row">
    ${field({ id: 'class-start', name: 'start', label: 'Starts', type: 'time', value: slot.start })}
    ${field({ id: 'class-end', name: 'end', label: 'Ends', type: 'time', value: slot.end ?? '' })}
  </div>
  ${field({ id: 'class-room', name: 'room', label: 'Room (optional)', value: slot.room, attrs: `maxlength="${MAX_ROOM}" placeholder="Room 402, Lab 3"` })}
  <p class="field-hint class-clash" id="class-clash" role="status" hidden></p>`;

const readForm = (form, existing) =>
  makeSlot(
    {
      day: form.elements.day.value,
      start: form.elements.start.value,
      end: form.elements.end.value,
      subjectId: form.elements.subjectId.value,
      name: form.elements.subjectId.value ? '' : form.elements.name.value,
      room: form.elements.room.value,
      uid: existing?.uid,
    },
    existing?.id ?? 'new',
  );

/** Open the add class dialog, or the edit dialog for one class. defaults: { day, start }. */
export const openClassDialog = ({ slotId, defaults = {} } = {}) => {
  const existing = S.slots.find(item => item.id === slotId);
  const term = currentTerm(S);
  const firstSubject = S.subjects.find(subject => subject.termId === term.id)?.id ?? null;
  const start = existing ?? makeSlot({ day: 0, start: '09:00', end: '10:00', subjectId: firstSubject, ...defaults }, 'new');
  dialog({
    title: existing ? 'Edit class' : 'Add class',
    submitLabel: existing ? 'Save' : 'Add class',
    deleteLabel: 'Delete class',
    body: classForm(start, S),
    mount: form => {
      // A friendly warning when the class overlaps another one. It doesn't stop saving:
      // colleges do run two batches' labs at the same time.
      const update = () => {
        form.querySelector('#class-name-field').hidden = Boolean(form.elements.subjectId.value);
        const slot = readForm(form, existing);
        const box = form.querySelector('#class-clash');
        const others = slot.start ? clashes(S.slots, slot) : [];
        box.hidden = !others.length;
        box.textContent = others.length
          ? `This overlaps ${others.map(other => `${slotTitle(other, S.subjects)} (${niceTime(other.start)})`).join(' and ')}. You can still save it.`
          : '';
      };
      form.addEventListener('input', update);
      form.addEventListener('change', update);
      update();
    },
    onSubmit: form => {
      const slot = readForm(form, existing);
      const errors = checkSlot(slot);
      const errorFor = name => errors.find(error => error.field === name)?.message ?? '';
      const ok = [fieldError(form, 'name', errorFor('name')), fieldError(form, 'start', errorFor('start')), fieldError(form, 'end', errorFor('end'))];
      if (ok.includes(false)) return false;
      if (!existing) {
        if (S.slots.length >= MAX_SLOTS) {
          fieldError(form, 'start', `You have ${MAX_SLOTS} classes, the most Padhai keeps. Delete some to add more.`);
          return false;
        }
        slot.id = newId();
        edit(state => {
          state.slots.push(slot);
        }, `Added ${slotTitle(slot, S.subjects)}`);
        return;
      }
      edit(state => {
        state.slots[state.slots.findIndex(item => item.id === existing.id)] = slot;
      }, 'Saved');
    },
    onDelete: existing
      ? () => {
          edit(state => {
            state.slots = state.slots.filter(item => item.id !== existing.id);
          }, `Deleted ${slotTitle(existing, S.subjects)}`);
        }
      : null,
  });
};
