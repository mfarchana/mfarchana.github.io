/** Anything that keeps moving by itself needs a way to stop it, also without a mouse. */
export function connectMarquee() {
  const marquee = document.querySelector('.marquee');
  const button = document.querySelector('.pause');
  if (!marquee || !button) return;
  button.hidden = false;
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', String(marquee.classList.toggle('is-paused')));
  });
}
