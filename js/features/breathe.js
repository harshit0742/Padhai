/* ---------- breathe: a minute of box breathing for exam nerves ---------- */
// Four rounds of in 4 s, hold 4 s, out 4 s, hold 4 s. The circle grows and shrinks; with
// reduced motion it stays still and only the words change. The words are read out politely.

const STEPS = [
  { text: 'Breathe in', size: 'is-big' },
  { text: 'Hold', size: 'is-big' },
  { text: 'Breathe out', size: 'is-small' },
  { text: 'Hold', size: 'is-small' },
];
export const STEP_MS = 4000;
export const ROUNDS = 4;

export const openBreathe = () => {
  if (document.getElementById('breathe')) return;
  const openerId = document.activeElement?.id;
  const box = document.createElement('dialog');
  box.id = 'breathe';
  box.className = 'dialog breathe';
  box.setAttribute('aria-labelledby', 'breathe-title');
  box.innerHTML = `
    <div class="dialog-form">
      <h2 class="dialog-title" id="breathe-title">Breathe</h2>
      <p class="section-note">Follow the circle for about a minute. In through your nose, out slowly.</p>
      <div class="breathe-stage" aria-hidden="true"><span class="breathe-circle is-small"></span></div>
      <p class="breathe-step" id="breathe-step" aria-live="polite">Get comfortable</p>
      <div class="dialog-actions"><button type="button" class="btn" id="breathe-close">Close</button></div>
    </div>`;
  document.body.append(box);
  const circle = box.querySelector('.breathe-circle');
  const words = box.querySelector('#breathe-step');
  let step = 0;
  const next = () => {
    if (step >= STEPS.length * ROUNDS) {
      words.textContent = 'Well done. Notice how you feel.';
      circle.className = 'breathe-circle is-small';
      clearInterval(timer);
      return;
    }
    const { text, size } = STEPS[step % STEPS.length];
    words.textContent = text;
    circle.className = `breathe-circle ${size}`;
    step += 1;
  };
  const timer = setInterval(next, STEP_MS);
  setTimeout(next, 600);
  box.querySelector('#breathe-close').addEventListener('click', () => box.close());
  box.addEventListener('close', () => {
    clearInterval(timer);
    box.remove();
    if (openerId) document.getElementById(openerId)?.focus();
  });
  box.showModal();
};
