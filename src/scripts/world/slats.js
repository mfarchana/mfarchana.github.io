// The one motif of the page: a set of thin slats that keep rearranging themselves. An arrangement is
// a function (index, slat) that fills in where one slat is. The camera sits at 0, 0, 0 and looks along -z.

export const LENS = 0.42; // half the view's height at distance 1 (about a 46 degree lens)
export const FLAT = 10; // distance of everything that is lined up with the page
const TAU = Math.PI * 2;

// The palette, as in global.css.
const hex = (value) => [value >> 16, (value >> 8) & 255, value & 255].map((part) => part / 255);
const SLATE = hex(0x4a4e69);
const MAUVE = hex(0x9a8c98);
const ROSE = hex(0xc9ada7);
const SHELL = hex(0xf2e9e4);

export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const lerp = (from, to, share) => from + (to - from) * share;
export const ease = (value) => {
  const share = clamp(value);
  return share * share * (3 - 2 * share);
};
const mixColors = (from, to, share) => from.map((part, index) => lerp(part, to[index], share));

export const createSlat = () => ({
  center: [0, 0, 0],
  along: [1, 0, 0], // direction of the long side
  normal: [0, 0, 1], // direction the flat side faces
  length: 0,
  width: 0,
  thickness: 0,
  color: SHELL,
  strength: 1, // 0 = invisible
  photo: 0, // 1 = shows its strip of the picture
  strip: [0, 0], // which strip: top and bottom, 0..1
});

/** Pixels on the page to places in the scene, for things that have to line up with the page. */
function pageGrid({ width, height }) {
  const unit = (2 * LENS * FLAT) / height;
  return { unit, x: (pixels) => (pixels - width / 2) * unit, y: (pixels) => (height / 2 - pixels) * unit };
}

/**
 * A twisted ribbon closed into a ring, or a straight row of slats while curl is near 0.
 * x, y and diameter are pixels on the page.
 */
const RADIUS = 2.7;
const RING_SLAT = 1.15;
export function ring(count, view, { x, y, diameter, yaw = 0, pitch = 0, curl = 1, twist = 1.5, turned = 0 }) {
  const reach = RADIUS + RING_SLAT / 2;
  const distance = (reach * view.height) / (LENS * diameter);
  const unit = (2 * LENS * distance) / view.height;
  const middle = [(x - view.width / 2) * unit, (view.height / 2 - y) * unit, -distance];
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  const turn = ([a, b, c]) => {
    const [side, depth] = [a * cy + c * sy, c * cy - a * sy];
    return [side, b * cp - depth * sp, b * sp + depth * cp];
  };
  const width = ((TAU * RADIUS) / count) * 0.5;
  return (index, slat) => {
    const share = index / count;
    const angle = (share - 0.5) * TAU;
    const bend = angle * curl;
    const lean = angle * twist + turned;
    const [cb, sb, cl, sl] = [Math.cos(bend), Math.sin(bend), Math.cos(lean), Math.sin(lean)];
    const radius = RADIUS / curl;
    const place = turn([cb * radius - radius + RADIUS, sb * radius, 0]);
    slat.center = place.map((part, axis) => part + middle[axis]);
    slat.along = turn([cb * cl, sb * cl, -sl]);
    slat.normal = turn([cb * sl, sb * sl, cl]);
    slat.length = RING_SLAT;
    slat.width = width;
    slat.thickness = 0.04;
    slat.color = mixColors(SHELL, ROSE, 0.5 - 0.5 * Math.cos(share * TAU));
    slat.strength = lerp(0.5, 1, clamp(place[2] / (2 * RADIUS) + 0.5));
  };
}

/** Upright lines side by side across the whole screen; a slow swell runs through their length. */
export function swell(count, view, { y, height, time, light = 1 }) {
  const page = pageGrid(view);
  const gap = Math.max(view.width / count, 9);
  return (index, slat) => {
    const offset = (index - (count - 1) / 2) * gap;
    const across = offset / view.width;
    const wave = 0.5 + 0.5 * Math.sin(across * 13 - time * 0.9) * Math.sin(across * 5 + time * 0.35);
    const size = (0.1 + 0.9 * wave * wave) * height;
    slat.center = [page.x(view.width / 2 + offset), page.y(y), -FLAT];
    slat.along = [0, 1, 0];
    slat.normal = [0, 0, 1];
    slat.length = size * page.unit;
    slat.width = 1.6 * page.unit;
    slat.thickness = 0.01;
    slat.color = mixColors(SLATE, SHELL, 0.15 + 0.85 * wave);
    slat.strength = light;
  };
}

