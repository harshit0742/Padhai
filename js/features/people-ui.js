/* ---------- people-ui: v1's look for the social pages ---------- */
// Avatars, friend tiles, group covers and the week of check-in dots, shared by the Friends,
// friend, Groups and group pages. Everything about another person came from the server and
// was checked by readCard()/readGroup(); it is still escaped with esc() here.
import { esc } from '../ui.js';
import { duration } from '../focus.js';
import { shortDate } from '../dates.js';
import { avatarHue, initialOf, summaryLine, syllabusAverage } from '../social.js';
import { ring } from './subject-card.js';
import { sceneSvg } from './banner.js';

/** A round avatar with someone's first letter, in a steady subject colour. Decorative. */
export const avatar = (person, size = '') => {
  const hue = avatarHue(person.id);
  return `<span class="avatar${size ? ` avatar-${size}` : ''}" style="--av: var(--h${hue})" aria-hidden="true">${esc(initialOf(person.name))}</span>`;
};

/** Name and handle, side by side. */
export const personText = person => `
  <span class="person-text"><span class="person-name">${esc(person.name)}</span><span class="person-handle">@${esc(person.handle)}</span></span>`;

/** A friend as v1 drew them: avatar, name, a summary line, up to 3 subjects, a syllabus ring. */
export const friendTile = person => {
  const card = person.card ?? {};
  const average = syllabusAverage(card);
  const subjects = (card.progress?.subjects ?? []).slice(0, 3);
  return `<li data-testid="friend">
    <a class="card friend-tile" href="#friend/${esc(person.id)}">
      ${avatar(person, 'lg')}
      <span class="friend-tile-text">
        <span class="person-name">${esc(person.name)}</span>
        <span class="person-handle">@${esc(person.handle)}</span>
        <span class="person-summary">${esc(summaryLine(card) || 'Not sharing anything with you yet')}</span>
        ${subjects.length ? `<span class="friend-chips">${subjects.map(item => `<span class="subject-chip"><span class="dot" style="--dot: var(--h${item.hue})" aria-hidden="true"></span>${esc(item.name)}</span>`).join('')}</span>` : ''}
      </span>
      ${average === null ? '' : `<span class="friend-ring">${ring(average, 'var(--acc)', { size: 54, label: `${person.name}’s syllabus`, done: average, total: 100 })}</span>`}
    </a>
  </li>`;
};

// The banner scenes a group's cover can be: the server stores no cover, so the group's id picks one
const COVERS = ['desk', 'rain', 'night', 'lib'];

/** A small drawn cover for a group, the same one every time for the same group. Decorative. */
export const groupCover = (group, size = '') => `
  <div class="group-cover${size ? ` group-cover-${size}` : ''}" aria-hidden="true">${sceneSvg(COVERS[avatarHue(group.id) % COVERS.length])}</div>`;

/** A row of overlapping avatars, at most `limit`. Decorative: the count is said in words beside it. */
export const avatarStack = (people, limit = 5) => `<span class="avatar-stack" aria-hidden="true">${people.slice(0, limit).map(person => avatar(person, 'sm')).join('')}</span>`;

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Seven dots, Monday to Sunday: filled on days someone checked in having studied. */
export const weekDots = strip => {
  const studied = strip.filter(item => item.minutes > 0);
  const said = studied.length
    ? `Studied on ${studied.length} of 7 days this week: ${studied.map(item => `${DAY_NAMES[strip.indexOf(item)]} ${duration(item.minutes)}`).join(', ')}`
    : 'No study check-ins this week yet';
  return `<span class="week-dots" role="img" aria-label="${esc(said)}">${strip
    .map((item, index) => `<span class="week-dot${item.minutes > 0 ? ' is-on' : ''}${item.future ? ' is-future' : ''}" title="${esc(`${shortDate(item.day)}${item.minutes > 0 ? ` · ${duration(item.minutes)}` : ''}`)}"><i></i>${DAY_LETTERS[index]}</span>`)
    .join('')}</span>`;
};
