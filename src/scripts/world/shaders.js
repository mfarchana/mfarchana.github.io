// One slat, drawn a couple of hundred times. Where every slat is gets worked out in slats.js.
export const FLOATS_PER_SLAT = 20;

export const slatVertex = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec4 aCenter; // position, length
layout(location = 1) in vec4 aAlong;  // direction, width
layout(location = 2) in vec4 aNormal; // direction, thickness
layout(location = 3) in vec4 aColor;  // colour, strength
layout(location = 4) in vec4 aPhoto;  // top and bottom of the strip, share of the picture, brightness

uniform vec2 uLens; // half the view's width and height at distance 1

out vec3 vNormal;
out vec3 vView;
out vec2 vPhoto;
flat out vec4 vColor;
flat out vec2 vLook;

void main() {
  // The 36 corners of a box, worked out from the vertex number: six faces of two triangles.
  int face = gl_VertexID / 6;
  int corner = gl_VertexID % 6;
  vec2 flatCorner = vec2(corner == 1 || corner == 2 || corner == 4 ? 1.0 : -1.0, corner == 2 || corner == 4 || corner == 5 ? 1.0 : -1.0);
  float side = face < 3 ? 1.0 : -1.0;
  int axis = face % 3;
  vec3 local = axis == 0 ? vec3(side, flatCorner) : axis == 1 ? vec3(flatCorner.y, side, flatCorner.x) : vec3(flatCorner, side);
  vec3 facing = axis == 0 ? vec3(side, 0, 0) : axis == 1 ? vec3(0, side, 0) : vec3(0, 0, side);

  mat3 turn = mat3(aAlong.xyz, cross(aNormal.xyz, aAlong.xyz), aNormal.xyz);
  vec3 world = aCenter.xyz + turn * (local * 0.5 * vec3(aCenter.w, aAlong.w, aNormal.w));
  float near = 0.2, far = 120.0;
  gl_Position = vec4(world.xy / uLens, (far + near) / (near - far) * world.z + 2.0 * far * near / (near - far), -world.z);

  vNormal = turn * facing;
  vView = world;
  vPhoto = vec2(local.x * 0.5 + 0.5, mix(aPhoto.y, aPhoto.x, local.y * 0.5 + 0.5));
  vColor = aColor;
  vLook = aPhoto.zw;
}
`;

export const slatFragment = /* glsl */ `#version 300 es
precision highp float;

in vec3 vNormal;
in vec3 vView;
in vec2 vPhoto;
flat in vec4 vColor;
flat in vec2 vLook;

uniform sampler2D uPicture;
uniform vec3 uBackground; // faint slats fade into it

out vec4 color;

void main() {
  vec3 normal = normalize(vNormal);
  vec3 toEye = normalize(-vView);
  normal *= sign(dot(normal, toEye) + 1e-5);
  const vec3 LIGHT = vec3(-0.35, 0.62, 0.70);
  // A face that looks straight at the reader keeps its own colour; the others are shaded.
  float light = mix(0.5, 1.0, clamp(dot(normal, LIGHT) * 0.75 + 0.48, 0.0, 1.0));
  float shine = pow(max(dot(normal, normalize(LIGHT + toEye)), 0.0), 60.0) * 0.16;
  vec3 plain = vColor.rgb * light * vLook.y + shine * (1.0 - normal.z * normal.z);
  vec3 picture = texture(uPicture, vPhoto).rgb * mix(0.55, 1.0, clamp(normal.z, 0.0, 1.0));
  color = vec4(mix(uBackground, mix(plain, picture, vLook.x), vColor.a), 1.0);
}
`;
