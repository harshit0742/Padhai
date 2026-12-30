/* ---------- trend-chart: how marks moved over time, overall or for one subject ---------- */
// One series at a time, so its name in the chart's title is the legend. The line is drawn
// in mount() at the container's real width (no stretched viewBox), so text stays crisp.
import { esc } from '../ui.js';
import { shortDate } from '../dates.js';
import { creditWeights, formatNumber, overallTrend, trendPoints } from '../marks.js';
import { schemeOf } from './marks-ui.js';
import { hueOf } from '../pages/subjects.js';

// The choice is part of the view, not saved data: it resets when the page reloads
let chosen = 'overall';

const HEIGHT = 220;
const PAD = { top: 18, right: 18, bottom: 30, left: 44 };
const SVG = 'http://www.w3.org/2000/svg';

/** The series for the current choice: { name, color, points, target }. */
export const trendSeries = (state, term, choice = chosen) => {
  const subjects = state.subjects.filter(subject => subject.termId === term.id);
  const pointsOf = subject => {
    const scheme = schemeOf(subject, state);
    return scheme ? trendPoints(scheme, subject.scores ?? {}, subject.scoreDates ?? {}) : [];
  };
  const subject = subjects.find(item => item.id === choice);
  if (subject) return { id: subject.id, name: subject.name, color: `var(--h${hueOf(subject)})`, points: pointsOf(subject), target: Number(subject.target) };
  const { weightOf } = creditWeights(subjects);
  return {
    id: 'overall',
    name: 'Overall',
    color: 'var(--acc)',
    points: overallTrend(subjects.map(item => ({ credits: weightOf(item), points: pointsOf(item) }))),
    // A GPA goal isn't a %, so the overall chart only shows a target line for % terms
    target: term.kind === 'pct' ? Number(term.target) : null,
  };
};

/** The chart card: a choice of series, the plot (drawn in mount), and the same numbers as a table. */
export const trendCard = (state, term) => {
  const subjects = state.subjects.filter(subject => subject.termId === term.id);
  if (!subjects.some(subject => subject.id === chosen)) chosen = 'overall';
  const series = trendSeries(state, term);
  const options = [{ id: 'overall', name: creditWeights(subjects).weighted ? 'Overall (weighted by credits)' : 'Overall' }, ...subjects]
    .map(item => `<option value="${esc(item.id)}"${item.id === chosen ? ' selected' : ''}>${esc(item.name)}</option>`)
    .join('');
  const latest = series.points.at(-1);
  const summary = series.points.length
    ? `${series.name}: ${series.points.length} point${series.points.length === 1 ? '' : 's'}, latest ${formatNumber(latest.percent)}% on ${shortDate(latest.date)}.`
    : '';
  return `
    <section class="card trend-card score-zone" aria-labelledby="trend-heading">
      <div class="section-head">
        <h2 class="section-label" id="trend-heading">How your marks have moved</h2>
        <span class="trend-field">
          <label class="sr-only" for="trend-choice">Show</label>
          <select id="trend-choice" class="term-select">${options}</select>
        </span>
      </div>
      ${
        series.points.length
          ? `<p class="field-hint" id="trend-summary">${esc(summary)} The % counts only the exams marked by each date.</p>
             <div class="trend-plot score" data-trend="${esc(JSON.stringify(series))}" style="height: ${HEIGHT}px" aria-describedby="trend-summary"></div>
             <details class="trend-table" id="trend-table">
               <summary>Show as a table</summary>
               <table>
                 <caption class="sr-only">${esc(series.name)} % by date</caption>
                 <thead><tr><th scope="col">Date</th><th scope="col">%</th></tr></thead>
                 <tbody>${series.points.map(point => `<tr><td>${esc(shortDate(point.date))}</td><td class="score">${esc(formatNumber(point.percent))}%</td></tr>`).join('')}</tbody>
               </table>
             </details>`
          : `<p class="empty-note trend-empty" data-testid="trend-empty">Marks you enter from now on show up here by date, so you can see the trend.</p>`
      }
    </section>`;
};

const node = (name, attrs = {}, parent) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  parent?.append(element);
  return element;
};

const text = (parent, attrs, content) => {
  const element = node('text', attrs, parent);
  element.textContent = content;
  return element;
};

