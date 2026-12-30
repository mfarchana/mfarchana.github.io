import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { startSpotlight } from './spotlight.js';
import { startWorld } from './world/world.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

const REVEAL_GROUPS = ['.skills > div', '.background > div', '.project', '.certifications li'];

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

function showProgress() {
  gsap.fromTo('.scroll-progress', { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });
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
      start: 'top 92%',
      once: true,
      onEnter: (batch) =>
        gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out', stagger: 0.07, clearProps: 'all' }),
    });
  }
}

/** Section titles rise into place word by word. The whole title stays readable for assistive technology. */
function setTitles() {
  for (const title of gsap.utils.toArray('h2').filter(isBelowScreen)) {
    const split = SplitText.create(title, { type: 'words', mask: 'words' });
    gsap.from(split.words, {
      yPercent: 105,
      duration: 1,
      ease: 'expo.out',
      stagger: 0.06,
      scrollTrigger: { trigger: title, start: 'top 88%', once: true },
      onComplete: () => split.revert(),
    });
  }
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

/** Scenes can make the page longer, so a link such as /#skills has to be followed again. */
function restoreLinkedSection() {
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const navigation = performance.getEntriesByType('navigation')[0];
  if (target && navigation?.type === 'navigate') target.scrollIntoView({ behavior: 'instant' });
}

export function startAnimations() {
  // Everything inside is undone if the visitor turns on reduced motion while the page is open.
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    const stopSmoothScroll = smoothScroll();
    const stopSpotlight = startSpotlight();
    showProgress();
    revealGroups();
    setTitles();
    markSection();
    ScrollTrigger.refresh();
    const stopWorld = startWorld();
    restoreLinkedSection();
    return () => {
      stopSmoothScroll();
      stopSpotlight();
      stopWorld();
    };
  });
}
