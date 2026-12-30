import test from 'node:test';
import assert from 'node:assert/strict';
import { afterPress } from '../../js/redraw.js';

const setup = () => {
  const target = new EventTarget();
  let drawn = 0;
  const redraw = afterPress(() => (drawn += 1), target);
  const send = (type, values = {}) => target.dispatchEvent(Object.assign(new Event(type), values));
  return { redraw, send, drawn: () => drawn };
};
const settle = () => new Promise(resolve => setTimeout(resolve, 5));

test('with nothing pressed, a redraw happens straight away', () => {
  const { redraw, drawn } = setup();
  redraw();
  assert.equal(drawn(), 1);
});

test('redraws during a press wait for the click, and happen once', async () => {
  const { redraw, send, drawn } = setup();
  send('mousedown', { button: 0 });
  redraw();
  redraw();
  assert.equal(drawn(), 0);
  send('pointerup');
  send('mouseup');
  assert.equal(drawn(), 0, 'not before the click');
  send('click');
  assert.equal(drawn(), 1);
  await settle();
  assert.equal(drawn(), 1, 'and not again');
});

test('different redraws asked for in one press become one full redraw', () => {
  const target = new EventTarget();
  const drawn = [];
  const page = () => drawn.push('page');
  const redraw = afterPress(() => drawn.push('full'), target);
  const press = (...draws) => {
    target.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }));
    for (const draw of draws) redraw(draw);
    target.dispatchEvent(new Event('click'));
  };
  press(undefined, page);
  press(page, undefined);
  press(page, page);
  assert.deepEqual(drawn, ['full', 'full', 'page']);
});

test('a press let go somewhere else (no click) still redraws', async () => {
  const { redraw, send, drawn } = setup();
  send('mousedown', { button: 0 });
  redraw();
  send('mouseup');
  await settle();
  assert.equal(drawn(), 1);

  // Let go outside the window: the next move with no button held ends the press
  send('mousedown', { button: 0 });
  redraw();
  send('mousemove', { buttons: 1 });
  assert.equal(drawn(), 1);
  send('mousemove', { buttons: 0 });
  assert.equal(drawn(), 2);
});

test('dropping something after a drag redraws at once', () => {
  const { redraw, send, drawn } = setup();
  send('mousedown', { button: 0 });
  send('pointerup');
  redraw();
  assert.equal(drawn(), 1);
});

test('Tab: the redraw waits until the focus has moved; other keys and buttons don’t wait', async () => {
  const { redraw, send, drawn } = setup();
  send('keydown', { key: 'Tab' });
  redraw();
  assert.equal(drawn(), 0);
  await settle();
  assert.equal(drawn(), 1);
  send('keydown', { key: 'Enter' });
  redraw();
  send('mousedown', { button: 2 });
  redraw();
  assert.equal(drawn(), 3);
});
