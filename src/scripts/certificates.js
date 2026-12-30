/** Opens certificate scans on top of the page: a title card that turns over once the scan has loaded. */
export function openCertificatesInPlace() {
  const dialog = document.querySelector('.scan');
  const links = [...document.querySelectorAll('a[data-scan]')];
  if (!dialog || links.length === 0) return;

  const card = dialog.querySelector('.scan-card');
  const image = card.appendChild(document.createElement('img'));
  const part = (name) => dialog.querySelector(`[data-part="${name}"]`);
  let current = 0;

  function show(index) {
    current = (index + links.length) % links.length;
    const { name, detail, width, height } = links[current].dataset;
    card.classList.remove('is-turned');
    dialog.style.setProperty('--scan-width', width);
    dialog.style.setProperty('--scan-height', height);
    part('name').textContent = name;
    part('detail').textContent = detail;
    part('caption').textContent = `${name} (${current + 1} of ${links.length})`;
    image.alt = `Certificate: ${name}`;
    image.src = links[current].href;
    // decode() also waits for the new scan, so the previous one never flashes up.
    image.decode().then(
      () => links[current].href === image.src && card.classList.add('is-turned'),
      () => {},
    );
  }

  links.forEach((link, index) =>
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dialog.showModal();
      show(index);
    }),
  );

  part('previous').addEventListener('click', () => show(current - 1));
  part('next').addEventListener('click', () => show(current + 1));
  part('close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  // The page behind stays where it is; zooming with ctrl and the wheel still works.
  dialog.addEventListener(
    'wheel',
    (event) => {
      event.stopPropagation(); // keeps it from the smooth scrolling, which listens on the window
      if (!event.ctrlKey) event.preventDefault();
    },
    { passive: false },
  );
}
