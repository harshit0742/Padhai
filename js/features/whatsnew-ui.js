/* ---------- What's new: the list in Help, and the dot on the ? button ----------
   The dot shows until the help panel or the Help page has been opened since the newest entry.
   Device-only: padhai-v2-whatsnew holds the newest entry's date seen. A brand-new visitor
   starts with everything seen, so the dot is only ever about changes since they arrived. */
import { WHATSNEW_KEY, WHATS_NEW, newestEntry, readSeen, unseenCount } from '../whatsnew.js';
import { parseYmd } from '../dates.js';

const longDate = date => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }).format(parseYmd(date));

const seen = () => {
  try {
    return readSeen(localStorage.getItem(WHATSNEW_KEY));
  } catch {
    return newestEntry();
  }
};

export const unseenWhatsNew = () => unseenCount(seen());

export const updateHelpDot = () => {
  const button = document.getElementById('help-btn');
  if (!button) return;
  const unseen = unseenWhatsNew() > 0;
  let dot = button.querySelector('.help-dot');
  if (unseen && !dot) {
    dot = document.createElement('span');
    dot.className = 'help-dot';
    dot.dataset.testid = 'help-dot';
    button.append(dot);
  }
  if (!unseen) dot?.remove();
  button.setAttribute('aria-label', unseen ? 'Help for this page. There’s something new in Padhai' : 'Help for this page');
};

export const markWhatsNewSeen = () => {
  try {
    localStorage.setItem(WHATSNEW_KEY, newestEntry());
  } catch {
    // Storage blocked: the dot just stays
  }
  updateHelpDot();
};

/** The newest entry, for the help panel. */
export const latestWhatsNew = () => WHATS_NEW.find(entry => entry.date === newestEntry());

/** The What's new section on the Help page: a fold like the guide's. Entries are our own HTML. */
export const whatsNewSection = ({ open }) => `
  <details class="card guide-section whats-new" id="whats-new" data-testid="whats-new"${open ? ' open' : ''}>
    <summary><h2 class="guide-title">What’s new</h2></summary>
    <div class="guide-body">
      ${WHATS_NEW.map(
        entry => `
        <section class="whats-new-entry" data-testid="whats-new-entry">
          <h3 class="whats-new-title">${entry.title}</h3>
          <p class="whats-new-date"><time datetime="${entry.date}">${longDate(entry.date)}</time></p>
          <ul>${entry.items.map(item => `<li>${item}</li>`).join('')}</ul>
        </section>`,
      ).join('')}
    </div>
  </details>`;

export const initWhatsNew = ({ firstVisit }) => {
  try {
    if (firstVisit && !localStorage.getItem(WHATSNEW_KEY)) localStorage.setItem(WHATSNEW_KEY, newestEntry());
  } catch {
    // Nothing to remember
  }
  updateHelpDot();
};
