import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { measureChapters, readChapters } from './chapters.js';
import { FLOATS_PER_SLAT, slatFragment, slatVertex } from './shaders.js';
import { LENS, clamp, createSlat, ease, lerp } from './slats.js';

const WIDE_SCREEN = 1000; // also in global.css
const OPENING_SECONDS = 2.4;
const AWAKE_MS = 20000; // everything keeps moving this long after the last scroll or pointer move, then rests
const SLOWDOWN_MS = 1500;
const QUEUE = 0.5; // how long the last slat waits for the first one between two arrangements
const RATIOS = [2, 1.5, 1]; // sharpness; a slow graphics card moves down this list by itself
const TOO_SLOW_MS = 25;

const BACKGROUNDS = { dark: [0x22, 0x22, 0x3b], light: [0xf2, 0xe9, 0xe4] }; // --navy and --shell in global.css

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Asks the browser to build the program. This returns at once; the work happens in the background. */
function buildProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, slatVertex],
    [gl.FRAGMENT_SHADER, slatFragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

/**
 * The slats behind the page: one scene from the first screen to the last, driven by scrolling.
 * index.astro decides up front whether a visitor gets it (html.world) and lays the page out for it.
 * If it cannot start, that class goes and the page falls back to its normal layout.
 */
export function startWorld() {
  const root = document.documentElement;
  if (!root.classList.contains('world')) return () => {};

  const canvas = document.createElement('canvas');
  canvas.className = 'world-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  let stopped = false;
  let stopScene = () => {};

  const stop = () => {
    if (stopped) return;
    stopped = true;
    stopScene();
    canvas.remove();
    root.classList.remove('world', 'world-ready');
    delete root.dataset.tone;
    ScrollTrigger.refresh();
  };
  if (!gl) {
    stop();
    return () => {};
  }

  (async () => {
    const program = buildProgram(gl);
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    await document.fonts.ready;
    while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await nextFrame();
    if (stopped) return;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'program not linked');
    stopScene = runScene({ gl, canvas, root, program, stop });
  })().catch((error) => {
    console.warn('[world] The 3D scene could not start; showing the page without it.', error);
    stop();
  });

  return stop;
}

