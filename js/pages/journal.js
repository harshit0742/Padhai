/* ---------- journal: today's two questions, habits, and the last two weeks ---------- */
import { esc, pageLayout } from '../ui.js';
import { nice, today } from '../dates.js';
import { S, edit } from '../store.js';
import { MAX_JOURNAL_TEXT, PROMPTS, pastEntries, writeJournal } from '../habits.js';
import { bindHabits, habitsCard } from '../features/habits-ui.js';

const prompt = (field, value) => `
  <div class="field journal-field">
    <label for="journal-${field}">${esc(PROMPTS[field])}</label>
    <textarea id="journal-${field}" data-journal="${field}" rows="3" maxlength="${MAX_JOURNAL_TEXT}">${esc(value)}</textarea>
  </div>`;

// When the student switches tabs or closes the app mid-sentence, leave the box so its
// change event fires and the entry is saved. Runs once, when this module loads.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && document.activeElement?.dataset?.journal) document.activeElement.blur();
});

const save = textarea => {
  const field = textarea.dataset.journal;
  const day = today();
  if ((S.journal?.[day]?.[field] ?? '') === textarea.value.slice(0, MAX_JOURNAL_TEXT)) return;
  edit(state => {
    writeJournal(state, day, field, textarea.value);
  });
};

export default {
  title: 'Journal',
  iconName: 'journal',
  render: state => {
    const day = today();
    const entry = state.journal?.[day] ?? {};
    const past = pastEntries(state.journal, day);
    return pageLayout(
      {
        title: 'Journal',
        iconName: 'journal',
        help: 'A minute a day: what you want to give your attention to, and what you’re grateful for. It saves by itself when you move on.',
      },
      `<div class="journal-grid">
        <section class="card journal-today" aria-labelledby="journal-today-heading">
          <h2 class="section-label" id="journal-today-heading">Today, ${esc(new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
          ${prompt('intent', entry.intent ?? '')}
          ${prompt('grateful', entry.grateful ?? '')}
        </section>
        ${habitsCard(state)}
      </div>
      <section class="card journal-past" aria-labelledby="journal-past-heading">
        <h2 class="section-label" id="journal-past-heading">The last two weeks</h2>
        ${past.length
          ? `<ul class="journal-list">${past
              .map(
                item => `
                <li class="journal-entry" data-testid="journal-entry">
                  <span class="journal-date">${esc(nice(item.date))}</span>
                  ${item.intent ? `<p><span class="journal-label">Attention:</span> ${esc(item.intent)}</p>` : ''}
                  ${item.grateful ? `<p><span class="journal-label">Grateful for:</span> ${esc(item.grateful)}</p>` : ''}
                </li>`,
              )
              .join('')}</ul>`
          : '<p class="empty-note" data-testid="journal-empty">Your entries from the last 14 days will show here.</p>'}
      </section>`,
    );
  },
  mount: root => {
    bindHabits(root);
    // Saves when the field loses focus; a hidden tab blurs it first (top of this file)
    root.addEventListener('change', event => {
      if (event.target.dataset?.journal) save(event.target);
    });
  },
};
