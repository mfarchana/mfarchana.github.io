import { ScrollTrigger } from 'gsap/ScrollTrigger';

const WIDE_SCREEN = '(min-width: 1000px)'; // also in global.css
const HEADER = 60;
const FIRST_POINT = 0.2; // share of the scene spent on turning the screen before the first point
const LAST_POINT = 0.88; // the last point opens here, leaving time to read it

/**
 * The screenshot turns from lying tilted to facing the reader. On wide screens where
 * everything fits, the section also stays in view while scrolling opens its points one by one.
 * Elsewhere all points are simply open.
 */
export function startSpotlight() {
  const section = document.querySelector('.spotlight');
  if (!section) return () => {};
  const content = section.querySelector('.spotlight-grid');
  const points = [...section.querySelectorAll('details')];
  const wideScreen = matchMedia(WIDE_SCREEN);
  const listeners = new AbortController();
  let scene = null;
  let reached = 0;

  function layout() {
    // Measured the way the scene looks: points closed, in its tighter layout.
    section.classList.add('is-measuring');
    section.classList.toggle('is-scene', wideScreen.matches);
    if (!scene) for (const point of points) point.open = !wideScreen.matches;
    const fits = wideScreen.matches && content.offsetHeight <= window.innerHeight - HEADER;
    section.classList.toggle('is-scene', fits);
    section.classList.remove('is-measuring');
    if (!fits) for (const point of points) point.open = true;
    if (scene === fits) return;
    scene = fits;
    reached = 0;
    for (const point of points) {
      // A shared name makes the browser keep only one of them open.
      if (scene) point.name = 'spotlight';
      else point.removeAttribute('name');
      point.open = !scene;
      point.classList.remove('is-reached');
    }
  }

  function reach(progress) {
    if (!scene) return;
    const share = (progress - FIRST_POINT) / (LAST_POINT - FIRST_POINT);
    const count = share < 0 ? 0 : Math.min(points.length, 1 + Math.floor(share * (points.length - 1) + 0.001));
    if (count === reached) return;
    reached = count;
    points.forEach((point, index) => {
      point.classList.toggle('is-reached', index < count);
      point.open = index === count - 1;
    });
  }

  for (const point of points) {
    const options = { signal: listeners.signal };
    point.addEventListener('pointerenter', (event) => scene && event.pointerType === 'mouse' && (point.open = true), options);
    // One point is always open in the scene, so a click right after hovering must not close it.
    point.querySelector('summary').addEventListener('click', (event) => scene && point.open && event.preventDefault(), options);
  }

  layout();
  ScrollTrigger.addEventListener('refreshInit', layout);
  const tilt = ({ progress }) => section.style.setProperty('--tilt', (1 - progress).toFixed(4));
  ScrollTrigger.create({
    trigger: section,
    start: 'top 85%',
    end: () => (scene ? 'top+=200 top' : 'top 10%'),
    onUpdate: tilt,
    onRefresh: tilt,
  });
  const steps = ({ progress }) => reach(progress);
  ScrollTrigger.create({ trigger: section, start: 'top top', end: 'bottom bottom', onUpdate: steps, onRefresh: steps });

  return () => {
    listeners.abort();
    ScrollTrigger.removeEventListener('refreshInit', layout);
    section.classList.remove('is-scene');
    section.style.removeProperty('--tilt');
    for (const point of points) {
      point.removeAttribute('name');
      point.open = true;
    }
  };
}
