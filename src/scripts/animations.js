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

/** Counts the first number in each figure up from zero, keeping its text and format ("1,250 users"). */
function countUp() {
  for (const element of gsap.utils.toArray('.highlights dd').filter(isBelowScreen)) {
    const text = element.textContent.trim();
    const match = /\d[\d,]*(\.\d+)?/.exec(text);
    if (!match) continue;
    const decimals = match[1] ? match[1].length - 1 : 0;
    const format = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: match[0].includes(','),
    });
    const counter = { value: 0 };
    const show = () => (element.textContent = text.replace(match[0], format.format(counter.value)));
    gsap.to(counter, {
      value: Number(match[0].replaceAll(',', '')),
      duration: 1.4,
      ease: 'power2.out',
      onUpdate: show,
      onComplete: () => (element.textContent = text),
      scrollTrigger: { trigger: element, start: 'top bottom', once: true },
    });
  }
}

/** Section titles are set letter by letter. The whole title stays readable for assistive technology. */
function setTitles() {
  for (const title of gsap.utils.toArray('h2').filter(isBelowScreen)) {
    const split = SplitText.create(title, { type: 'words,chars', mask: 'words' });
    gsap.from(split.chars, {
      yPercent: 110,
      rotate: 8,
      duration: 0.9,
      ease: 'expo.out',
      stagger: 0.025,
      scrollTrigger: { trigger: title, start: 'top 88%', once: true },
      onComplete: () => split.revert(),
    });
  }
}

/** The words of the name leave in different directions as the machine comes closer. */
function partName() {
  gsap.utils.toArray('.name-word').forEach((word, index) => {
    gsap.to(word, {
      xPercent: [-14, 22, -30][index % 3],
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: () => `+=${window.innerHeight * 0.8}`, scrub: true },
    });
  });
}

/** Each label comes and goes with its number, instead of sliding across the next one. */
function showLabels() {
  for (const item of gsap.utils.toArray('.world .highlights dl > div')) {
    const trigger = { trigger: item, scrub: true };
    gsap
      .timeline({ scrollTrigger: { ...trigger, start: 'top 45%', end: 'bottom 62%' } })
      .fromTo(item.querySelector('dt'), { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'none' })
      .to(item.querySelector('dt'), { opacity: 0, duration: 0.15, ease: 'none' }, 0.85);
  }
}

/** Marks the section being read in the menu. */
function markSection() {
  for (const link of document.querySelectorAll('.site-header nav a')) {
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
    if (!document.documentElement.classList.contains('world')) countUp();
    setTitles();
    partName();
    showLabels();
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
