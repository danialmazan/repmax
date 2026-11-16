// The vertical dial: a ruler of ticks that slides behind a fixed selection
// window. Custom Pointer Events handling (not CSS scroll-snap) gives exact
// control over precision, acceleration, inertia and snapping, and keeps
// the dial from ever scrolling the page or opening a keyboard.
//
// Only transforms are animated, rows are recycled (labels are rewritten
// when the integer position changes), and all work happens once per
// animation frame, which keeps it smooth on older phones.

import {
  FLING_MIN_SPEED,
  FLING_TAU,
  SNAP_TAU,
  TAP_MAX_MOVE_PX,
  TAP_MAX_MS,
  VelocityTracker,
  approach,
  clamp,
  gain,
  indexAt,
  restingTarget,
  rubberBand,
  wheelKind,
} from './dial-physics.ts';

export interface DialOptions {
  /** Inclusive integer index range. */
  min: number;
  max: number;
  value: number;
  /** Pixels of drag per step at slow speeds; also the row spacing. */
  pxPerStep: number;
  /** Show a label (and a long tick) every N steps. */
  labelEvery: number;
  /** Visible ruler height in px (must match CSS). */
  height: number;
  /** Text for the big centred value and the ruler labels. */
  format: (index: number) => string;
  /** Short label for ruler marks (defaults to format). */
  formatMark?: (index: number) => string;
  /** Numeric value an index stands for (aria-valuenow), e.g. index 201 → 50.25. */
  toValue: (index: number) => number;
  /** Screen-reader value text, e.g. "50,25 kilogramos". */
  ariaText: (index: number) => string;
  onChange: (index: number) => void;
  /** A tap (not a drag) on the dial: opens typed entry. */
  onTap?: () => void;
  className?: string;
}

type Mode = 'idle' | 'drag' | 'fling' | 'settle';

