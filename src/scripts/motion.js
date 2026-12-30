// The page is complete without this file. Visitors who ask for reduced motion never download
// the rest, and for everyone else it waits until the page itself has loaded.
async function start() {
  const { startAnimations } = await import('./animations.js');
  startAnimations();
}

if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
