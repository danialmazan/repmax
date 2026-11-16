// Service worker registration and the "new version" prompt. Adapted from
// seven_owls/src/pwa.ts, without React. A waiting worker only takes over
// when the user taps Update, so the page never reloads mid-use.

export interface UpdatePrompt {
  show(apply: () => void, dismiss: () => void): void;
  hide(): void;
}

const CHECK_INTERVAL_MS = 60_000;

export function registerServiceWorker(prompt: UpdatePrompt, base: string): void {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let registration: ServiceWorkerRegistration | null = null;
  let reloadRequested = false;
  let lastCheck = Date.now();

  const offer = (worker: ServiceWorker): void => {
    prompt.show(
      () => {
        reloadRequested = true;
        worker.postMessage('SKIP_WAITING');
      },
      () => prompt.hide(),
    );
  };

  sw.addEventListener('controllerchange', () => {
    if (reloadRequested) location.reload();
  });

  const watch = (reg: ServiceWorkerRegistration): void => {
    // Only offer an update when a previous version is in control (not on first install).
    if (reg.waiting && sw.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && sw.controller) offer(worker);
      });
    });
  };

  const check = (): void => {
    if (document.visibilityState === 'hidden' || Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
    lastCheck = Date.now();
    registration?.update().catch(() => {
      /* offline: try again later */
    });
  };

  const start = (): void => {
    sw.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
      .then((reg) => {
        registration = reg;
        watch(reg);
      })
      .catch(() => {
        /* unsupported or blocked: the app still works online */
      });
  };

  // Register after load so it never competes with the first paint.
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });

  addEventListener('focus', check);
  addEventListener('online', check);
  document.addEventListener('visibilitychange', check);
}

/** A small bottom toast with Update / dismiss buttons. */
export function createUpdateToast(labels: () => { message: string; action: string; dismiss: string }): UpdatePrompt {
  let toast: HTMLElement | null = null;
  return {
    show(apply, dismiss) {
      if (toast) return;
      const { message, action, dismiss: close } = labels();
      toast = document.createElement('div');
      toast.className = 'toast';
      toast.setAttribute('role', 'status');
      const text = document.createElement('span');
      text.textContent = message;
      const update = document.createElement('button');
      update.type = 'button';
      update.className = 'toast__action';
      update.textContent = action;
      update.addEventListener('click', () => {
        update.disabled = true;
        apply();
      });
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'toast__close';
      x.setAttribute('aria-label', close);
      x.textContent = '×';
      x.addEventListener('click', dismiss);
      toast.append(text, update, x);
      document.body.append(toast);
    },
    hide() {
      toast?.remove();
      toast = null;
    },
  };
}
