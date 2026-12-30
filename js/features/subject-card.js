/* ---------- subject-card: the v1 subject tile (ring, tasks left, score, status chip), for Home and Subjects ---------- */
import { esc } from '../ui.js';
import { icon } from '../icons.js';
import { grip } from './reorder.js';
import { progress } from '../chapters.js';
import { creditsText } from '../marks.js';
import { resultFor, scoreLine, standing } from './marks-ui.js';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** A progress ring that fills as topics get done. `label` makes it a progressbar for screen readers. */
export const ring = (percent, color, { size = 64, label = '', done = 0, total = 0 } = {}) => {
  const radius = 26;
  const length = 2 * Math.PI * radius;
  const role = label
    ? `role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-valuetext="${done} of ${total} done"`
    : 'aria-hidden="true"';
  return `
    <svg class="ring" viewBox="0 0 64 64" width="${size}" height="${size}" ${role} focusable="false">
      <circle class="ring-track" cx="32" cy="32" r="${radius}"/>
      <circle class="ring-fill" cx="32" cy="32" r="${radius}" style="stroke: ${color}" stroke-dasharray="${((percent / 100) * length).toFixed(1)} ${length.toFixed(1)}" transform="rotate(-90 32 32)"/>
      <text class="ring-text" x="32" y="36" text-anchor="middle">${percent}%</text>
    </svg>`;
};

/**
 * How a subject is doing against its own target, as v1 showed it: On track, Needs attention
 * (within 10 points) or A little behind. Nothing until there are marks.
 */
export const statusOf = (subject, state) => {
  const result = resultFor(subject, state);
  const now = standing(result);
  if (!now) return null;
  if (result.needed?.status === 'secured') return 'good';
  if (result.needed?.status === 'out-of-reach') return 'late';
  const gap = now.percent - subject.target;
  return gap >= -1e-6 ? 'good' : gap > -10 ? 'warn' : 'late';
};

export const STATUS_LABELS = { good: 'On track', warn: 'Needs attention', late: 'A little behind' };

const statusChip = status => (status ? `<span class="status-chip ${status}" data-testid="subject-status">${STATUS_LABELS[status]}</span>` : '');

/**
 * One subject as a tile. On Home the whole tile is a link; on Subjects it has an edit button too,
 * so only the name is a link (a button can't sit inside a link); the page opens the subject for a tap anywhere else.
 */
export const subjectTile = (subject, state, { hue, editable = false } = {}) => {
  const { done, total, percent } = progress(subject);
  const color = `var(--h${hue})`;
  const left = state.tasks.filter(task => task.subjectId === subject.id && !task.done).length;
  const topics = total ? `${done} of ${plural(total, 'topic')} done · ${percent}%` : 'No chapters yet';
  const body = `
    ${ring(percent, color, editable ? { label: `${subject.name} syllabus`, done, total } : {})}
    <div class="tile-body">
      <h3 class="tile-name"><span class="subject-dot" aria-hidden="true"></span>${editable ? `<a class="subject-link" href="#subject/${esc(subject.id)}">${esc(subject.name)}</a>` : `${esc(subject.name)}<span class="sr-only">: ${done} of ${total} topics done, ${percent}%</span>`}</h3>
      <p class="tile-meta">${esc([left ? `${plural(left, 'task')} left` : 'No tasks left', ...(editable ? [creditsText(subject), `Target ${subject.target}%`] : [])].filter(Boolean).join(' · '))}</p>
      ${editable ? `<p class="tile-meta subject-progress">${topics}</p>` : ''}
      <div class="score-zone tile-score"><span class="score" data-testid="subject-score">${esc(scoreLine(subject, state))}</span> ${statusChip(statusOf(subject, state))}</div>
    </div>`;
  if (!editable) {
    return `<a class="card tile" href="#subject/${esc(subject.id)}" data-testid="ring" style="--dot: ${color}">${body}</a>`;
  }
  return `
    <article class="card tile tile-open" data-testid="subject-card" data-id="${esc(subject.id)}" data-reorder="subject" style="--dot: ${color}">
      ${body}
      <span class="tile-tools">
        ${grip('subject', subject.id, subject.name)}
        <button type="button" class="icon-btn tile-edit" id="edit-subject-${esc(subject.id)}" data-action="edit-subject" data-id="${esc(subject.id)}" aria-label="Edit ${esc(subject.name)}">${icon('edit')}</button>
      </span>
    </article>`;
};
