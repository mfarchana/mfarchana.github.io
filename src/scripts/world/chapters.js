import { ROAD_LENGTH, letters, mosaic, ribbon, road, roadBend, sea, signDistance } from './shapes.js';

export const LENS = 0.42; // half the view's height at distance 1 (about a 46 degree lens)

export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const lerp = (from, to, share) => from + (to - from) * share;
export const ease = (value) => {
  const share = clamp(value);
  return share * share * (3 - 2 * share);
};

const pageTop = (element) => element.getBoundingClientRect().top + window.scrollY;

const RESTING = { x: 0, y: 0, z: -10, yaw: 0, pitch: 0, stretch: [1, 1, 1], size: 1, wave: 0, curl: 0, twist: 0, plain: 0, shift: 0, fog: 0.035, strength: 1 };

/**
 * The story: which shape the blocks take at which part of the page.
 *   build()      the blocks
 *   range(view)  scroll positions between which the shape is complete
 *   pose(at)     where it is. at = { share: 0..1 of the range, since, left: pixels, scroll, view, opened: 0..1 }
 * Between two ranges the blocks travel from one shape to the next.
 */
export function readChapters(count) {
  const chapters = [];
  const find = (selector) => document.querySelector(selector);

  const hero = find('.hero');
  chapters.push({
    build: () => ribbon(count),
    range: ({ height }) => [0, Math.max(1, pageTop(hero) + hero.offsetHeight - height)],
    // A straight row of slats rolls up into a twisted ring. Scrolling turns it to face us and brings it closer.
    pose({ share, view, opened }) {
      const face = ease(share / 0.6);
      const start = view.wide ? { x: 0.7 + view.aspect * 1.8, y: 0, z: -10.6, yaw: -0.5, pitch: 0.24 } : { x: 0.5, y: -3.3, z: -14.5, yaw: -0.45, pitch: 0.4 };
      return {
        x: lerp(start.x, 0, face),
        y: lerp(start.y, 0, face),
        z: lerp(start.z, view.wide ? -6.4 : -9, ease(share)),
        yaw: lerp(start.yaw, 0, face),
        pitch: lerp(start.pitch, 0, face),
        curl: lerp(0.02, 1, opened),
        twist: 1.5 * opened,
      };
    },
  });

  for (const item of document.querySelectorAll('.highlights dl > div')) {
    const text = item.querySelector('dd').textContent.trim();
    let height = 1;
    chapters.push({
      build(view) {
        const shape = letters(count, view.wide ? [text] : text.split(' '));
        height = shape.height;
        return shape.blocks;
      },
      range({ height: screen }) {
        const top = pageTop(item);
        return [top - screen * 0.12, top + item.offsetHeight - screen * 0.88];
      },
      pose({ share, view }) {
        const halfHeight = LENS * 10;
        const width = Math.min(halfHeight * view.aspect * 1.56, (halfHeight * 1.05) / height);
        return { y: halfHeight * 0.14, yaw: lerp(-0.42, 0.42, share), pitch: 0.1, stretch: [width, width, width], size: width };
      },
    });
  }

  const pictureChapter = (image, range) => ({
    image,
    build: () => mosaic(count, image.dataset.mosaic),
    range,
    // The mosaic arrives tilted and in relief, lies flat exactly over the picture, and becomes it.
    pose({ since, left, view }) {
      const box = image.getBoundingClientRect();
      const unit = (LENS * 10 * 2) / view.height; // one pixel, ten units away
      const settled = Math.min(ease(since / (view.height * 0.26)), ease((left + view.height * 0.04) / (view.height * 0.16)));
      const [width, height] = [box.width * unit, box.height * unit];
      return {
        x: (box.left + box.width / 2 - view.width / 2) * unit,
        y: (view.height / 2 - box.top - box.height / 2) * unit,
        yaw: (1 - settled) * -0.55,
        pitch: (1 - settled) * 0.16,
        stretch: [width, height, width * lerp(0.3, 0.001, settled)],
        size: [width, height, width],
        plain: settled,
        reveal: Math.min(ease((since / view.height - 0.2) / 0.1), ease(left / (view.height * 0.08))),
      };
    },
  });
  const whileInView = (element) => ({ height }) => {
    const middle = pageTop(element) + element.offsetHeight / 2;
    return [middle - height * 0.84, middle - height * 0.22];
  };

  const portrait = find('.portrait[data-mosaic]');
  if (portrait) chapters.push(pictureChapter(portrait, whileInView(portrait)));

  const stations = [...document.querySelectorAll('.station[data-year]')];
  if (stations.length > 0) {
    const section = find('#experience');
    let stops = [];
    chapters.push({
      build: () => road(count, stations.map((station) => station.dataset.year)),
      range({ height, wide }) {
        const start = pageTop(section) - height * (wide ? 0.45 : 0.2);
        const end = pageTop(section) + section.offsetHeight - height * 0.8;
        // The sign of a stop is right ahead while the top of its text is being read.
        stops = [[start, 0]];
        stations.forEach((station, index) => {
          const distance = signDistance(index, stations.length) - 8.5;
          const top = pageTop(station);
          stops.push([top - height * 0.62, distance - 2.5], [top + Math.min(station.offsetHeight * 0.5, height * 0.4), distance]);
        });
        stops.push([end, signDistance(stations.length - 1, stations.length) + 5]);
        return [start, end];
      },
      pose({ scroll, view }) {
        const next = Math.max(1, stops.findIndex(([position]) => position > scroll));
        const [from, to] = scroll >= stops.at(-1)[0] ? [stops.at(-2), stops.at(-1)] : [stops[next - 1], stops[next]];
        const along = lerp(from[1], to[1], ease((scroll - from[0]) / Math.max(1, to[0] - from[0])));
        const slope = (roadBend(along + 3) - roadBend(along + 1)) / 2;
        return {
          eye: [roadBend(along), 1.35, -Math.min(along, ROAD_LENGTH)],
          yaw: Math.atan(slope) * 0.8,
          pitch: 0.02,
          shift: view.wide ? 0.44 : 0,
          fog: 0.042,
        };
      },
    });
  }

  const screen = find('.spotlight-screen img[data-mosaic]');
  if (screen) {
    const section = screen.closest('.spotlight');
    const scrollPast = whileInView(screen);
    chapters.push(
      pictureChapter(screen, (view) => {
        if (!section.classList.contains('is-scene')) return scrollPast(view);
        const top = pageTop(section) - 60;
        return [top, top + section.offsetHeight - view.height + 60];
      }),
    );
  }

  const contact = find('.contact');
  const quiet = find('#skills') ?? find('#projects') ?? find('#certifications');
  if (quiet) {
    chapters.push({
      build: () => sea(count),
      range: ({ height }) => [pageTop(quiet) - height * 0.45, pageTop(contact) - height],
      pose: ({ view }) => ({ y: view.wide ? -2.5 : -2.9, z: -4.5, pitch: 0.16, wave: 0.42, fog: 0.05, strength: 0.85 }),
    });
  }

  let wordmarkHeight = 1;
  chapters.push({
    build() {
      const shape = letters(count, find('.hero h1').textContent.trim().split(/\s+/), { align: 'left' });
      wordmarkHeight = shape.height;
      return shape.blocks;
    },
    range({ height }) {
      const end = document.documentElement.scrollHeight - height;
      return [end - height * 0.06, end];
    },
    pose({ view }) {
      const halfHeight = LENS * 10;
      const halfWidth = halfHeight * view.aspect;
      const width = view.wide ? Math.min(halfWidth * 0.86, (halfHeight * 1.35) / wordmarkHeight) : halfWidth * 1.6;
      return {
        x: view.wide ? halfWidth * 0.4 : 0,
        y: view.wide ? 0 : halfHeight * 0.46,
        yaw: view.wide ? -0.34 : -0.16,
        pitch: 0.06,
        stretch: [width, width, width],
        size: width,
      };
    },
  });

  return chapters.map((chapter) => ({ ...chapter, pose: (at) => ({ ...RESTING, ...chapter.pose(at) }) }));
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
