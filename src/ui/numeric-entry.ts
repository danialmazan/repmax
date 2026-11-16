// Tap-to-type: replaces the dial's centred number with a text field that
// opens the numeric keyboard. The field only exists while editing, so no
// dial gesture can ever focus it by accident.

import type { Dial } from './dial.ts';

export interface EntryOptions {
  /** Text shown (and selected) when the field opens, e.g. "50,25". */
  value: string;
  inputMode: 'decimal' | 'numeric';
  label: string;
  /** Applies the typed text. Returns false when the text is not a number. */
  commit: (text: string) => boolean;
}

export function openNumericEntry(dial: Dial, options: EntryOptions): void {
  if (dial.el.querySelector('.dial__input')) return;

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'dial__input num';
  input.inputMode = options.inputMode;
  if (options.inputMode === 'numeric') input.pattern = '[0-9]*';
  input.enterKeyHint = 'done';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('aria-label', options.label);
  input.value = options.value;

  let closed = false;
  const close = (applied: boolean, refocusDial: boolean): void => {
    if (closed) return;
    closed = true;
    input.remove();
    dial.setEditing(false);
    if (!applied) {
      dial.el.classList.remove('is-invalid');
      void dial.el.offsetWidth; // restart the animation
      dial.el.classList.add('is-invalid');
      dial.el.addEventListener('animationend', () => dial.el.classList.remove('is-invalid'), { once: true });
    }
    if (refocusDial) dial.el.focus({ preventScroll: true });
  };

  const finish = (refocusDial: boolean): void => {
    if (closed) return; // e.g. the blur fired while Escape removes the field
    const text = input.value;
    // An untouched field is not an error; just close it.
    if (text === options.value) return close(true, refocusDial);
    close(options.commit(text), refocusDial);
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close(true, true);
    }
    e.stopPropagation();
  });
  input.addEventListener('blur', () => finish(false));

  dial.setEditing(true);
  dial.el.append(input);
  // Focus synchronously inside the tap's event handler, or iOS won't show the keyboard.
  input.focus({ preventScroll: true });
  input.select();
}
