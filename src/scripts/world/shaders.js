// One block, drawn thousands of times. Every block knows its place in two shapes (A and B) and
// travels from one to the other. The vertex shader is shared by the picture and its shadows.
const vertexSource = (shadowPass) => /* glsl */ `#version 300 es
precision highp float;
${shadowPass ? '#define SHADOW_PASS' : ''}

layout(location = 0) in vec4 aPlaceA; // position, angle
layout(location = 1) in vec4 aSizeA;  // size, spin
layout(location = 2) in vec4 aColorA; // colour, pulse
layout(location = 3) in vec4 aPlaceB;
layout(location = 4) in vec4 aSizeB;
layout(location = 5) in vec4 aColorB;

struct Shape {
  vec3 origin;
  mat3 turn;
  vec3 stretch; // spreads the blocks without changing their size
  vec3 size;    // scales the blocks themselves
  float wave;
  float curl;   // ribbon only: 0 = straight line, 1 = closed ring
  float twist;  // ribbon only: turns along its length
};
uniform Shape uA;
uniform Shape uB;
uniform float uMix;      // 0 = shape A, 1 = shape B
uniform float uFlight;   // how far blocks stray on the way
uniform float uTime;
uniform vec2 uLens;      // half the view's width and height at distance 1
uniform float uShift;    // moves the picture sideways, to leave room for text
uniform vec3 uPointer;   // x, y (-1..1), strength
uniform vec4 uShock;     // x, y, age, strength
uniform mat4 uLight;

#ifndef SHADOW_PASS
out vec3 vCorner;
out vec3 vHalf;
out vec4 vColor;
out vec3 vView;
out vec4 vShadow;
flat out vec3 vNormal;
flat out mat3 vTurn;
#endif

const float PI = 3.14159265;

float random(uint seed) {
  uint state = seed * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return float(((word >> 22u) ^ word) >> 8u) / 16777215.0;
}

mat3 spinAround(vec3 axis, float angle) {
  float s = sin(angle), c = cos(angle), o = 1.0 - c;
  return mat3(
    o * axis.x * axis.x + c, o * axis.x * axis.y + axis.z * s, o * axis.z * axis.x - axis.y * s,
    o * axis.x * axis.y - axis.z * s, o * axis.y * axis.y + c, o * axis.y * axis.z + axis.x * s,
    o * axis.z * axis.x + axis.y * s, o * axis.y * axis.z - axis.x * s, o * axis.z * axis.z + c);
}

void place(Shape shape, vec4 spot, float spin, out vec3 center, out mat3 turn) {
  if (shape.curl > 0.0) {
    float bend = spot.w * shape.curl;
    float radius = spot.x / shape.curl;
    center = shape.turn * vec3(cos(bend) * radius - radius + spot.x, sin(bend) * radius, 0.0) + shape.origin;
    turn = shape.turn * spinAround(vec3(0.0, 0.0, 1.0), bend) * spinAround(vec3(0.0, 1.0, 0.0), spot.w * shape.twist + uTime * 0.3);
    return;
  }
  float angle = spin * uTime;
  float s = sin(angle), c = cos(angle);
  vec3 local = vec3(spot.x * c - spot.y * s, spot.x * s + spot.y * c, spot.z) * shape.stretch;
  local.y += shape.wave * (sin(local.x * 0.55 + uTime * 0.7) * sin(local.z * 0.42 - uTime * 0.5) + 0.4 * sin(local.x * 1.3 - local.z * 0.8 + uTime));
  center = shape.turn * local + shape.origin;
  turn = shape.turn * spinAround(vec3(0.0, 0.0, 1.0), spot.w + angle);
}

void main() {
  // The 36 corners of a cube, worked out from the vertex number: six faces of two triangles.
  int face = gl_VertexID / 6;
  int corner = gl_VertexID % 6;
  vec2 flatCorner = vec2(corner == 1 || corner == 2 || corner == 4 ? 1.0 : -1.0, corner == 2 || corner == 4 || corner == 5 ? 1.0 : -1.0);
  float side = face < 3 ? 1.0 : -1.0;
  int axis = face % 3;
  vec3 local = axis == 0 ? vec3(side, flatCorner) : axis == 1 ? vec3(flatCorner.y, side, flatCorner.x) : vec3(flatCorner, side);
  vec3 normal = axis == 0 ? vec3(side, 0, 0) : axis == 1 ? vec3(0, side, 0) : vec3(0, 0, side);

  uint seed = uint(gl_InstanceID) * 4u;
  vec4 chance = vec4(random(seed), random(seed + 1u), random(seed + 2u), random(seed + 3u));

  // Blocks leave one after the other.
  float travel = clamp((uMix * 1.45 - chance.w * 0.45), 0.0, 1.0);
  travel = travel * travel * (3.0 - 2.0 * travel);
  float flight = sin(travel * PI);

  vec3 centerA, centerB;
  mat3 turnA, turnB;
  place(uA, aPlaceA, aSizeA.w, centerA, turnA);
  place(uB, aPlaceB, aSizeB.w, centerB, turnB);
  vec3 center = mix(centerA, centerB, travel);
  float rest = 1.0 - travel; // large blocks shrink early, so nothing big tumbles about
  vec3 halfSize = 0.5 * mix(aSizeA.xyz * uA.size, aSizeB.xyz * uB.size, 1.0 - rest * rest * rest);
  vec4 color = mix(aColorA, aColorB, travel);

  // On the way they swing out and whirl around the middle of the screen.
  vec3 stray = chance.xyz * 2.0 - 1.0;
  center += flight * uFlight * stray * vec3(1.0, 0.8, 0.7);
  float whirl = flight * uFlight * 0.28 * (0.4 + chance.x);
  center.xy = mat2(cos(whirl), sin(whirl), -sin(whirl), cos(whirl)) * center.xy;

  mat3 turn = mat3(1.0);
  turn[2] = normalize(mix(turnA[2], turnB[2], travel) + vec3(0.0, 0.0, 1e-4));
  vec3 across = mix(turnA[0], turnB[0], travel);
  turn[0] = normalize(across - turn[2] * dot(across, turn[2]) + vec3(1e-4, 0.0, 0.0));
  turn[1] = cross(turn[2], turn[0]);

  // The pointer pushes blocks aside; a click sends a wave through them.
  float distance = max(-center.z, 0.1);
  vec2 screen = center.xy / (uLens * distance) + vec2(uShift, 0.0);
  float aspect = uLens.x / uLens.y;
  vec2 away = (screen - uPointer.xy) * vec2(aspect, 1.0);
  float push = exp(-dot(away, away) * 11.0) * uPointer.z;
  vec2 fromShock = (screen - uShock.xy) * vec2(aspect, 1.0);
  float ring = (length(fromShock) - uShock.z * 1.5) * 6.0;
  float shock = exp(-ring * ring) * uShock.w;
  center += (vec3(normalize(away + 1e-4), 0.9) * push * 0.075 + vec3(normalize(fromShock + 1e-4) * 0.4, 1.0) * shock * 0.09) * distance;
  float tumble = flight * (0.6 + 1.6 * chance.z) + push * 1.3 * (chance.y + 0.3) + shock * 0.8;
  if (tumble > 0.001) turn = turn * spinAround(normalize(stray + vec3(0.01, 0.02, 0.03)), tumble);

  // Blocks shrink away right in front of the camera instead of filling the screen.
  halfSize *= smoothstep(0.5, 2.6, -center.z);

  vec3 world = center + turn * (local * halfSize);
#ifdef SHADOW_PASS
  gl_Position = uLight * vec4(world, 1.0);
#else
  float near = 0.3, far = 90.0;
  gl_Position = vec4(world.xy / uLens, (far + near) / (near - far) * world.z + 2.0 * far * near / (near - far), -world.z);
  gl_Position.x += uShift * gl_Position.w;
  float pulse = color.a > 0.0 ? pow(0.5 + 0.5 * sin(uTime * 1.6 - color.a * 12.0), 10.0) : 0.0;
  vCorner = local * halfSize;
  vHalf = halfSize;
  vColor = vec4(color.rgb, pulse * 0.5 + shock * 0.6 + push * 0.12);
  vView = world;
  vShadow = uLight * vec4(world + turn * normal * 0.03, 1.0);
  vNormal = normal;
  vTurn = turn;
#endif
}
`;

