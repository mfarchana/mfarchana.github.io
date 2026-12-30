// Every shape is a list of blocks. The same blocks are used by all of them, so block 12 of the
// ribbon becomes block 12 of the next shape. Per block: x y z angle, width height depth spin, r g b pulse.
export const FLOATS_PER_BLOCK = 12;

// The palette, as in global.css.
const NAVY = [0x22, 0x22, 0x3b];
const SLATE = [0x4a, 0x4e, 0x69];
const MAUVE = [0x9a, 0x8c, 0x98];
const ROSE = [0xc9, 0xad, 0xa7];
const SHELL = [0xf2, 0xe9, 0xe4];

const TAU = Math.PI * 2;

/** Same numbers on every visit, so the page always looks the way it was designed. */
function createRandom(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Collects blocks up to a limit; the ones a shape has no use for hide inside it, without any size. */
function createBuilder(count, seed) {
  const random = createRandom(seed);
  const blocks = [];
  const add = (position, size, color, { angle = 0, spin = 0, pulse = 0 } = {}) => {
    if (blocks.length < count) blocks.push([...position, angle, ...size, spin, ...color.map((part) => part / 255), pulse]);
  };

  /** A few loose specks may float around the shape; "spread" is the half size of their box. */
  function finish({ specks = 0, spread } = {}) {
    for (let index = 0; index < specks; index++) {
      const size = 0.02 + random() * 0.05;
      add(spread.map((half) => (random() * 2 - 1) * half), [size, size, size], random() < 0.5 ? SHELL : ROSE, { angle: random() * TAU });
    }
    const visible = blocks.length;
    while (blocks.length < count) {
      const block = [...blocks[Math.floor(random() * visible)]];
      block.fill(0, 4, 7);
      blocks.push(block);
    }
    // Shuffled, so that neighbours in one shape come from all over the previous one.
    for (let index = count - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [blocks[index], blocks[other]] = [blocks[other], blocks[index]];
    }
    return new Float32Array(blocks.flat());
  }

  return { add, finish, random };
}

const mixColors = (from, to, share) => from.map((part, index) => part + (to[index] - part) * share);

/**
 * One thin ribbon of slats, closed into a ring. It is stored flat: x is the radius, the angle is the
 * place along the ribbon. The twist, and the way it unrolls from a straight line, happen while drawing.
 */
export const RIBBON_RADIUS = 2.7;
export function ribbon(count) {
  const { add, finish } = createBuilder(count, 23);
  const slats = count > 5000 ? 210 : 150;
  const gap = (TAU * RIBBON_RADIUS) / slats;
  for (let index = 0; index < slats; index++) {
    const share = index / slats;
    const color = mixColors(SHELL, ROSE, 0.5 - 0.5 * Math.cos(share * TAU));
    add([RIBBON_RADIUS, 0, 0], [1.15, gap * 0.5, 0.05], color, { angle: (share - 0.5) * TAU });
  }
  return finish();
}

/** The filled cells of some text, on a grid coarse enough for the number of blocks. */
function rasterize(lines, budget, align) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const measure = (size) => {
    context.font = `800 ${size}px "Archivo Variable", "Segoe UI", Arial, sans-serif`;
    if ('fontStretch' in context) context.fontStretch = 'expanded';
    return Math.max(...lines.map((line) => context.measureText(line).width));
  };
  const draw = (size) => {
    const width = Math.ceil(measure(size)) + 2;
    const leading = size * 0.86;
    canvas.width = width;
    canvas.height = Math.ceil(leading * lines.length + size * 0.2);
    measure(size); // resizing the canvas forgot the font
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    lines.forEach((line, index) => context.fillText(line, align === 'center' ? width / 2 : 1, leading * index + size * 0.8));
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const cells = [];
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 120) cells.push([x, y]);
    }
    return cells;
  };

  // The number of cells grows with the square of the font size, so two corrections are enough.
  let size = 24;
  let cells = draw(size);
  for (let round = 0; round < 3 && cells.length; round++) {
    size *= Math.sqrt((budget * 0.98) / cells.length);
    cells = draw(size);
  }
  while (cells.length > budget && size > 6) cells = draw((size *= 0.98));
  if (cells.length === 0) return { cells, width: 1, height: 1, left: 0, top: 0 };
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return { cells, left, top, width: Math.max(...xs) - left + 1, height: Math.max(...ys) - top + 1 };
}

/** Text as solid letters, one unit wide. Returns its height too, so that it can be fitted to the screen. */
export function letters(count, lines, { layers = 3, align = 'center' } = {}) {
  const { add, finish } = createBuilder(count, 37);
  const { cells, left, top, width, height } = rasterize(lines, Math.floor((count * 0.94) / layers), align);
  const cell = 1 / width;
  const colors = [SHELL, ROSE, MAUVE, SLATE];
  for (const [x, y] of cells) {
    for (let layer = 0; layer < layers; layer++) {
      add(
        [(x - left + 0.5) * cell - 0.5, (height / 2 - (y - top) - 0.5) * cell, -layer * cell * 1.15],
        [cell * 0.9, cell * 0.9, cell * 0.95],
        colors[layer],
        { pulse: layer === 0 ? 0.02 + (x / width) * 0.5 : 0 },
      );
    }
  }
  return { blocks: finish(), height: height * cell };
}

