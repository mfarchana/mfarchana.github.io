import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const WIDE_SCREEN = '(min-width: 1000px)';
const LINE_START = 0.5; // where the line's tip starts, as a share of the screen width
const HOLD = 0.15; // pause at the end before the page moves on, as a share of the screen height

/**
 * Turns the experience list into a timeline that stays on screen while scrolling moves
 * it sideways. The section grows by the distance the track has to travel and a CSS
 * "sticky" stage does the pinning, so the page keeps scrolling normally throughout.
 * On screens where the timeline would not fit, the plain vertical list stays.
 */
export function pinExperience() {
  const section = document.querySelector('#experience');
  const stage = section?.querySelector('.stage');
  const track = section?.querySelector('.track');
  const heading = section?.querySelector('h2');
  if (!section || !stage || !track || !heading) return () => {};

  const line = section.querySelector('.track-line');
  const stations = gsap.utils.toArray('.station', section);
  const wideScreen = matchMedia(WIDE_SCREEN);
  let distance = 0;
  let lineStart = 0;

  function layout() {
    section.classList.remove('is-pinned');
    section.style.height = '';
    distance = 0;
    // Never try the timeline on narrow screens: even measuring it can register as a layout jump.
    if (!wideScreen.matches) return;

    // The full-width timeline keeps the left edge of the normal page column.
    section.style.setProperty('--edge', `${heading.getBoundingClientRect().left}px`);
    section.classList.add('is-pinned');
    distance = track.scrollWidth - track.clientWidth;
    const fits = distance > 0 && stage.offsetHeight <= window.innerHeight + 1;
    if (!fits) {
      section.classList.remove('is-pinned');
      distance = 0;
      return;
    }
    track.style.setProperty('--track-width', `${track.scrollWidth}px`);
    lineStart = (window.innerWidth * LINE_START) / track.scrollWidth;
    section.style.height = `${stage.offsetHeight + distance + window.innerHeight * HOLD}px`;
  }

  layout();
  ScrollTrigger.addEventListener('refreshInit', layout);

  const scrollTrigger = () => ({
    trigger: section,
    start: 'top top',
    end: () => `+=${distance || 1}`,
    scrub: true,
    invalidateOnRefresh: true,
  });
  gsap.to(track, { x: () => -distance, ease: 'none', scrollTrigger: scrollTrigger() });
  gsap.fromTo(line, { scaleX: () => lineStart }, { scaleX: 1, ease: 'none', scrollTrigger: scrollTrigger() });

  // A role lights up when the tip of the line reaches it. Roles the line already covers
  // at the start light up while the section is still scrolling into view.
  const startOf = (station) => {
    const position = station.offsetLeft / track.scrollWidth;
    const scrolled = ((position - lineStart) / (1 - lineStart)) * distance;
    return scrolled > 0 ? `top+=${scrolled} top` : 'top 65%';
  };
  for (const station of stations) {
    ScrollTrigger.create({
      trigger: section,
      start: () => startOf(station),
      end: 'max',
      onToggle: ({ isActive }) => station.classList.toggle('is-reached', isActive),
      onRefresh: ({ isActive, progress }) => station.classList.toggle('is-reached', isActive || progress === 1),
    });
  }

  return () => {
    ScrollTrigger.removeEventListener('refreshInit', layout);
    section.classList.remove('is-pinned');
    section.style.height = '';
    stations.forEach((station) => station.classList.remove('is-reached'));
  };
}