/** The knob's inset from the dial's top and bottom edges, in px. */
const KNOB_INSET = 8;
/** Angle between the knob's ridges (18°). */
const RIDGE_ANGLE = Math.PI / 10;
/** Ridges covering the visible half-turn, plus one to wrap around. */
const RIDGES = 11;

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Dial {
  readonly el: HTMLDivElement;
  private readonly strip: HTMLDivElement;
  private readonly valueEl: HTMLSpanElement;
  private editing = false;
  private readonly rows: { row: HTMLDivElement; label: HTMLSpanElement }[] = [];
  private readonly knob: HTMLDivElement;
  private readonly ridges: HTMLSpanElement[] = [];
  private readonly knobRadius: number;
  private onKnob = false;
  private readonly half: number;
  private opts: DialOptions;

  private position: number;
  private target: number;
  private _mode: Mode = 'idle';
  private get mode(): Mode {
    return this._mode;
  }
  /** Mirrored to data-motion so styles and tests can tell when the dial is at rest. */
  private set mode(next: Mode) {
    if (next !== this._mode) {
      this._mode = next;
      this.el.dataset.motion = next;
    }
  }
  private userDriven = false;
  private renderedBase = Number.NaN;
  private shownIndex = Number.NaN;
  private emittedIndex: number;
  private frame = 0;
  private lastFrameTime = 0;

  // Drag state
  private pointerId: number | null = null;
  private rawPosition = 0;
  private lastY = 0;
  private startTime = 0;
  private travelled = 0;
  private readonly tracker = new VelocityTracker();
  private wheelTimer: ReturnType<typeof setTimeout> | null = null;
  private lastVibrate = 0;

  constructor(options: DialOptions) {
    this.opts = options;
    this.position = this.target = this.emittedIndex = clamp(options.value, options.min, options.max);
    this.half = Math.ceil(options.height / 2 / options.pxPerStep) + 1;

    this.el = document.createElement('div');
    this.el.className = `dial ${options.className ?? ''}`.trim();
    this.el.tabIndex = 0;
    this.el.setAttribute('role', 'spinbutton');
    this.el.dataset.motion = 'idle';
    this.el.style.setProperty('--dial-h', `${options.height}px`);
    this.el.style.setProperty('--dial-step', `${options.pxPerStep}px`);
    this.el.style.setProperty('--knob-inset', `${KNOB_INSET}px`);

    const track = document.createElement('div');
    track.className = 'dial__track';
    track.setAttribute('aria-hidden', 'true');
    this.strip = document.createElement('div');
    this.strip.className = 'dial__strip';
    for (let k = -this.half; k <= this.half; k++) {
      const row = document.createElement('div');
      row.className = 'dial__row';
      row.style.top = `${options.height / 2 + k * options.pxPerStep - options.pxPerStep / 2}px`;
      const label = document.createElement('span');
      label.className = 'dial__mark';
      row.append(label);
      this.strip.append(row);
      this.rows.push({ row, label });
    }
    track.append(this.strip);

    const windowEl = document.createElement('div');
    windowEl.className = 'dial__window';
    windowEl.setAttribute('aria-hidden', 'true');
    this.valueEl = document.createElement('span');
    this.valueEl.className = 'dial__value';
    windowEl.append(this.valueEl);

    // A thumbwheel seen side-on: its ridges roll with the value, so it reads
    // as the thing to drag. Purely visual; the whole dial takes the gesture.
    this.knob = document.createElement('div');
    this.knob.className = 'dial__knob';
    this.knob.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < RIDGES; i++) {
      const ridge = document.createElement('span');
      ridge.className = 'dial__ridge';
      this.knob.append(ridge);
      this.ridges.push(ridge);
    }
    this.knobRadius = options.height / 2 - KNOB_INSET;

    this.el.append(track, windowEl, this.knob);
    this.bind();
    this.updateAria();
    this.render(true);
  }

  /** The value as an index; external updates call this (e.g. ± buttons, typed entry). */
  setIndex(index: number, animate = true): void {
    const i = clamp(Math.round(index), this.opts.min, this.opts.max);
    if (this.mode === 'drag') return; // the user is the source right now
    if (i === this.displayIndex()) return; // already showing it (includes echoes of our own changes)
    this.userDriven = false;
    this.emittedIndex = i;
    this.target = i;
    if (animate && !reducedMotion() && Math.abs(i - this.position) < 400) {
      this.mode = 'settle';
      this.schedule();
    } else {
      this.position = i;
      this.mode = 'idle';
      this.render(false);
    }
  }

  /** Changes the range and value together (unit switch). */
  setRange(min: number, max: number, value: number, labelEvery = this.opts.labelEvery): void {
    this.opts = { ...this.opts, min, max, labelEvery };
    this.cancelMotion();
    this.position = this.target = this.emittedIndex = clamp(Math.round(value), min, max);
    this.renderedBase = Number.NaN;
    this.render(true);
  }

  /** Swaps formatters (language change) and redraws. */
  setFormat(
    format: DialOptions['format'],
    ariaText: DialOptions['ariaText'],
    formatMark?: DialOptions['formatMark'],
    toValue: DialOptions['toValue'] = this.opts.toValue,
  ): void {
    this.opts = { ...this.opts, format, ariaText, formatMark, toValue };
    this.renderedBase = Number.NaN;
    this.render(true);
  }

  setLabel(label: string): void {
    this.el.setAttribute('aria-label', label);
  }

  get index(): number {
    return this.displayIndex();
  }

  // ── Input ────────────────────────────────────────────────────────────

  private bind(): void {
    const el = this.el;
    el.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    el.addEventListener('pointermove', (e) => this.onPointerMove(e));
    el.addEventListener('pointerup', (e) => this.onPointerUp(e));
    el.addEventListener('pointercancel', (e) => this.onPointerCancel(e));
    el.addEventListener('lostpointercapture', (e) => this.onPointerCancel(e));
    el.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    el.addEventListener('keydown', (e) => this.onKey(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // Fallback for browsers with partial touch-action support (older iOS).
    el.addEventListener(
      'touchmove',
      (e) => {
        if (!this.isFromEditor(e)) e.preventDefault();
      },
      { passive: false },
    );
  }

  /**
   * While typed entry is open the dial ignores gestures, wheel and keys, so
   * the text field behaves normally. Tapping elsewhere blurs (commits) it.
   */
  setEditing(on: boolean): void {
    this.editing = on;
    this.el.classList.toggle('is-editing', on);
    if (on) {
      if (this.pointerId !== null) this.endPointer();
      this.cancelMotion();
      if (this.position !== this.target) this.settleTo(this.target, false);
    }
  }

  private isFromEditor(e: Event): boolean {
    return this.editing || (e.target instanceof HTMLElement && e.target.tagName === 'INPUT');
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.isFromEditor(e)) return;
    if (this.pointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.pointerId = e.pointerId;
    this.onKnob = e.target instanceof Node && this.knob.contains(e.target);
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* capture unsupported: events still arrive while over the dial */
    }
    if (e.pointerType === 'mouse') e.preventDefault(); // no text selection; keep focus via focus() below
    this.el.focus({ preventScroll: true });
    this.cancelMotion(); // catching a moving dial stops it where it is
    this.mode = 'drag';
    this.userDriven = true;
    this.rawPosition = this.position;
    this.lastY = e.clientY;
    this.startTime = e.timeStamp;
    this.travelled = 0;
    this.tracker.reset(e.timeStamp, e.clientY);
    this.el.classList.add('is-active');
  }

  private onPointerMove(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId || this.mode !== 'drag') return;
    const dy = e.clientY - this.lastY;
    if (dy === 0) return;
    this.lastY = e.clientY;
    this.travelled += Math.abs(dy);
    this.tracker.add(e.timeStamp, e.clientY);
    const speed = this.tracker.velocity(e.timeStamp);
    // Dragging up reveals larger values from below (like a native picker).
    this.rawPosition -= (dy / this.opts.pxPerStep) * gain(speed);
    this.position = rubberBand(this.rawPosition, this.opts.min, this.opts.max);
    this.schedule();
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.endPointer();
    const isTap = this.travelled < TAP_MAX_MOVE_PX && e.timeStamp - this.startTime < TAP_MAX_MS;
    if (isTap) {
      this.settleTo(indexAt(this.position, this.opts.min, this.opts.max));
      // The knob is a handle for dragging; a tap on the numbers types a value.
      if (!this.onKnob) this.opts.onTap?.();
      return;
    }
    const vPx = this.tracker.velocity(e.timeStamp);
    const { min, max, pxPerStep } = this.opts;
    const outOfRange = this.position < min || this.position > max;
    if (reducedMotion() || outOfRange || Math.abs(vPx) < FLING_MIN_SPEED) {
      this.settleTo(indexAt(this.position, min, max), !reducedMotion());
      return;
    }
    const velocity = (-vPx / pxPerStep) * gain(vPx);
    this.target = restingTarget(this.position, velocity, min, max);
    this.mode = 'fling';
    this.schedule();
  }

  private onPointerCancel(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.endPointer();
    this.settleTo(indexAt(this.position, this.opts.min, this.opts.max));
  }

  private endPointer(): void {
    if (this.pointerId !== null) {
      try {
        this.el.releasePointerCapture(this.pointerId);
      } catch {
        /* already released */
      }
    }
    this.pointerId = null;
    this.el.classList.remove('is-active');
    if (this.mode === 'drag') this.mode = 'idle';
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault(); // the pointer is over the dial: never scroll the page
    if (this.isFromEditor(e)) return;
    if (this.mode === 'drag') return;
    // Shift+wheel is reported horizontally by most browsers.
    const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
    if (delta === 0) return;
    this.userDriven = true;
    const { min, max, pxPerStep } = this.opts;
    if (wheelKind(delta, e.deltaMode) === 'notch') {
      const big = e.shiftKey || e.altKey ? 10 : 1;
      const from = this.mode === 'settle' ? this.target : indexAt(this.position, min, max);
      this.settleTo(clamp(from + Math.sign(delta) * big, min, max));
      return;
    }
    // Trackpad: continuous, one step per pxPerStep, then snap after it stops.
    this.cancelMotion();
    this.position = clamp(this.position + delta / pxPerStep, min, max);
    this.mode = 'fling'; // display follows the position while scrolling
    this.target = this.position;
    this.schedule();
    if (this.wheelTimer !== null) clearTimeout(this.wheelTimer);
    this.wheelTimer = setTimeout(() => {
      this.wheelTimer = null;
      this.settleTo(indexAt(this.position, min, max));
    }, 150);
  }

  private onKey(e: KeyboardEvent): void {
    if (this.isFromEditor(e)) return;
    const { min, max } = this.opts;
    const current = this.mode === 'idle' ? indexAt(this.position, min, max) : this.target;
    let next: number | null = null;
    switch (e.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        next = current + 1;
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
        next = current - 1;
        break;
      case 'PageUp':
        next = current + 10;
        break;
      case 'PageDown':
        next = current - 10;
        break;
      case 'Home':
        next = min;
        break;
      case 'End':
        next = max;
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        this.opts.onTap?.();
        return;
      default:
        return;
    }
    e.preventDefault();
    this.userDriven = true;
    this.settleTo(clamp(next, min, max));
  }

  // ── Motion ───────────────────────────────────────────────────────────

  private settleTo(index: number, animate = true): void {
    this.target = index;
    if (!animate || reducedMotion()) {
      this.position = index;
      this.mode = 'idle';
      this.render(false);
      return;
    }
    this.mode = 'settle';
    this.schedule();
  }

  private cancelMotion(): void {
    if (this.wheelTimer !== null) {
      clearTimeout(this.wheelTimer);
      this.wheelTimer = null;
    }
    if (this.mode === 'fling' || this.mode === 'settle') this.mode = 'idle';
  }

  private schedule(): void {
    if (this.frame) return;
    this.lastFrameTime = 0;
    this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  private tick(time: number): void {
    this.frame = 0;
    const dt = this.lastFrameTime ? Math.min(64, time - this.lastFrameTime) : 16;
    this.lastFrameTime = time;
    if (this.mode === 'fling' || this.mode === 'settle') {
      const remaining = Math.abs(this.target - this.position);
      // Long flings decay like iOS; the final approach speeds up so the
      // last step never creeps.
      const tau =
        this.mode === 'fling' && this.wheelTimer === null
          ? Math.max(SNAP_TAU, FLING_TAU * Math.min(1, remaining / 3))
          : SNAP_TAU;
      this.position = approach(this.position, this.target, dt, tau);
      if (this.position === this.target && this.wheelTimer === null) this.mode = 'idle';
    }
    this.render(false);
    if ((this.mode === 'fling' || this.mode === 'settle') && !this.frame) {
      this.frame = requestAnimationFrame((t) => this.tick(t));
    }
  }

  // ── Rendering ────────────────────────────────────────────────────────

  private displayIndex(): number {
    const { min, max } = this.opts;
    return this.mode === 'settle' ? this.target : indexAt(this.position, min, max);
  }

  private render(force: boolean): void {
    const { pxPerStep, min, max, labelEvery } = this.opts;
    const base = Math.round(this.position);
    if (force || base !== this.renderedBase) {
      this.renderedBase = base;
      const mark = this.opts.formatMark ?? this.opts.format;
      this.rows.forEach(({ row, label }, i) => {
        const index = base + i - this.half;
        const inRange = index >= min && index <= max;
        const major = index % labelEvery === 0;
        row.className = `dial__row${major ? ' is-major' : ''}${inRange ? '' : ' is-out'}`;
        label.textContent = inRange && major ? mark(index) : '';
      });
    }
    this.strip.style.transform = `translate3d(0, ${((base - this.position) * pxPerStep).toFixed(2)}px, 0)`;
    this.renderKnob();

    const shown = this.displayIndex();
    if (force || shown !== this.shownIndex) {
      this.shownIndex = shown;
      this.valueEl.textContent = this.opts.format(shown);
      this.updateAria();
      if (this.userDriven && shown !== this.emittedIndex) {
        this.emittedIndex = shown;
        this.haptic();
        this.opts.onChange(shown);
      }
    }
  }

  /**
   * Places the ridges on a cylinder that rolls without slipping: its surface
   * moves exactly as far as the ruler, so the knob tracks the finger.
   */
  private renderKnob(): void {
    const r = this.knobRadius;
    const turned = (this.position * this.opts.pxPerStep) / r;
    const phase = ((turned % RIDGE_ANGLE) + RIDGE_ANGLE) % RIDGE_ANGLE;
    const first = -Math.floor(RIDGES / 2);
    this.ridges.forEach((ridge, i) => {
      const angle = (first + i) * RIDGE_ANGLE - phase;
      const facing = Math.cos(angle);
      if (facing <= 0.08) {
        ridge.style.opacity = '0';
        return;
      }
      ridge.style.opacity = (0.2 + 0.8 * facing).toFixed(3);
      ridge.style.transform = `translate3d(0, ${(r * Math.sin(angle)).toFixed(2)}px, 0) scaleY(${facing.toFixed(3)})`;
    });
  }

  private updateAria(): void {
    const shown = Number.isNaN(this.shownIndex) ? this.target : this.shownIndex;
    const { toValue } = this.opts;
    this.el.setAttribute('aria-valuemin', String(toValue(this.opts.min)));
    this.el.setAttribute('aria-valuemax', String(toValue(this.opts.max)));
    this.el.setAttribute('aria-valuenow', String(toValue(shown)));
    this.el.setAttribute('aria-valuetext', this.opts.ariaText(shown));
  }

  private haptic(): void {
    if (this.mode !== 'drag' && this.mode !== 'fling') return;
    const now = performance.now();
    if (now - this.lastVibrate < 35 || reducedMotion()) return;
    this.lastVibrate = now;
    try {
      navigator.vibrate?.(4);
    } catch {
      /* unsupported */
    }
  }
}