/** Draw the line chart into its container, with a crosshair tooltip for pointer and keyboard. */
const draw = container => {
  const series = JSON.parse(container.dataset.trend);
  const width = Math.max(240, container.clientWidth);
  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const times = series.points.map(point => new Date(`${point.date}T12:00:00`).getTime());
  const first = Math.min(...times);
  const last = Math.max(...times);
  const xOf = index => (last === first ? PAD.left + plotWidth / 2 : PAD.left + ((times[index] - first) / (last - first)) * plotWidth);
  const yOf = percent => PAD.top + (1 - Math.min(100, Math.max(0, percent)) / 100) * plotHeight;

  const svg = node('svg', { width, height: HEIGHT, class: 'trend-svg', role: 'group', 'aria-label': `${series.name} % over time. Each point can be focused to read it; the table below has every value.` });
  // Recessive hairline grid at 0, 25, 50, 75 and 100 %
  for (const tick of [0, 25, 50, 75, 100]) {
    node('line', { x1: PAD.left, x2: width - PAD.right, y1: yOf(tick), y2: yOf(tick), class: 'trend-grid' }, svg);
    text(svg, { x: PAD.left - 8, y: yOf(tick) + 4, class: 'trend-axis', 'text-anchor': 'end' }, `${tick}%`);
  }
  // Dates along the bottom: every point if they fit, otherwise the first and the last
  const fitsAll = series.points.length * 64 <= plotWidth;
  series.points.forEach((point, index) => {
    if (!fitsAll && index !== 0 && index !== series.points.length - 1) return;
    const anchor = series.points.length === 1 ? 'middle' : index === 0 ? 'start' : index === series.points.length - 1 ? 'end' : 'middle';
    text(svg, { x: xOf(index), y: HEIGHT - 8, class: 'trend-axis', 'text-anchor': anchor }, shortDate(point.date));
  });
  // Target: a dashed reference line in the secondary text colour, named at its end
  if (Number.isFinite(series.target)) {
    node('line', { x1: PAD.left, x2: width - PAD.right, y1: yOf(series.target), y2: yOf(series.target), class: 'trend-target' }, svg);
    text(svg, { x: width - PAD.right, y: yOf(series.target) - 6, class: 'trend-axis', 'text-anchor': 'end' }, `Target ${formatNumber(series.target)}%`);
  }
  const path = series.points.map((point, index) => `${index ? 'L' : 'M'}${xOf(index).toFixed(1)},${yOf(point.percent).toFixed(1)}`).join(' ');
  node('path', { d: path, class: 'trend-line', style: `stroke: ${series.color}` }, svg);
  const cross = node('line', { y1: PAD.top, y2: PAD.top + plotHeight, class: 'trend-cross', visibility: 'hidden' }, svg);
  const dots = series.points.map((point, index) => node('circle', { cx: xOf(index), cy: yOf(point.percent), r: 4, class: 'trend-dot', style: `fill: ${series.color}` }, svg));
  // Label the end of the line only
  const end = series.points.length - 1;
  const endLabel = text(svg, { x: xOf(end), y: yOf(series.points[end].percent) - 10, class: 'trend-value', 'text-anchor': series.points.length === 1 ? 'middle' : 'end' }, `${formatNumber(series.points[end].percent)}%`);
  if (yOf(series.points[end].percent) - 10 < PAD.top) endLabel.setAttribute('y', yOf(series.points[end].percent) + 20);

  const tip = document.createElement('div');
  tip.className = 'trend-tip';
  tip.hidden = true;
  const tipValue = document.createElement('strong');
  const tipDate = document.createElement('span');
  tip.append(tipValue, tipDate);

  const show = index => {
    const x = xOf(index);
    cross.setAttribute('x1', x);
    cross.setAttribute('x2', x);
    cross.setAttribute('visibility', 'visible');
    dots.forEach((dot, at) => dot.setAttribute('r', at === index ? 6 : 4));
    tipValue.textContent = `${formatNumber(series.points[index].percent)}%`;
    tipDate.textContent = `${series.name} · ${shortDate(series.points[index].date)}`;
    tip.hidden = false;
    const left = Math.min(Math.max(x - tip.offsetWidth / 2, 0), width - tip.offsetWidth);
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(0, yOf(series.points[index].percent) - tip.offsetHeight - 14)}px`;
  };
  const hide = () => {
    cross.setAttribute('visibility', 'hidden');
    dots.forEach(dot => dot.setAttribute('r', 4));
    tip.hidden = true;
  };
  // Keyboard: each point has a focus target bigger than the dot
  series.points.forEach((point, index) => {
    const hit = node('circle', { cx: xOf(index), cy: yOf(point.percent), r: 12, class: 'trend-hit', tabindex: 0, role: 'img', 'aria-label': `${shortDate(point.date)}: ${formatNumber(point.percent)}%` }, svg);
    hit.addEventListener('focus', () => show(index));
    hit.addEventListener('blur', hide);
  });
  // Pointer: the crosshair snaps to the nearest date
  svg.addEventListener('pointermove', event => {
    const x = event.clientX - svg.getBoundingClientRect().left;
    let nearest = 0;
    series.points.forEach((point, index) => {
      if (Math.abs(xOf(index) - x) < Math.abs(xOf(nearest) - x)) nearest = index;
    });
    show(nearest);
  });
  svg.addEventListener('pointerleave', hide);
  container.replaceChildren(svg, tip);
};

/** Draw the chart on a page, redraw it when its width changes, and handle the series choice. */
export const bindTrend = root => {
  const container = root.querySelector('[data-trend]');
  if (container) {
    draw(container);
    let lastWidth = container.clientWidth;
    const observer = new ResizeObserver(() => {
      if (!container.isConnected) {
        observer.disconnect();
        return;
      }
      if (container.clientWidth === lastWidth) return;
      lastWidth = container.clientWidth;
      draw(container);
    });
    observer.observe(container);
  }
  root.addEventListener('change', event => {
    if (event.target.id !== 'trend-choice') return;
    chosen = event.target.value;
    window.dispatchEvent(new Event('padhai:redraw'));
  });
};
