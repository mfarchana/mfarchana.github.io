// Every shape is a list of blocks. The same blocks are used by all of them, so block 12 of the
// engine becomes block 12 of the next shape. Per block: x y z angle, width height depth spin, r g b pulse.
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

/** Collects blocks up to a limit; whatever is left over becomes fine dust around the shape. */
function createBuilder(count, seed) {
  const random = createRandom(seed);
  const blocks = [];
  const add = (position, size, color, { angle = 0, spin = 0, pulse = 0 } = {}) => {
    if (blocks.length < count) blocks.push([...position, angle, ...size, spin, ...color.map((part) => part / 255), pulse]);
  };

  /** "spread" is the half size of the box the dust floats in. */
  function finish({ dust = 0.03, spread = [9, 5, 6], colors = [MAUVE, ROSE] } = {}) {
    while (blocks.length < count) {
      const size = dust * (0.4 + random());
      const position = spread.map((half) => (random() * 2 - 1) * half);
      add(position, [size, size, size], colors[Math.floor(random() * colors.length)], { angle: random() * TAU });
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

/** Where the blocks come from: loose, all around the visitor. */
export function scatter(count) {
  const { add, finish, random } = createBuilder(count, 11);
  const colors = [SLATE, MAUVE, ROSE, SHELL];
  for (let index = 0; index < count; index++) {
    const size = 0.05 + random() ** 3 * 0.3;
    const position = [(random() * 2 - 1) * 13, (random() * 2 - 1) * 8, random() * -18 + 3];
    add(position, [size, size, size], colors[Math.floor(random() * 4)], { angle: random() * TAU });
  }
  return finish();
}

/** A machine of rings turning inside each other. Pulled apart along its axis it becomes a tunnel. */
export function engine(count) {
  const { add, finish } = createBuilder(count, 23);
  const scale = Math.sqrt(count / 7200);
  const ring = ({ radius, around, rows, z, height, row = 0.15, color, spin, fill = 0.84, every = 1, on = 1, pulse = 0 }) => {
    const amount = Math.round((around * scale) / every) * every;
    const layers = Math.max(1, Math.round(rows * scale));
    const depth = (rows * row) / layers;
    for (let layer = 0; layer < layers; layer++) {
      for (let index = 0; index < amount; index++) {
        if (index % every >= on) continue;
        const angle = (index / amount) * TAU;
        add(
          [Math.cos(angle) * radius, Math.sin(angle) * radius, z - layer * depth],
          [height, ((TAU * radius) / amount) * fill, depth * 0.86],
          color,
          { angle, spin, pulse: pulse && 0.02 + (index / amount) * pulse },
        );
      }
    }
  };

  // Front to back: rim, teeth, counter-turning rings, fins, core.
  ring({ radius: 3.2, around: 112, rows: 4, z: 0.3, height: 0.26, color: ROSE, spin: 0.1 });
  ring({ radius: 3.5, around: 112, rows: 4, z: 0.3, height: 0.36, color: ROSE, spin: 0.1, every: 4, on: 2 });
  ring({ radius: 2.86, around: 96, rows: 2, z: 0.42, height: 0.12, color: SHELL, spin: -0.16, pulse: 1 });
  ring({ radius: 2.5, around: 72, rows: 3, z: 0.15, height: 0.4, color: SLATE, spin: -0.16, fill: 0.55 });
  ring({ radius: 2.08, around: 72, rows: 5, z: 0.5, height: 0.2, color: MAUVE, spin: 0.24 });
  ring({ radius: 2.3, around: 72, rows: 3, z: 0.4, height: 0.24, color: MAUVE, spin: 0.24, every: 6, on: 3 });
  ring({ radius: 1.7, around: 60, rows: 2, z: 0.62, height: 0.1, color: SHELL, spin: -0.4, pulse: 2 });
  ring({ radius: 1.38, around: 36, rows: 4, z: 0.35, height: 0.42, color: SLATE, spin: -0.4, fill: 0.5 });
  ring({ radius: 0.98, around: 36, rows: 6, z: 0.65, height: 0.18, color: ROSE, spin: 0.55 });
  const core = Math.round(360 * scale * scale);
  for (let index = 0; index < core; index++) {
    const y = 1 - ((index + 0.5) / core) * 2;
    const turn = index * 2.39996;
    const flat = Math.sqrt(1 - y * y);
    const size = 0.085 / scale;
    add([Math.cos(turn) * flat * 0.62, Math.sin(turn) * flat * 0.62, 0.3 + y * 0.62], [size, size, size], SHELL, {
      angle: turn,
      spin: 0.7,
      pulse: 0.5 + y * 0.4,
    });
  }
  // The long housing behind the front rings.
  for (let part = 0; part < 9; part++) {
    ring({
      radius: 2.95 + (part % 2) * 0.22,
      around: 56,
      rows: 5,
      z: -0.45 - part * 0.86,
      height: 0.2,
      color: [SLATE, MAUVE, SLATE][part % 3],
      spin: part % 2 ? 0.08 : -0.08,
      every: 8,
      on: part % 2 ? 5 : 8,
    });
    ring({ radius: 2.6, around: 64, rows: 1, z: -0.3 - part * 0.86, height: 0.07, color: SHELL, spin: 0.3, pulse: 1 });
  }
  return finish({ spread: [6, 5, 7] });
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
  return { blocks: finish({ dust: cell * 0.5, spread: [0.9, 0.6, 0.6] }), height: height * cell };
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
  return finish({ dust: 0.006, spread: [1.4, 1, 1] });
}

export const ROAD_LENGTH = 64;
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
      if (w < 0.012) continue; // the dust around the letters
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
  return finish({ dust: 0.05, spread: [16, 9, ROAD_LENGTH], colors: [SHELL, ROSE] });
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
