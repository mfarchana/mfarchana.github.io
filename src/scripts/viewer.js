const CERTIFICATES = 'certificates';
const SWIPE_DISTANCE = 50;

/**
 * Opens certificates and pictures on top of the page. A certificate is a title card that turns over once
 * the scan has loaded; a picture just appears. Previous and Next stay within the group that was opened.
 */
export function openPicturesInPlace() {
  const dialog = document.querySelector('.scan');
  const allLinks = [...document.querySelectorAll('a[data-scan]')];
  if (!dialog || allLinks.length === 0) return;

  const card = dialog.querySelector('.scan-card');
  const image = card.appendChild(document.createElement('img'));
  const part = (name) => dialog.querySelector(`[data-part="${name}"]`);
  let links = [];
  let current = 0;

  function show(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    const { name, detail = '', width, height } = link.dataset;
    card.classList.remove('is-turned');
    dialog.style.setProperty('--scan-width', width);
    dialog.style.setProperty('--scan-height', height);
    part('name').textContent = name;
    part('detail').textContent = detail;
    part('caption').textContent = links.length > 1 ? `${name} (${current + 1} of ${links.length})` : name;
    image.alt = name;
    image.src = link.href;
    // decode() also waits for the new picture, so the previous one never flashes up.
    image.decode().then(
      () => link.href === image.src && card.classList.add('is-turned'),
      () => {},
    );
  }

  function open(link) {
    const group = link.dataset.scan;
    links = allLinks.filter((other) => other.dataset.scan === group);
    dialog.classList.toggle('is-photo', group !== CERTIFICATES);
    part('previous').hidden = links.length < 2;
    part('next').hidden = links.length < 2;
    dialog.showModal();
    show(links.indexOf(link));
  }

  const step = (offset) => links.length > 1 && show(current + offset);

  for (const link of allLinks) {
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(link);
    });
  }

  part('previous').addEventListener('click', () => step(-1));
  part('next').addEventListener('click', () => step(1));
  part('close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  });
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());

  // One finger swipes to the next picture. Two fingers, or a page that is zoomed in, are left to the browser.
  let swipeStart = null;
  dialog.addEventListener(
    'touchstart',
    (event) => {
      const isZoomed = (window.visualViewport?.scale ?? 1) > 1.05;
      swipeStart = event.touches.length === 1 && !isZoomed ? event.touches[0].clientX : null;
    },
    { passive: true },
  );
  dialog.addEventListener('touchend', (event) => {
    if (swipeStart === null) return;
    const distance = event.changedTouches[0].clientX - swipeStart;
    swipeStart = null;
    if (Math.abs(distance) > SWIPE_DISTANCE) step(distance < 0 ? 1 : -1);
  });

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
