import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger, SplitText);

const REVEAL_GROUPS = [
  '.about-visual > *',
  '.job',
  '.project',
  '.skills > div',
  '.certifications li',
];

const isBelowScreen = (element) => element.getBoundingClientRect().top > window.innerHeight;

/** Smooth wheel scrolling on GSAP's clock, so scrolling and animation never drift apart. */
function smoothScroll() {
  // "anchors" lets a menu click take over even while the page is still gliding from the wheel.
  const lenis = new Lenis({ anchors: true });
  const update = (time) => lenis.raf(time * 1000);
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(update);
  gsap.ticker.lagSmoothing(0);
  return () => {
    gsap.ticker.remove(update);
    lenis.destroy();
  };
}

/** Room, person and text leave the opening at different speeds, which gives the photo depth. */
function deepenHero() {
  const leave = { ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } };
  gsap.to('.hero-room', { yPercent: 14, scale: 1.1, ...leave });
  gsap.to('.hero-person', { yPercent: 7, ...leave });
  gsap.to('.hero-copy', { y: -70, ...leave });
}

/** With a mouse, the person and the room behind also shift a little against each other. */
function followPointer() {
  const layers = [
    ['.hero-person img', -14],
    ['.hero-room', 10],
  ].filter(([selector]) => document.querySelector(selector));
  const moves = layers.map(([selector, distance]) => [gsap.quickTo(selector, 'x', { duration: 0.9, ease: 'power3.out' }), distance]);
  const hero = document.querySelector('.hero');
  const follow = (event) => {
    for (const [move, distance] of moves) move((event.clientX / window.innerWidth - 0.5) * 2 * distance);
  };
  hero.addEventListener('pointermove', follow);
  return () => hero.removeEventListener('pointermove', follow);
}

/**
 * Rows and cards rise into place once. Anything already on screen is left alone, so nothing flickers.
 * They are only transparent until then, not hidden, so the Tab key still reaches what is inside.
 */
function revealGroups() {
  for (const selector of REVEAL_GROUPS) {
    const items = gsap.utils.toArray(selector).filter(isBelowScreen);
    if (items.length === 0) continue;
    gsap.set(items, { opacity: 0, y: 28 });
    ScrollTrigger.batch(items, {
      start: 'top 94%',
      once: true,
      onEnter: (batch) =>
        gsap.to(batch, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.06, clearProps: 'all' }),
    });
  }
}

/** Section titles rise into place word by word. The whole title stays readable for assistive technology. */
function setTitles() {
  for (const title of gsap.utils.toArray('h2, .big-name').filter(isBelowScreen)) {
    const split = SplitText.create(title, { type: 'words', mask: 'words' });
    gsap.from(split.words, {
      yPercent: 105,
      duration: 1,
      ease: 'expo.out',
      stagger: 0.06,
      scrollTrigger: { trigger: title, start: 'top 90%', once: true },
      onComplete: () => split.revert(),
    });
  }
}

/** The line of the timeline fills up with the page, and lights the dot of every job it passes. */
function fillTimeline() {
  const start = 'top 62%';
  gsap.from('.timeline-line span', {
    scaleY: 0,
    ease: 'none',
    scrollTrigger: { trigger: '.timeline-line', start, end: 'bottom 62%', scrub: 0.3 },
  });
  const jobs = gsap.utils.toArray('.job');
  for (const job of jobs) {
    job.classList.add('is-ahead');
    ScrollTrigger.create({
      trigger: job.querySelector('summary'),
      start,
      onEnter: () => job.classList.remove('is-ahead'),
      onLeaveBack: () => job.classList.add('is-ahead'),
    });
  }
  return () => jobs.forEach((job) => job.classList.remove('is-ahead'));
}

/** Marks the section being read in the menu. */
function markSection() {
  for (const link of document.querySelectorAll('.menu a[href^="#"]')) {
    const section = document.querySelector(link.hash);
    ScrollTrigger.create({
      trigger: section,
      start: 'top 55%',
      end: 'bottom 55%',
      onToggle: ({ isActive }) => (isActive ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')),
    });
  }
}

/** Opening a role makes the page longer, so everything below has to be measured again. */
function measureAfterToggle() {
  const measure = gsap.delayedCall(0.5, () => ScrollTrigger.refresh()).pause();
  const restart = () => measure.restart(true);
  const jobs = [...document.querySelectorAll('.job')];
  for (const job of jobs) job.addEventListener('toggle', restart);
  return () => jobs.forEach((job) => job.removeEventListener('toggle', restart));
}

export function startAnimations() {
  // Everything inside is undone if the visitor turns on reduced motion while the page is open.
  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const stopSmoothScroll = smoothScroll();
    deepenHero();
    revealGroups();
    setTitles();
    markSection();
    const showWholeTimeline = fillTimeline();
    const stopMeasuring = measureAfterToggle();
    return () => {
      stopSmoothScroll();
      stopMeasuring();
      showWholeTimeline();
    };
  });
  media.add('(prefers-reduced-motion: no-preference) and (hover: hover) and (min-width: 1000px)', followPointer);
}
