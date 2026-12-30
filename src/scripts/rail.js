/** Previous and next buttons for the sideways row of cards. They only show up when there is something to scroll. */
export function connectRail() {
  const rail = document.querySelector('.rail');
  const holder = document.querySelector('.rail-buttons');
  if (!rail || !holder) return;
  const buttons = [...holder.querySelectorAll('[data-step]')];

  function update() {
    const end = rail.scrollWidth - rail.clientWidth;
    holder.hidden = end < 8;
    for (const button of buttons) {
      const done = button.dataset.step === '-1' ? rail.scrollLeft < 8 : rail.scrollLeft > end - 8;
      // Not "disabled": that would drop the keyboard focus the moment the end is reached.
      button.setAttribute('aria-disabled', String(done));
    }
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const card = rail.firstElementChild;
      const width = card.getBoundingClientRect().width + parseFloat(getComputedStyle(rail).columnGap);
      const visible = Math.max(1, Math.floor(rail.clientWidth / width) - 1);
      const smooth = matchMedia('(prefers-reduced-motion: no-preference)').matches;
      rail.scrollBy({ left: Number(button.dataset.step) * width * visible, behavior: smooth ? 'smooth' : 'instant' });
    });
  }
  rail.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
}