/** A picture as a mosaic, one unit wide and one unit high. Bright parts stand out from the surface. */
export async function mosaic(count, url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const ratio = image.naturalWidth / image.naturalHeight;
  const rows = Math.floor(Math.sqrt((count * 0.97) / ratio));
  const columns = Math.floor(rows * ratio);
  const canvas = document.createElement('canvas');
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, columns, rows);
  const { data } = context.getImageData(0, 0, columns, rows);
  const { add, finish } = createBuilder(count, 41);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const color = [...data.subarray((row * columns + column) * 4, (row * columns + column) * 4 + 3)];
      const light = (color[0] * 0.3 + color[1] * 0.59 + color[2] * 0.11) / 255;
      add([(column + 0.5) / columns - 0.5, 0.5 - (row + 0.5) / rows, light], [1 / columns, 1 / rows, 1 / columns], color);
    }
  }
  return finish();
}

export const ROAD_LENGTH = 78;
export const roadBend = (distance) => Math.sin(distance * 0.13) * 2.4 + Math.sin(distance * 0.057 + 1) * 2.2;

/** A road back through the years, with a skyline on both sides and a sign for every stop. */
export function road(count, signs) {
  const { add, finish, random } = createBuilder(count, 53);
  const full = count > 5000;
  const lanes = full ? 13 : 7;
  const width = 3.6;
  const step = full ? 0.44 : 0.62;
  const tile = width / lanes;

  // Signs first: they must never run out of blocks.
  signs.forEach((sign, index) => {
    const distance = signDistance(index, signs.length);
    const text = letters(full ? 620 : 330, [sign], { layers: 2 }).blocks;
    const size = 4.2;
    for (let block = 0; block < text.length; block += FLOATS_PER_BLOCK) {
      const [x, y, z, , w, h, d, , r, g, b, pulse] = text.subarray(block, block + FLOATS_PER_BLOCK);
      if (w === 0) continue;
      add([roadBend(distance) + x * size, 2.75 + y * size, z * size - distance], [w * size, h * size, d * size], [r * 255, g * 255, b * 255], { pulse });
    }
    for (const side of [-1, 1]) {
      for (let y = 0; y < 7; y++) add([roadBend(distance) + side * 2.35, y * 0.5 - 0.1, -distance - 0.1], [0.14, 0.42, 0.14], MAUVE);
    }
  });

  for (let distance = -4; distance < ROAD_LENGTH + 10; distance += step) {
    const center = roadBend(distance);
    const row = Math.round(distance / step);
    for (let lane = 0; lane < lanes; lane++) {
      const middle = lane === (lanes - 1) / 2;
      const edge = lane === 0 || lane === lanes - 1;
      const dash = middle && row % 6 < 3;
      const x = center + (lane - (lanes - 1) / 2) * tile;
      const color = dash ? SHELL : edge ? ROSE : SLATE;
      add([x, dash ? 0.02 : random() * 0.02, -distance], [tile * 0.92, edge ? 0.16 : 0.07, step * 0.9], color, {
        pulse: dash || edge ? 0.02 + ((distance + 4) * 0.02) % 1 : 0,
      });
    }
  }

  const depth = full ? 1.25 : 1.9;
  for (let distance = 0; distance < ROAD_LENGTH + 12; distance += depth) {
    for (const side of [-1, 1]) {
      for (let column = 0; column < (full ? 7 : 4); column++) {
        const away = 3.4 + column * 1.25 + random() * 0.4;
        const height = 0.15 + random() ** 2.2 * (0.8 + column * 0.62);
        const color = [SLATE, SLATE, MAUVE, NAVY, ROSE][Math.floor(random() * 5)];
        add([roadBend(distance) + side * away, height / 2 - 0.1, -distance], [0.8, height, 0.8], color);
      }
    }
  }
  return finish({ specks: 120, spread: [16, 9, ROAD_LENGTH] });
}

/** How far along the road a sign stands. */
export function signDistance(index, total) {
  return 11 + (index * (ROAD_LENGTH - 16)) / Math.max(1, total);
}

/** A calm sea of blocks. The waves themselves are made while drawing. */
export function sea(count) {
  const { add, finish, random } = createBuilder(count, 61);
  const rows = Math.floor(Math.sqrt(count / 2.1));
  const columns = Math.floor(count / rows);
  const gap = 27 / columns;
  const colors = [ROSE, ROSE, SHELL, MAUVE];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const position = [(column - (columns - 1) / 2) * gap, 0, -row * gap * 1.5];
      add(position, [gap * 0.8, gap * 0.8, gap * 0.8], colors[Math.floor(random() * 4)]);
    }
  }
  return finish();
}
