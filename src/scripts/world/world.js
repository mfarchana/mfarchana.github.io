import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LENS, clamp, ease, lerp, measureChapters, readChapters } from './chapters.js';
import { blockFragment, blockVertex, shadowFragment, shadowVertex } from './shaders.js';
import { FLOATS_PER_BLOCK, scatter } from './shapes.js';

const WIDE_SCREEN = 1000; // also in global.css
const OPENING_SECONDS = 2.8;
const AWAKE_MS = 20000; // everything keeps moving this long after the last scroll or pointer move, then rests
const SLOWDOWN_MS = 1500;
const SHADOW_SIZE = 1024;
// From best to lightest. A slow graphics card moves down this list by itself.
const QUALITY = [
  { ratio: 2, shadows: true },
  { ratio: 1.5, shadows: true },
  { ratio: 1.25, shadows: false },
  { ratio: 0.8, shadows: false },
];
const TOO_SLOW_MS = 25;

const BACKGROUNDS = { dark: [0x22, 0x22, 0x3b], light: [0xf2, 0xe9, 0xe4] }; // --navy and --shell in global.css

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Asks the browser to build a program. This returns at once; the work happens in the background. */
function buildProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const locations = new Map();
  const at = (name) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
    return locations.get(name);
  };
  return { program, at };
}

/** Column by column, as WebGL wants it: first around the upright axis, then around the sideways one. */
function rotation(yaw, pitch) {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy];
}

/** Parallel light over the part of the scene in front of the camera. */
function lightMatrix() {
  const toLight = [-0.424, 0.707, 0.566];
  const right = [0.8, 0, 0.6]; // sideways as seen from the light
  const up = [
    toLight[1] * right[2] - toLight[2] * right[1],
    toLight[2] * right[0] - toLight[0] * right[2],
    toLight[0] * right[1] - toLight[1] * right[0],
  ];
  const middle = [0, 0, -11];
  const rows = [right.map((part) => part / 12), up.map((part) => part / 12), toLight.map((part) => -part / 22)];
  const matrix = [];
  for (let column = 0; column < 3; column++) matrix.push(rows[0][column], rows[1][column], rows[2][column], 0);
  matrix.push(...rows.map((row) => -row.reduce((sum, part, index) => sum + part * middle[index], 0)), 1);
  return matrix;
}

/**
 * The blocks behind the page: one scene from the first screen to the last, driven by scrolling.
 * index.astro decides up front whether a visitor gets it (html.world) and lays the page out for it.
 * If it cannot start, that class goes and the page falls back to its normal layout.
 */
export function startWorld() {
  const root = document.documentElement;
  if (!root.classList.contains('world')) return () => {};

  const canvas = document.createElement('canvas');
  canvas.className = 'world-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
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
    const blocks = buildProgram(gl, blockVertex, blockFragment);
    const shadows = buildProgram(gl, shadowVertex, shadowFragment);
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    const building = ({ program }) => parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);

    const compact = window.innerWidth < WIDE_SCREEN || (navigator.deviceMemory ?? 8) <= 4;
    const count = compact ? 3600 : 7200;
    const chapters = readChapters(count);
    await document.fonts.load('800 24px "Archivo Variable"').catch(() => {});

    // One shape per frame, so that the page keeps responding.
    const shapes = [];
    for (const chapter of [{ build: () => scatter(count) }, ...chapters]) {
      await nextFrame();
      if (stopped) return;
      shapes.push(await chapter.build({ wide: window.innerWidth >= WIDE_SCREEN }));
    }
    while (building(blocks) || building(shadows)) await nextFrame();
    if (stopped) return;
    for (const { program } of [blocks, shadows]) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'program not linked');
    }
    stopScene = runScene({ gl, canvas, root, blocks, shadows, chapters, shapes, count, compact, stop });
  })().catch((error) => {
    console.warn('[world] The 3D scene could not start; showing the page without it.', error);
    stop();
  });

  return stop;
}