function runScene({ gl, canvas, root, program, stop }) {
  document.body.prepend(canvas);
  const count = window.innerWidth < WIDE_SCREEN ? 150 : 210;
  const chapters = readChapters(count);
  const at = (name) => gl.getUniformLocation(program, name);
  const [uLens, uBackground] = [at('uLens'), at('uBackground')];

  // ---------- one buffer, written anew for every frame ----------
  const data = new Float32Array(count * FLOATS_PER_SLAT);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (let location = 0; location < FLOATS_PER_SLAT / 4; location++) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 4, gl.FLOAT, false, FLOATS_PER_SLAT * 4, location * 16);
    gl.vertexAttribDivisor(location, 1);
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);

  /** The blinds show the picture that is on the page. Until it has loaded they stay plain. */
  async function loadPicture(chapter) {
    chapter.image.loading = 'eager';
    await chapter.image.decode();
    const bitmap = await createImageBitmap(chapter.image);
    if (listeners.signal.aborted) return;
    chapter.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, chapter.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bitmap.close();
    chapter.hasPhoto = true;
    needsDraw = true;
  }

  // ---------- state ----------
  const view = { width: 1, height: 1, wide: true };
  const tone = { light: 0 };
  const opening = { share: 0 };
  const pointer = { x: 0, y: 0, strength: 0, targetX: 0, targetY: 0, targetStrength: 0 };
  const shock = { x: 0, y: 0, age: 0, strength: 0 };
  const [slatA, slatB] = [createSlat(), createSlat()];
  const mirrored = new Int8Array(count * 2).fill(1); // which way round a slat travels, so that it never tumbles
  const sections = [...document.querySelectorAll('main > [data-tone], .contact[data-tone]')];
  const listeners = new AbortController();
  let sectionTops = [];
  let quality = 0;
  let clock = 0;
  let awakeUntil = 0;
  let needsDraw = true;
  let paused = false;
  let lastScroll = -1;
  let slowTotal = 0;
  let slowFrames = -20; // the first frames are always slow

  const wake = () => (awakeUntil = performance.now() + AWAKE_MS);

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio, RATIOS[quality]);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    Object.assign(view, { width, height, wide: width >= WIDE_SCREEN });
    needsDraw = true;
  }

  function measure() {
    resize();
    measureChapters(chapters, view);
    sectionTops = sections.map((section) => section.getBoundingClientRect().top + window.scrollY);
    lastScroll = -1;
    needsDraw = true;
  }

  /** The whole page changes between dark and light together, when a new section reaches the middle. */
  function setTone(scroll) {
    const index = sectionTops.findLastIndex((top) => top <= scroll + view.height * 0.55);
    const next = sections[Math.max(0, index)].dataset.tone;
    if (root.dataset.tone === next) return;
    const first = !root.dataset.tone;
    root.dataset.tone = next;
    gsap.to(tone, { light: next === 'light' ? 1 : 0, duration: first ? 0 : 0.7, ease: 'none', onUpdate: () => (needsDraw = true) });
  }

  /** Which two arrangements, and how far between them. */
  function findMoment(scroll) {
    const next = chapters.findIndex((chapter) => chapter.start > scroll);
    const current = next === -1 ? chapters.length - 1 : Math.max(0, next - 1);
    if (current === chapters.length - 1) return { from: chapters[current - 1], to: chapters[current], mix: 1 };
    const [from, to] = [chapters[current], chapters[current + 1]];
    return { from, to, mix: clamp((scroll - from.end) / (to.start - from.end)) };
  }

  const arrange = (chapter, scroll) =>
    chapter.arrange({
      chapter,
      share: clamp((scroll - chapter.start) / (chapter.end - chapter.start)),
      since: clamp(scroll - chapter.start, 0, Infinity),
      left: clamp(chapter.end - scroll, 0, Infinity),
      scroll,
      view,
      time: clock,
      opened: opening.share,
    });

  /** The way from one direction to another. Slats look the same from both ends, so the shorter way is taken. */
  function turnBetween(from, to, share, slot) {
    if (share === 0 || share === 1) mirrored[slot] = dot(from, to) < 0 ? -1 : 1;
    const sign = mirrored[slot];
    // A picture must not end up mirrored, so there the other end gives way.
    const [keepA, keepB] = slatB.photo && !slatA.photo ? [sign, 1] : [1, sign];
    return [0, 1, 2].map((axis) => lerp(from[axis] * keepA, to[axis] * keepB, share));
  }

  const normalize = (vector) => {
    const size = Math.hypot(...vector) || 1;
    return vector.map((part) => part / size);
  };

  /** The pointer lifts the slats around it, and a click or tap sends a ripple through them. */
  function disturb(center) {
    const distance = Math.max(-center[2], 0.1);
    const aspect = view.width / view.height;
    const [x, y] = [center[0] / (LENS * distance), center[1] / (LENS * distance)]; // heights from the middle
    let lift = 0;
    if (pointer.strength > 0.01) {
      const [dx, dy] = [x - pointer.x * aspect, y - pointer.y];
      lift = Math.exp(-(dx * dx + dy * dy) * 9) * pointer.strength * 0.05;
    }
    if (shock.strength > 0) {
      const [dx, dy] = [x - shock.x * aspect, y - shock.y];
      const front = (Math.hypot(dx, dy) - shock.age * 1.7) * 4;
      lift += Math.exp(-front * front) * shock.strength * 0.09;
    }
    if (lift > 0.0005) for (let axis = 0; axis < 3; axis++) center[axis] *= 1 - lift; // straight towards the reader
    return lift;
  }

  function writeSlats({ from, to, mix }, scroll) {
    const placeA = mix < 1 ? arrange(from, scroll) : null;
    const placeB = mix > 0 ? arrange(to, scroll) : null;
    const fade = !view.wide && (from.besideText || to.besideText) ? 0.9 : 0;
    for (let index = 0; index < count; index++) {
      slatA.photo = slatB.photo = 0;
      placeA?.(index, slatA);
      placeB?.(index, slatB);
      let slat = placeA ? slatA : slatB;
      if (placeA && placeB) {
        // The slats leave one after the other, in the order in which they lie next to each other.
        const share = ease(mix * (1 + QUEUE) - (index / count) * QUEUE);
        const along = normalize(turnBetween(slatA.along, slatB.along, share, index * 2));
        const facing = turnBetween(slatA.normal, slatB.normal, share, index * 2 + 1);
        const off = dot(facing, along);
        slat = {
          center: slatA.center.map((part, axis) => lerp(part, slatB.center[axis], share)),
          along,
          normal: normalize(facing.map((part, axis) => part - along[axis] * off)),
          length: lerp(slatA.length, slatB.length, share),
          width: lerp(slatA.width, slatB.width, share),
          thickness: lerp(slatA.thickness, slatB.thickness, share),
          color: slatA.color.map((part, channel) => lerp(part, slatB.color[channel], share)),
          strength: lerp(slatA.strength, slatB.strength, share) * (1 - fade * Math.sqrt(Math.sin(share * Math.PI))),
          photo: lerp(slatA.photo, slatB.photo, share),
          strip: slatB.photo ? slatB.strip : slatA.strip,
        };
      }
      const lift = disturb(slat.center);
      data.set(
        [
          ...slat.center, slat.length,
          ...slat.along, slat.width,
          ...slat.normal, slat.thickness,
          ...slat.color, slat.strength,
          ...slat.strip, slat.photo, 1 + lift * 3,
        ],
        index * FLOATS_PER_SLAT,
      ); // prettier-ignore
    }
  }

  function draw(_time, deltaMs) {
    const now = performance.now();
    const scroll = window.scrollY;
    if (scroll !== lastScroll) {
      setTone(scroll);
      wake();
      lastScroll = scroll;
      needsDraw = true;
    }
    const speed = paused ? 0 : clamp((awakeUntil - now) / SLOWDOWN_MS);
    if (speed === 0 && !needsDraw) {
      slowFrames = Math.min(slowFrames, 0);
      return;
    }
    needsDraw = false;
    const seconds = Math.min(deltaMs, 50) / 1000;
    clock += seconds * speed;
    const follow = 1 - Math.exp(-seconds * 7);
    for (const [part, target] of [['x', 'targetX'], ['y', 'targetY'], ['strength', 'targetStrength']]) {
      pointer[part] += (pointer[target] - pointer[part]) * follow;
    }
    if (shock.strength > 0) {
      shock.age += seconds;
      shock.strength = clamp(1 - shock.age / 1.6);
      needsDraw = true;
    }

    const moment = findMoment(scroll);
    writeSlats(moment, scroll);
    for (const chapter of chapters) {
      if (!chapter.image) continue;
      const settled = (chapter === moment.from && moment.mix === 0) || (chapter === moment.to && moment.mix === 1);
      const opacity = (settled ? chapter.reveal : 0).toFixed(3);
      if (chapter.opacity !== opacity) chapter.image.style.opacity = chapter.opacity = opacity;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    const background = BACKGROUNDS.dark.map((part, index) => lerp(part, BACKGROUNDS.light[index], tone.light) / 255);
    gl.clearColor(...background, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(uBackground, ...background);
    gl.uniform2f(uLens, (LENS * view.width) / view.height, LENS);
    gl.bindTexture(gl.TEXTURE_2D, (moment.mix > 0 && moment.to.texture) || moment.from.texture || null);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);

    // Step down when the last frames took too long; a tab coming back from the background does not count.
    if (deltaMs < 400 && ++slowFrames > 0) slowTotal += deltaMs;
    if (slowFrames >= 45) {
      const average = slowTotal / slowFrames;
      if (average > TOO_SLOW_MS && quality < RATIOS.length - 1) {
        quality++;
        resize();
      }
      slowTotal = 0;
      slowFrames = average > TOO_SLOW_MS ? -10 : 0;
    }
  }

  const onScreen = (event) => [(event.clientX / view.width) * 2 - 1, 1 - (event.clientY / view.height) * 2];

  function movePointer(event) {
    if (event.pointerType !== 'mouse') return;
    [pointer.targetX, pointer.targetY] = onScreen(event);
    pointer.targetStrength = 1;
    if (!paused) wake();
  }

  function sendRipple(event) {
    if (paused) return;
    const [x, y] = onScreen(event);
    Object.assign(shock, { x, y, age: 0, strength: 1 });
    wake();
  }

  // Motion that starts by itself needs an off switch.
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.className = 'pause';
  pause.setAttribute('aria-label', 'Pause background motion');
  pause.setAttribute('aria-pressed', 'false');
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-pressed', String(paused));
    if (paused) shock.strength = 0;
    else wake();
  });
  document.querySelector('.site-name')?.after(pause);

  const options = { signal: listeners.signal, passive: true };
  addEventListener('pointermove', movePointer, options);
  addEventListener('click', sendRipple, options);
  document.documentElement.addEventListener('pointerleave', () => (pointer.targetStrength = 0), options);
  canvas.addEventListener('webglcontextlost', stop, options);
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  ScrollTrigger.addEventListener('refresh', measure);

  root.classList.add('world-ready');
  measure();
  setTone(window.scrollY);
  wake();
  for (const chapter of chapters) if (chapter.image) loadPicture(chapter).catch(() => {});
  const openingTween = gsap.to(opening, { share: 1, duration: OPENING_SECONDS, ease: 'power2.inOut', onUpdate: () => (needsDraw = true) });
  gsap.ticker.add(draw);
  draw(0, 0);
  requestAnimationFrame(() => canvas.classList.add('is-ready'));

  return () => {
    openingTween.kill();
    gsap.killTweensOf(tone);
    gsap.ticker.remove(draw);
    listeners.abort();
    sizes.disconnect();
    ScrollTrigger.removeEventListener('refresh', measure);
    pause.remove();
    for (const { image } of chapters) image?.style.removeProperty('opacity');
  };
}
