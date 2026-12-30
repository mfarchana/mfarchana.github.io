import { blinds, clamp, dial, ease, lerp, path, ring, ruler, swell } from './slats.js';

const HEADER = 60; // also in global.css

const pageTop = (element) => element.getBoundingClientRect().top + window.scrollY;

/** Where the ring fits on the first screen: next to the text, or below it on an upright screen. */
function heroSpot({ width, height }) {
  const texts = [...document.querySelectorAll('.name-word, .headline')].map((element) => element.getBoundingClientRect());
  if (width > height * 1.05) {
    const left = Math.max(...texts.map((box) => box.right));
    const room = width - left;
    const diameter = clamp(room * 0.98, height * 0.62, (height - HEADER) * 0.9);
    return { x: Math.max(left + room / 2, left + diameter * 0.42), y: (height + HEADER) / 2, diameter, yaw: -0.5, pitch: 0.24 };
  }
  const top = pageTop(document.querySelector('.hero .actions')) + document.querySelector('.hero .actions').offsetHeight;
  const room = Math.max(window.innerHeight - top, width * 0.6); // on a very small screen it may run off the bottom
  return { x: width / 2, y: top + room / 2, diameter: clamp(room * 1.12, 0, width * 0.94), yaw: -0.45, pitch: 0.45 };
}

/**
 * The story: which arrangement the slats take at which part of the page.
 *   range(view)   scroll positions between which the arrangement is complete
 *   besideText    on narrow screens the slats fade while they travel to or from here, across the text
 *   arrange(at)   the arrangement right now. at = { share: 0..1 of the range, since, left: pixels, scroll, view, time, opened: 0..1 }
 * Between two ranges the slats travel from one arrangement to the next.
 */
