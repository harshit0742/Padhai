/* ---------- redraw: never swap the page out from under a press ---------- */
// Leaving a text box fires "change", which saves and redraws the page. When you leave it by
// pressing something else, that happens in the middle of the press: the box or button being
// pressed was replaced, so the first press on it did nothing. Saving still happens at once;
// only the drawing waits, until the press (or the Tab key's move) has landed.

/**
 * Returns redraw(draw = full). Calls made during a press run right after it, as one drawing:
 * if they asked for different ones, the full one covers them all.
 */
export const afterPress = (full, target = window) => {
  let pressing = false;
  let waiting = null;
  const now = draw => {
    waiting = null;
    draw();
  };
  const finish = () => {
    pressing = false;
    if (waiting) now(waiting);
  };
  const released = () => {
    pressing = false;
  };

  // On a phone the browser sends mousedown, mouseup and click together after the finger lifts
  target.addEventListener('mousedown', event => {
    if (event.button === 0) pressing = true;
  }, true);
  target.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    pressing = true;
    setTimeout(finish);
  }, true);

  // Let go: what the press itself changes (a drop, a click, a choice from a list) draws straight away
  target.addEventListener('pointerup', released, true);
  target.addEventListener('click', released, true);
  target.addEventListener('change', event => {
    if (event.target.tagName === 'SELECT') released();
  }, true);

  // Draw what waited after the click's own work, or without a click if the press ended elsewhere
  target.addEventListener('click', finish);
  target.addEventListener('mouseup', () => setTimeout(finish));
  target.addEventListener('dragend', finish);
  target.addEventListener('mousemove', event => {
    if (pressing && event.buttons === 0) finish();
  });

  return (draw = full) => {
    if (pressing) waiting = waiting && waiting !== draw ? full : draw;
    else now(draw);
  };
};
