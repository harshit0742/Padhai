/* ---------- coming: a calm placeholder for pages a later phase builds ---------- */
import { esc, illustration, pageLayout } from '../ui.js';

/** Make a page object that explains what will live here and which phase brings it. */
export const comingSoon = ({ title, iconName, help, empty, phase }) => ({
  title,
  iconName,
  render: () =>
    pageLayout(
      { title, iconName, help },
      `<section class="card empty-state" data-testid="coming-soon">
        ${illustration()}
        <p class="empty-text">${esc(empty)}</p>
        <p class="empty-note">This page arrives in Phase ${esc(phase)} of the rebuild.</p>
      </section>`,
    ),
});

export const notFound = {
  title: 'Page not found',
  iconName: 'help',
  render: () =>
    pageLayout(
      { title: 'Page not found', iconName: 'help', help: 'There is no page at this address.', action: { label: 'Go to Home', id: 'go-home', href: '#home' } },
      `<section class="card empty-state">${illustration()}<p class="empty-text">Check the link, or pick a page from the menu.</p></section>`,
    ),
};