export const blockVertex = vertexSource(false);
export const shadowVertex = vertexSource(true);

export const blockFragment = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;

in vec3 vCorner;
in vec3 vHalf;
in vec4 vColor;
in vec3 vView;
in vec4 vShadow;
flat in vec3 vNormal;
flat in mat3 vTurn;

uniform sampler2DShadow uShadowMap;
uniform float uShadows;   // 0 = off
uniform float uPlain;     // 1 = the colours as they are, without any light
uniform vec3 uBackground; // distant blocks fade into it
uniform float uFog;
uniform float uAmbient;
uniform float uStrength;  // 0 = blended into the background completely

out vec4 color;

float shadowAt() {
  vec3 spot = vShadow.xyz * 0.5 + 0.5;
  if (uShadows == 0.0 || any(lessThan(spot, vec3(0.0))) || any(greaterThan(spot, vec3(1.0)))) return 1.0;
  float lit = 0.0;
  const float reach = 1.1 / 1024.0;
  for (int index = 0; index < 4; index++) {
    vec2 offset = vec2(index % 2 == 0 ? -reach : reach, index < 2 ? -reach : reach);
    lit += texture(uShadowMap, vec3(spot.xy + offset, spot.z - 0.0015));
  }
  return mix(1.0, lit * 0.25, uShadows);
}

