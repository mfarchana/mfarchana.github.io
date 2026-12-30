/** Turns every skill with evidence into a button that shows the roles, projects and certificates behind it. */
export function connectSkills() {
  const panel = document.querySelector('.evidence');
  const tags = document.querySelectorAll('.skills [data-evidence]');
  if (!panel || tags.length === 0) return;

  const title = panel.querySelector('.evidence-skill');
  const items = [...panel.querySelectorAll('[data-index]')];
  let selected = null;

  function select(button, indexes) {
    if (button === selected) return;
    selected?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    selected = button;
    title.textContent = button.textContent;
    for (const item of items) item.hidden = !indexes.includes(item.dataset.index);
  }

  const buttons = [...tags].map((tag) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = tag.textContent;
    button.setAttribute('aria-pressed', 'false');
    const show = () => select(button, tag.dataset.evidence.split(' '));
    button.addEventListener('click', show);
    button.addEventListener('focus', show);
    button.addEventListener('pointerenter', (event) => event.pointerType === 'mouse' && show());
    tag.replaceChildren(button);
    return { button, show };
  });

  buttons[0].show();
  panel.hidden = false;
}
