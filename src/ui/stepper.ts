// ± buttons with hold-to-repeat. A press steps once immediately; holding
// repeats after 400 ms every 120 ms, speeding up to every 50 ms after 1.5 s.
// Pointer presses act on pointerdown (instant feedback, no click delay);
// keyboard activation (Enter/Space → click with detail 0) steps once.

export const REPEAT_DELAY = 400;
export const REPEAT_SLOW = 120;
export const REPEAT_FAST = 50;
export const FAST_AFTER = 1500;

/** Interval before the next repeat, given how long the button has been held. */
export function repeatInterval(heldMs: number): number {
  return heldMs >= FAST_AFTER ? REPEAT_FAST : REPEAT_SLOW;
}

export function bindStepper(button: HTMLButtonElement, step: () => void): void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pressedAt = 0;
  let activePointer: number | null = null;

  const stop = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    activePointer = null;
    button.classList.remove('is-pressed');
  };

  const repeat = (): void => {
    step();
    timer = setTimeout(repeat, repeatInterval(performance.now() - pressedAt));
  };

  button.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointer !== null) return;
    e.preventDefault(); // keeps focus where it is and avoids text selection on long press
    // An open typed entry commits first, so the step applies to what was typed.
    const active = document.activeElement;
    if (active instanceof HTMLInputElement) active.blur();
    activePointer = e.pointerId;
    pressedAt = performance.now();
    button.classList.add('is-pressed');
    step();
    timer = setTimeout(repeat, REPEAT_DELAY);
  });

  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
    button.addEventListener(type, (e) => {
      if (e.pointerId === activePointer) stop();
    });
  }
  // Safety nets: a lost window focus or hidden page must never leave it repeating.
  addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);

  button.addEventListener('click', (e) => {
    if (e.detail === 0) step(); // keyboard or assistive technology
  });
  button.addEventListener('contextmenu', (e) => e.preventDefault());
}
