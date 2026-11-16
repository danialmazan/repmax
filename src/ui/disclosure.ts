// A one-tap expandable section. The height animates with the
// `grid-template-rows: 0fr → 1fr` technique (no JS measuring); collapsed
// content is `visibility: hidden`, so it leaves the tab order and the
// accessibility tree.

let counter = 0;

export interface Disclosure {
  el: HTMLElement;
  /** Element to fill with the section's content. */
  body: HTMLElement;
  title: HTMLElement;
  setOpen(open: boolean): void;
}

export function createDisclosure(options: {
  className?: string;
  open: boolean;
  onToggle: (open: boolean) => void;
}): Disclosure {
  const id = `disclosure-${++counter}`;
  const el = document.createElement('section');
  el.className = `panel ${options.className ?? ''}`.trim();

  const heading = document.createElement('h2');
  heading.className = 'panel__heading';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'panel__toggle';
  button.setAttribute('aria-controls', id);
  const title = document.createElement('span');
  title.className = 'panel__title';
  const chevron = document.createElement('span');
  chevron.className = 'panel__chevron';
  chevron.setAttribute('aria-hidden', 'true');
  button.append(title, chevron);
  heading.append(button);

  const region = document.createElement('div');
  region.className = 'panel__region';
  region.id = id;
  const body = document.createElement('div');
  body.className = 'panel__body';
  region.append(body);
  el.append(heading, region);

  let open = options.open;
  const apply = (): void => {
    el.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => {
    open = !open;
    apply();
    options.onToggle(open);
  });
  apply();

  return {
    el,
    body,
    title,
    setOpen(next) {
      if (next === open) return;
      open = next;
      apply();
    },
  };
}
