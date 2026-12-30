import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { fragmentShader, vertexShader } from './hero-shaders.js';

const ROWS = 46;
const ROW_SPACING = 0.29;
const COLUMN_SPACING = 0.21;
const FARTHEST = 3 + ROWS * ROW_SPACING;
const HALF_VIEW = 0.47; // half the view's height at distance 1 (about a 50 degree lens)
const START_ORDER = 0.34; // the right edge is already tidy before any scrolling, like the still image
const AWAKE_MS = 4000; // the dots drift this long after the last scroll or pointer move, then rest
const SLOWDOWN_MS = 900;

/** Asks the browser to build the program. This returns at once; the work happens in the background. */
function buildProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragmentShader],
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
 * Draws the scattered dots in 3D and lets scrolling through the hero put them in order.
 * The page reserves the room for it up front (html.hero-3d, set in index.astro). The still
 * image stays until the scene is ready, and for good if it cannot start.
 */
export function startHero() {
  const root = document.documentElement;
  const hero = document.querySelector('.hero');
  const stage = hero?.querySelector('.hero-stage');
  if (!stage || !root.classList.contains('hero-3d')) return () => {};

  const canvas = document.createElement('canvas');
  canvas.className = 'hero-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) {
    root.classList.remove('hero-3d');
    return () => {};
  }

  // Asking for the result too early would freeze the page until the program is built, so wait for it.
  const program = buildProgram(gl);
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  let stopScene = () => {};
  const startWhenBuilt = () => {
    if (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return;
    gsap.ticker.remove(startWhenBuilt);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) stopScene = runScene({ gl, program, canvas, hero, stage });
    else if (!gl.isContextLost()) console.warn('[hero] The 3D scene could not start; showing the still image.');
  };
  gsap.ticker.add(startWhenBuilt);

  return () => {
    gsap.ticker.remove(startWhenBuilt);
    stopScene();
    root.classList.remove('hero-3d');
  };
}

function runScene({ gl, program, canvas, hero, stage }) {
  stage.prepend(canvas);
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const uniform = (name) => gl.getUniformLocation(program, name);
  const uniforms = {
    order: uniform('uOrder'),
    time: uniform('uTime'),
    pointer: uniform('uPointer'),
  };

  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  let columns = 0;
  let order = START_ORDER;
  let clock = 0;
  let awakeUntil = 0;
  let visible = true;
  let needsDraw = true;

  const wake = () => (awakeUntil = performance.now() + AWAKE_MS);

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio, width < 800 ? 1.5 : 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);

    // Wide enough to reach both edges of the screen at the far end of the floor.
    const lens = [HALF_VIEW * (width / height), HALF_VIEW];
    const floorWidth = FARTHEST * lens[0] * 2.1;
    columns = Math.ceil(floorWidth / COLUMN_SPACING);
    gl.uniform1i(uniform('uColumns'), columns);
    gl.uniform2f(uniform('uGrid'), floorWidth, ROW_SPACING);
    gl.uniform2f(uniform('uLens'), ...lens);
    gl.uniform1f(uniform('uPixels'), canvas.height);

    const frame = canvas.getBoundingClientRect();
    const boxes = [...stage.querySelectorAll('.hero-copy > *')].map((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect();
    });
    const toX = (x) => ((x - frame.left) / width) * 2 - 1;
    const toY = (y) => 1 - ((y - frame.top) / height) * 2;
    gl.uniform4f(
      uniform('uText'),
      toX(Math.min(...boxes.map((box) => box.left))),
      toY(Math.max(...boxes.map((box) => box.bottom))),
      toX(Math.max(...boxes.map((box) => box.right))),
      toY(Math.min(...boxes.map((box) => box.top))),
    );
    needsDraw = true;
  }

  function draw(_time, deltaMs) {
    if (!visible || !columns) return;
    const speed = gsap.utils.clamp(0, 1, (awakeUntil - performance.now()) / SLOWDOWN_MS);
    if (speed === 0 && !needsDraw) return;
    needsDraw = false;
    clock += (Math.min(deltaMs, 50) / 1000) * speed;
    pointer.x += (pointer.targetX - pointer.x) * 0.06;
    pointer.y += (pointer.targetY - pointer.y) * 0.06;
    gl.uniform1f(uniforms.order, order);
    gl.uniform1f(uniforms.time, clock);
    gl.uniform2f(uniforms.pointer, pointer.x, pointer.y);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, columns * ROWS);
  }

  function followPointer(event) {
    if (event.pointerType !== 'mouse') return;
    pointer.targetX = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.targetY = 1 - (event.clientY / window.innerHeight) * 2;
    wake();
  }

  function stop() {
    gsap.ticker.remove(draw);
    sizes.disconnect();
    visibility.disconnect();
    hero.removeEventListener('pointermove', followPointer);
    trigger.kill();
    canvas.remove();
  }

  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
  visibility.observe(canvas);
  hero.addEventListener('pointermove', followPointer);
  // The still image is in the page underneath, so losing the graphics card only loses the motion.
  canvas.addEventListener('webglcontextlost', stop);

  const trigger = ScrollTrigger.create({
    trigger: hero,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: ({ progress }) => {
      order = START_ORDER + (1 - START_ORDER) * progress;
      needsDraw = true;
      wake();
    },
    onRefresh: ({ progress }) => {
      order = START_ORDER + (1 - START_ORDER) * progress;
      needsDraw = true;
    },
  });

  order = START_ORDER + (1 - START_ORDER) * trigger.progress; // the visitor may already have scrolled
  resize();
  wake();
  gsap.ticker.add(draw);
  requestAnimationFrame(() => canvas.classList.add('is-ready'));

  return stop;
}
