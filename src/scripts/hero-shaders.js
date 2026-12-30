// Each dot works out both of its positions from its own number, so no geometry is uploaded:
// a random spot in front of the camera (manual work) and a place on a floor grid (automated work).
export const vertexShader = /* glsl */ `#version 300 es
precision highp float;

uniform int uColumns;
uniform vec2 uGrid;      // floor width, spacing between rows
uniform vec2 uLens;      // half the view's width and height at distance 1
uniform float uOrder;    // 0 = scattered, 1 = every dot in its place
uniform float uTime;
uniform float uPixels;   // canvas height in pixels
uniform vec2 uPointer;   // -1..1, eased
uniform vec4 uText;      // area behind the text: left, bottom, right, top (-1..1)

out vec4 vColor;

const float NEAR = 3.0;
const float FLOOR = -1.3;
const float HORIZON = -0.12; // moves the floor down, clear of the text
const float SPREAD = 0.45;   // how gradually order sweeps across the screen
const vec3 TERRACOTTA = vec3(0.796, 0.600, 0.494); // --terracotta and --cream in global.css
const vec3 CREAM = vec3(1.000, 0.910, 0.839);

// PCG hash: neighbouring numbers give unrelated results, so the scattered dots show no pattern.
float random(uint seed) {
  uint state = seed * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return float(((word >> 22u) ^ word) >> 8u) / 16777215.0;
}

void main() {
  int column = gl_VertexID % uColumns;
  int row = gl_VertexID / uColumns;
  uint seed = uint(gl_VertexID) * 4u;
  vec4 chance = vec4(random(seed), random(seed + 1u), random(seed + 2u), random(seed + 3u));

  float across = float(column) / float(uColumns - 1);
  vec3 ordered = vec3((across - 0.5) * uGrid.x, FLOOR, -(NEAR + float(row) * uGrid.y));
  ordered.y += 0.05 * sin(ordered.x * 0.9 + uTime * 0.8) * sin(ordered.z * 0.6 + uTime * 0.5);

  float depth = mix(3.0, 13.0, chance.z);
  vec3 scattered = vec3((chance.xy * 2.0 - 1.0) * uLens * depth * 1.08, -depth);
  scattered.y -= HORIZON * uLens.y * depth;
  float drift = uTime * 0.55 + chance.w * 6.28318;
  scattered += 0.18 * vec3(sin(drift), cos(drift), 0.0);

  // Order starts on the right and spreads to the left.
  float wait = (1.0 - across) * 0.8 + chance.w * 0.2;
  float settled = clamp((uOrder * (1.0 + SPREAD) - wait) / SPREAD, 0.0, 1.0);
  settled = settled * settled * (3.0 - 2.0 * settled);

  vec3 point = mix(scattered, ordered, settled);
  point.y += sin(settled * 3.14159) * 0.5 * (chance.x - 0.3);
  point.xy += uPointer * vec2(-0.12, 0.08) * (1.0 + point.z / 14.0) * 1.5;

  float w = -point.z;
  vec2 screen = point.xy / (uLens * w) + vec2(0.0, HORIZON);
  gl_Position = vec4(screen, 0.0, 1.0);
  gl_PointSize = clamp(uPixels * mix(0.030, 0.024, settled) / w, 1.5, 26.0);

  // Work flowing through the finished system: a soft highlight runs along each row.
  float phase = fract(across * 1.2 - uTime * 0.12 + random(uint(row) + 9000u));
  float flow = smoothstep(0.90, 1.0, phase) * settled;

  // Dots fade with distance, and step back where they would sit behind the text.
  vec2 outside = max(max(uText.xy - screen, screen - uText.zw), 0.0);
  float clearOfText = smoothstep(0.0, 0.25, length(outside));
  float fade = mix(0.9, 0.25, smoothstep(4.0, 16.0, w));
  vColor = vec4(mix(mix(TERRACOTTA, CREAM, settled), vec3(1.0), flow * 0.7), (fade + flow * 0.4) * mix(0.2, 1.0, clearOfText));
}
`;

export const fragmentShader = /* glsl */ `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 color;

void main() {
  float edge = smoothstep(0.5, 0.36, length(gl_PointCoord - 0.5));
  float alpha = vColor.a * edge;
  color = vec4(vColor.rgb * alpha, alpha);
}
`;