/** A dial around a number. Its lines light up one by one as "filled" goes from 0 to 1. */
export function dial(count, view, { x, y, radius, filled, time }) {
  const page = pageGrid(view);
  const sweep = TAU * 0.8;
  const position = filled * count;
  return (index, slat) => {
    const angle = Math.PI / 2 + sweep / 2 - (index / (count - 1)) * sweep;
    const lit = ease((position - index) / 8 + 0.5);
    const front = Math.exp(-(((position - index) / 7) ** 2)) * (filled < 1 ? 1 : 0);
    const size = radius * (0.1 + 0.05 * lit + 0.1 * front + 0.012 * Math.sin(index * 0.35 - time));
    const middle = radius + size / 2;
    slat.center = [page.x(x + Math.cos(angle) * middle), page.y(y - Math.sin(angle) * middle), -FLAT];
    slat.along = [Math.cos(angle), Math.sin(angle), 0];
    slat.normal = [0, 0, 1];
    slat.length = size * page.unit;
    slat.width = 1.6 * page.unit;
    slat.thickness = 0.01;
    slat.color = mixColors(SLATE, mixColors(SHELL, ROSE, index / count), lit);
    slat.strength = 1;
  };
}

/** Window blinds over a picture. "open" 0 = closed: the blades lie flat and show the picture. */
const PER_BLADE = 5;
export function blinds(count, view, { box, open, hasPhoto }) {
  const page = pageGrid(view);
  const blades = Math.floor(count / PER_BLADE);
  const height = box.height / blades;
  const strip = 1 / (blades * PER_BLADE);
  const yaw = open * -0.4;
  return (index, slat) => {
    const line = Math.min(index, blades * PER_BLADE - 1);
    const blade = Math.floor(line / PER_BLADE);
    const offset = ((line % PER_BLADE) - (PER_BLADE - 1) / 2) * (height / PER_BLADE) * page.unit;
    // The blades close one after the other, from top to bottom.
    const tilt = ease(open * 1.6 - (1 - blade / blades) * 0.6) * 1.35;
    const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
    slat.center = [
      page.x(box.left + box.width / 2) + st * offset * Math.sin(yaw),
      page.y(box.top + (blade + 0.5) * height) + ct * offset,
      -FLAT + st * offset * Math.cos(yaw),
    ];
    slat.along = [Math.cos(yaw), 0, -Math.sin(yaw)];
    slat.normal = [Math.sin(yaw) * ct, -st, Math.cos(yaw) * ct];
    slat.length = box.width * page.unit;
    slat.width = (height / PER_BLADE) * page.unit * 1.04;
    slat.thickness = 0.002;
    slat.color = mixColors(MAUVE, ROSE, blade / blades);
    slat.strength = 1;
    slat.photo = hasPhoto ? 1 : 0;
    slat.strip = [line * strip, (line + 1) * strip];
  };
}

/** A path of sleepers into the distance. "walked" moves along it; shift moves it sideways on screen. */
const STEP = 0.3;
const pathBend = (at) => 1.5 * Math.sin(at * 0.085) + 0.6 * Math.sin(at * 0.19 + 1);
export function path(count, view, { walked, shift }) {
  const length = count * STEP;
  const here = pathBend(walked + 3);
  const slope = (pathBend(walked + 4) - pathBend(walked + 2)) / 2;
  return (index, slat) => {
    // A slat that has gone past comes back at the far end, where it is still too faint to see.
    const behind = (index * STEP - walked) % length;
    const distance = (behind < 0 ? behind + length : behind) + 0.6;
    const at = walked + distance;
    const lean = (pathBend(at + 0.5) - pathBend(at - 0.5)) * 0.9;
    const side = pathBend(at) - here - slope * (distance - 3);
    const rise = 0.35 * Math.sin(at * 0.12) * clamp((distance - 4) / 12);
    slat.center = [side + shift * LENS * (view.width / view.height) * distance, -1.5 + rise, -distance];
    slat.along = [Math.cos(lean), Math.sin(lean * 0.6), Math.sin(lean)];
    slat.normal = [0, 1, 0];
    slat.length = 2.1;
    slat.width = 0.05;
    slat.thickness = 0.02;
    slat.color = mixColors(SHELL, ROSE, clamp(distance / 24));
    slat.strength = clamp((distance - 1.6) / 2) * clamp(1 - (distance - 6) / 34) ** 1.6;
  };
}

/** Fine marks along the right edge of the screen, like a ruler; they stretch out at "progress". */
export function ruler(count, view, { progress, reach, dark = false }) {
  const page = pageGrid(view);
  const gap = Math.max(view.height / count, 9);
  const top = view.height * lerp(0.12, 0.9, progress);
  return (index, slat) => {
    const y = view.height / 2 + (index - (count - 1) / 2) * gap;
    const near = Math.exp(-(((y - top) / (view.height * 0.085)) ** 2));
    const size = reach * lerp(index % 10 === 0 ? 0.42 : 0.24, 1, near);
    slat.center = [page.x(view.width - size / 2), page.y(y), -FLAT];
    slat.along = [1, 0, 0];
    slat.normal = [0, 0, 1];
    slat.length = size * page.unit;
    slat.width = 1.5 * page.unit;
    slat.thickness = 0.01;
    slat.color = dark ? mixColors(SLATE, SHELL, near) : mixColors(ROSE, SLATE, near);
    slat.strength = 1;
  };
}