void main() {
  // Rounded edges: close to an edge the surface turns towards its neighbour and catches the light.
  float bevel = min(min(vHalf.x, vHalf.y), vHalf.z) * 0.32;
  vec3 edge = sign(vCorner) * smoothstep(vHalf - bevel, vHalf, abs(vCorner)) * (1.0 - abs(vNormal));
  vec3 normal = normalize(vTurn * (vNormal + edge * 0.75));
  vec3 toEye = normalize(-vView);

  const vec3 KEY = vec3(-0.424, 0.707, 0.566);
  float shadow = shadowAt();
  float key = max(dot(normal, KEY), 0.0) * shadow;
  float fill = max(dot(normal, vec3(0.86, 0.1, 0.5)), 0.0);
  float shine = pow(max(dot(normal, normalize(KEY + toEye)), 0.0), 36.0) * shadow;
  float rim = pow(1.0 - max(dot(normal, toEye), 0.0), 3.0);

  vec3 base = pow(vColor.rgb, vec3(2.2));
  vec3 light = vec3(1.0, 0.95, 0.9) * key * 1.55 + vec3(0.8, 0.55, 0.55) * fill * 0.4;
  light += mix(vec3(0.16, 0.16, 0.3), vec3(0.42, 0.4, 0.5), normal.y * 0.5 + 0.5) * uAmbient;
  vec3 result = base * light + vec3(1.0, 0.9, 0.85) * (shine * 0.3 + rim * 0.07) + vec3(0.95, 0.72, 0.66) * vColor.a;
  result = pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2));
  result = mix(result, vColor.rgb, uPlain);

  float haze = 1.0 - exp(-max(-vView.z - 6.0, 0.0) * uFog);
  color = vec4(mix(uBackground, result, (1.0 - haze) * uStrength), 1.0);
}
`;

export const shadowFragment = /* glsl */ `#version 300 es
precision highp float;
void main() {}
`;