export function readChapters(count) {
  const chapters = [];
  const find = (selector) => document.querySelector(selector);

  let spot;
  chapters.push({
    range(view) {
      spot = heroSpot(view);
      return [0, view.height * 0.28];
    },
    // A straight row of slats rolls up into the ring. Scrolling turns it to face the reader.
    arrange({ share, view, time, scroll, opened }) {
      const face = ease(share);
      return ring(count, view, {
        ...spot,
        yaw: lerp(spot.yaw, 0.1, face),
        pitch: lerp(spot.pitch, 0, face),
        curl: lerp(0.02, 1, opened),
        twist: 1.5 * opened,
        turned: time * 0.3 + (scroll / view.height) * 1.6,
      });
    },
  });

  // The key numbers themselves are ordinary text; the slats take turns as a swell below and a dial around them.
  document.querySelectorAll('.highlights dl > div').forEach((item, index) => {
    const [number, label] = [item.querySelector('dd'), item.querySelector('dt')];
    chapters.push({
      range({ height }) {
        const top = pageTop(item);
        // The swell clears the way for the next number; the dial leaves the screen together with its own.
        return [top - height * 0.27, top + item.offsetHeight - height * (index % 2 === 0 ? 0.64 : 0.48)];
      },
      arrange({ share, view, time }) {
        const [above, below] = [number.getBoundingClientRect(), label.getBoundingClientRect()];
        if (index % 2 === 0) {
          const room = view.height - below.bottom;
          return swell(count, view, { y: below.bottom + room * 0.5, height: clamp(room * 0.62, 40, 260), time });
        }
        const radius = Math.min(view.width * 0.4, view.height * 0.36);
        return dial(count, view, { x: view.width / 2, y: (above.top + below.bottom) / 2, radius, filled: ease(share / 0.75), time });
      },
    });
  });

  const pictureChapter = (image, range) => ({
    image,
    range,
    // The blinds arrive open, close over the picture, and make way for the real one.
    arrange({ since, left, view, chapter }) {
      // They open again before moving on, except in a single column: there they would run into the text below.
      const leaving = view.wide ? left / view.height : 1;
      const closing = view.wide ? 0.3 : 0.2;
      const closed = Math.min(ease(since / (view.height * closing)), ease((leaving + 0.04) / 0.16));
      chapter.reveal = Math.min(ease((since / view.height - closing + 0.01) / 0.06), ease(leaving / 0.06));
      return blinds(count, view, { box: image.getBoundingClientRect(), open: 1 - closed, hasPhoto: chapter.hasPhoto });
    },
  });
  const whileInView = (element) => ({ height, wide }) => {
    const middle = pageTop(element) + element.offsetHeight / 2;
    return [middle - height * (wide ? 0.86 : 0.72), wide ? middle - height * 0.2 : middle + element.offsetHeight / 2 - HEADER];
  };

  const portrait = find('.portrait');
  if (portrait) chapters.push(pictureChapter(portrait, whileInView(portrait)));

  const pageShare = (scroll) => clamp(scroll / Math.max(1, document.documentElement.scrollHeight - window.innerHeight));
  const margin = ({ width }) => {
    const wrap = find('main .section .wrap');
    const { paddingRight } = getComputedStyle(wrap);
    return Math.max(0, (width - wrap.offsetWidth) / 2) + parseFloat(paddingRight);
  };

  const experience = find('#experience');
  if (experience) {
    let reach = 0;
    chapters.push({
      besideText: true,
      range(view) {
        const top = pageTop(experience);
        reach = margin(view) * 0.6;
        return [top - view.height * (view.wide ? 0.5 : 0.3), top + experience.offsetHeight - view.height * 0.85];
      },
      // The path runs next to the text. Where there is only room for the text, the ruler takes its place.
      arrange({ scroll, view, chapter }) {
        if (!view.wide) return ruler(count, view, { progress: pageShare(scroll), reach, dark: true });
        return path(count, view, { walked: ((scroll - chapter.start) / view.height) * 7, shift: 0.42 });
      },
    });
  }

  const screen = find('.spotlight-screen img');
  if (screen) {
    const section = screen.closest('.spotlight');
    const scrollPast = whileInView(screen);
    chapters.push(
      pictureChapter(screen, (view) => {
        if (!section.classList.contains('is-scene')) return scrollPast(view);
        const top = pageTop(section) - HEADER;
        return [top, top + section.offsetHeight - view.height + HEADER];
      }),
    );
  }

  const contact = find('.contact');
  const quiet = find('#skills') ?? find('#projects') ?? find('#certifications');
  if (quiet) {
    let reach = 0;
    chapters.push({
      besideText: true,
      range(view) {
        reach = margin(view) * 0.6;
        return [pageTop(quiet) - view.height * 0.3, pageTop(contact) - view.height * 0.62];
      },
      arrange: ({ scroll, view }) => ruler(count, view, { progress: pageShare(scroll), reach }),
    });
  }

  // The ring comes back for the last screen.
  chapters.push({
    range({ height }) {
      const end = document.documentElement.scrollHeight - window.innerHeight;
      return [end - height * 0.06, end];
    },
    arrange({ view, time }) {
      const { width, height } = view;
      const text = [...contact.querySelectorAll('.wrap > *')].map((element) => element.getBoundingClientRect());
      const turned = time * 0.3;
      if (width > height * 1.05) {
        const left = Math.max(...text.map((box) => box.right));
        const room = width - left;
        const diameter = clamp(room * 0.95, 0, (height - HEADER) * 0.86);
        return ring(count, view, { x: left + room / 2, y: (height + HEADER) / 2, diameter, yaw: 0.45, pitch: 0.2, turned });
      }
      const room = text[0].top - HEADER;
      return ring(count, view, { x: width / 2, y: HEADER + room / 2, diameter: clamp(room * 1.05, 0, width * 0.92), yaw: 0.4, pitch: 0.4, turned });
    },
  });

  return chapters;
}

/** Scroll positions for every chapter, in order and never overlapping. */
export function measureChapters(chapters, view) {
  let last = -1;
  for (const chapter of chapters) {
    const [start, end] = chapter.range(view);
    chapter.start = Math.max(start, last + 1);
    chapter.end = Math.max(end, chapter.start + 1);
    last = chapter.end;
  }
}
