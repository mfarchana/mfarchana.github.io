/** Turns every skill with evidence into a button that shows the roles, projects and certificates behind it. */
export function connectSkills() {
  const panel = document.querySelector('.evidence');
  const tags = document.querySelectorAll('.skills [data-evidence]');
  if (!panel || tags.length === 0) return;

  const hasOwnColumn = matchMedia('(min-width: 1000px)'); // also in global.css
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
    panel.hidden = false;
  }

  /** Where the panel covers part of the list, tapping the same skill again puts it away. */
  function putAway() {
    selected.setAttribute('aria-pressed', 'false');
    selected = null;
    panel.hidden = true;
  }

  const buttons = [...tags].map((tag) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = tag.textContent;
    button.setAttribute('aria-pressed', 'false');
    const show = () => select(button, tag.dataset.evidence.split(' '));
    button.addEventListener('click', () => (button === selected && !hasOwnColumn.matches ? putAway() : show()));
    button.addEventListener('focus', () => hasOwnColumn.matches && show());
    button.addEventListener('pointerenter', (event) => event.pointerType === 'mouse' && hasOwnColumn.matches && show());
    tag.replaceChildren(button);
    return { button, show };
  });

  document.querySelector('.evidence-hint').hidden = false;
  if (hasOwnColumn.matches) buttons[0].show();
}