function runScene({ gl, canvas, root, blocks, shadows, chapters, shapes, count, compact, stop }) {
  document.body.prepend(canvas);
  gl.enable(gl.DEPTH_TEST);

  // ---------- blocks: one buffer per shape, one array object per journey between two shapes ----------
  const buffers = shapes.map((shape) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, shape, gl.STATIC_DRAW);
    return buffer;
  });
  const journeys = buffers.slice(1).map((buffer, index) => {
    const journey = gl.createVertexArray();
    gl.bindVertexArray(journey);
    [buffers[index], buffer].forEach((shape, end) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, shape);
      for (let part = 0; part < 3; part++) {
        const location = end * 3 + part;
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 4, gl.FLOAT, false, FLOATS_PER_BLOCK * 4, part * 16);
        gl.vertexAttribDivisor(location, 1);
      }
    });
    return journey;
  });

  // ---------- shadows ----------
  const shadowMap = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowMap);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const shadowFrame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  for (const { program, at } of [blocks, shadows]) {
    gl.useProgram(program);
    gl.uniformMatrix4fv(at('uLight'), false, lightMatrix());
  }

  // ---------- state ----------
  const view = { width: 1, height: 1, aspect: 1, wide: true };
  const tone = { light: 0 };
  const opening = { share: 0 };
  const pointer = { x: 0, y: 0, strength: 0, targetX: 0, targetY: 0, targetStrength: 0 };
  const shock = { x: 0, y: 0, age: 0, strength: 0 };
  const sections = [...document.querySelectorAll('main > [data-tone], .contact[data-tone]')];
  const listeners = new AbortController();
  let sectionTops = [];
  let quality = compact ? 2 : 0;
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
    const ratio = Math.min(window.devicePixelRatio, QUALITY[quality].ratio);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    Object.assign(view, { width, height, aspect: width / height, wide: width >= WIDE_SCREEN });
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

  /** Which two shapes, and how far between them. */
  function findMoment(scroll) {
    if (opening.share < 1 && scroll < chapters[0].end * 0.5) {
      return { journey: 0, from: chapters[0], to: chapters[0], mix: opening.share, opening: true };
    }
    const next = chapters.findIndex((chapter) => chapter.start > scroll);
    const current = next === -1 ? chapters.length - 1 : Math.max(0, next - 1);
    if (current === chapters.length - 1) return { journey: current, from: chapters[current - 1], to: chapters[current], mix: 1 };
    const [from, to] = [chapters[current], chapters[current + 1]];
    return { journey: current + 1, from, to, mix: clamp((scroll - from.end) / (to.start - from.end)) };
  }

  const poseAt = (chapter, scroll) =>
    chapter.pose({
      share: clamp((scroll - chapter.start) / (chapter.end - chapter.start)),
      since: clamp(scroll - chapter.start, 0, Infinity),
      left: clamp(chapter.end - scroll, 0, Infinity),
      scroll,
      view,
    });

  function setShape(at, name, pose) {
    const lively = 1 - pose.plain;
    const turn = rotation(pose.yaw + pointer.x * 0.1 * lively, pose.pitch - pointer.y * 0.06 * lively);
    let origin = [pose.x, pose.y, pose.z];
    if (pose.eye) {
      // The camera stands inside this shape, so the shape moves the other way.
      origin = [0, 1, 2].map((row) => -(turn[row] * pose.eye[0] + turn[row + 3] * pose.eye[1] + turn[row + 6] * pose.eye[2]));
    }
    gl.uniform3f(at(`${name}.origin`), ...origin);
    gl.uniformMatrix3fv(at(`${name}.turn`), false, turn);
    gl.uniform3f(at(`${name}.stretch`), ...pose.stretch);
    gl.uniform3f(at(`${name}.size`), ...(Array.isArray(pose.size) ? pose.size : [pose.size, pose.size, pose.size]));
    gl.uniform1f(at(`${name}.wave`), pose.wave);
  }

  function drawPass({ program, at }, moment, from, to) {
    gl.useProgram(program);
    setShape(at, 'uA', from);
    setShape(at, 'uB', to);
    gl.uniform1f(at('uMix'), moment.mix);
    gl.uniform1f(at('uFlight'), moment.opening ? 1.2 : 2.6);
    gl.uniform1f(at('uTime'), clock);
    gl.uniform2f(at('uLens'), LENS * view.aspect, LENS);
    gl.uniform1f(at('uShift'), lerp(from.shift, to.shift, ease(moment.mix)));
    gl.uniform3f(at('uPointer'), pointer.x, pointer.y, pointer.strength);
    gl.uniform4f(at('uShock'), shock.x, shock.y, shock.age, shock.strength);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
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
    pointer.x += (pointer.targetX - pointer.x) * follow;
    pointer.y += (pointer.targetY - pointer.y) * follow;
    pointer.strength += (pointer.targetStrength - pointer.strength) * follow * 0.6;
    if (shock.strength > 0) {
      shock.age += seconds;
      shock.strength = clamp(1 - shock.age / 1.6);
      needsDraw = true;
    }

    const moment = findMoment(scroll);
    const to = poseAt(moment.to, scroll);
    const from = moment.opening ? { ...to, x: 0, y: 0, z: 0, yaw: 0.5, pitch: 0, stretch: [1, 1, 1] } : poseAt(moment.from, scroll);
    for (const chapter of chapters) {
      if (!chapter.image) continue;
      const pose = chapter === moment.from && moment.mix < 0.01 ? from : chapter === moment.to && moment.mix > 0.99 ? to : null;
      const opacity = (pose?.reveal ?? 0).toFixed(3);
      if (chapter.opacity !== opacity) chapter.image.style.opacity = chapter.opacity = opacity;
    }

    gl.bindVertexArray(journeys[moment.journey]);
    const withShadows = QUALITY[quality].shadows;
    if (withShadows) {
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      drawPass(shadows, moment, from, to);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const background = BACKGROUNDS.dark.map((part, index) => lerp(part, BACKGROUNDS.light[index], tone.light) / 255);
    gl.clearColor(...background, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const { at } = blocks;
    const share = ease(moment.mix);
    gl.useProgram(blocks.program);
    gl.uniform3f(at('uBackground'), ...background);
    gl.uniform1f(at('uShadows'), withShadows ? 0.8 : 0);
    gl.uniform1f(at('uPlain'), lerp(from.plain, to.plain, share));
    gl.uniform1f(at('uFog'), lerp(from.fog, to.fog, share));
    gl.uniform1f(at('uStrength'), lerp(from.strength, to.strength, share));
    gl.uniform1f(at('uAmbient'), lerp(0.8, 1.7, tone.light));
    drawPass(blocks, moment, from, to);

    // Step down when the last frames took too long; a tab coming back from the background does not count.
    if (deltaMs < 400 && ++slowFrames > 0) slowTotal += deltaMs;
    if (slowFrames >= 45) {
      const average = slowTotal / slowFrames;
      if (average > TOO_SLOW_MS && quality < QUALITY.length - 1) {
        quality++;
        resize();
      }
      slowTotal = 0;
      slowFrames = average > TOO_SLOW_MS ? -10 : 0;
    }
  }

  function movePointer(event) {
    pointer.targetX = (event.clientX / view.width) * 2 - 1;
    pointer.targetY = 1 - (event.clientY / view.height) * 2;
    if (event.pointerType === 'mouse') pointer.targetStrength = 1;
    if (!paused) wake();
  }

  function sendWave(event) {
    if (paused) return;
    Object.assign(shock, { x: (event.clientX / view.width) * 2 - 1, y: 1 - (event.clientY / view.height) * 2, age: 0, strength: 1 });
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
  addEventListener('pointerdown', sendWave, options);
  document.documentElement.addEventListener('pointerleave', () => (pointer.targetStrength = 0), options);
  canvas.addEventListener('webglcontextlost', stop, options);
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  ScrollTrigger.addEventListener('refresh', measure);

  root.classList.add('world-ready');
  measure();
  setTone(window.scrollY);
  wake();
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
