// The render stage: one inline block after the display transform, where a colour
// has the brightness it is seen at. The photo stores only the anchors; the core
// asks for the tables they make (deriveUniforms) wherever it draws the photo or
// a mask's copy, so previews, exports, pastes and presets all agree.
//
// The constants are formatted from the reference in change.ts and light.ts, so
// the shader and the tested maths can't drift apart.

import { MAX_ANCHORS } from "./anchors";
import { changeFor, changes, EASE_FROM, EDGE_SLACK, HALF, MOVED, SEARCH, STEPS } from "./change";
import { LEVEL, TOE } from "./light";
import { CONES_TO_LAB, CONES_TO_RGB, LAB_TO_CONES, RGB_TO_CONES, type Vec3 } from "./oklab";
import { anchorsFrom, FIELDS, STAGE_ID } from "./params";
import type { ProcessingStageContribution, UniformDeclaration, UniformValue } from "./safelight";

/** A float literal: GLSL ES never turns an integer into one by itself. */
const lit = (v: number): string => {
  const text = v.toPrecision(10);
  return /[.e]/.test(text) ? text : `${text}.0`;
};
const rows = (m: readonly Vec3[], of: string): string =>
  `vec3(${m.map((row) => `dot(${of}, vec3(${row.map(lit).join(", ")}))`).join(", ")})`;

// Functions only: the core joins every stage's helpers into one program and
// renames them, and their parameters keep clear of the uniforms' names, which it
// rewrites.
export const HELPERS = `
vec3 cpToLinear(vec3 v) { return mix(v / 12.92, pow((v + 0.055) / 1.055, vec3(2.4)), step(0.04045, v)); }
vec3 cpToDisplay(vec3 v) { return mix(v * 12.92, 1.055 * pow(max(v, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, v)); }
vec3 cpToLab(vec3 rgb) {
  vec3 cones = pow(max(${rows(RGB_TO_CONES, "rgb")}, 0.0), vec3(1.0 / 3.0));
  return ${rows(CONES_TO_LAB, "cones")};
}
vec3 cpFromLab(vec3 lab) {
  vec3 cones = ${rows(LAB_TO_CONES, "lab")};
  cones = cones * cones * cones;
  return ${rows(CONES_TO_RGB, "cones")};
}
bool cpFits(vec3 rgb) { return all(greaterThanEqual(rgb, vec3(${lit(-EDGE_SLACK)}))) && all(lessThanEqual(rgb, vec3(${lit(1 + EDGE_SLACK)}))); }
vec3 cpStep(int i) {
  int n = i < 0 ? i + ${STEPS} : (i >= ${STEPS} ? i - ${STEPS} : i);
  return n < ${HALF} ? near[n] : far[n - ${HALF}];
}
// Where a direction goes (x, y) and how its brightness moves (z).
vec3 cpSend(vec2 plane) {
  float x = fract(atan(plane.y, plane.x) / ${lit(2 * Math.PI)} + 1.0) * ${lit(STEPS)};
  int i = int(x);
  float t = x - floor(x);
  float s = 1.0 - t;
  vec4 w = vec4(s * s * s, 3.0 * t * t * t - 6.0 * t * t + 4.0, -3.0 * t * t * t + 3.0 * t * t + 3.0 * t + 1.0, t * t * t) / 6.0;
  return w.x * cpStep(i - 1) + w.y * cpStep(i) + w.z * cpStep(i + 1) + w.w * cpStep(i + 2);
}
float cpLit(float bright, float strength, float by) {
  float g = strength * strength / (strength + ${lit(TOE)});
  float q = g / ${lit(LEVEL)};
  float l = clamp(bright, 0.0, 1.0);
  return bright + by * g / pow(1.0 + q * q * q * q, 0.25) * (by < 0.0 ? l * (2.0 - l) : 4.0 * l * (1.0 - l));
}
// A colour brighter than the screen shows is changed at its own hue, scaled into
// range and back, so its headroom stays and it still takes the new hue. What a
// colour has below zero, outside sRGB, belongs to its old hue and goes as it moves.
vec3 cpPull(vec3 seen) {
  vec3 below = min(seen, 0.0);
  vec3 light = cpToLinear(seen - below);
  float over = max(1.0, max(light.r, max(light.g, light.b)));
  vec3 lab = cpToLab(light / over);
  float strength = length(lab.yz);
  if (strength < 1e-5) return seen;
  vec3 to = cpSend(lab.yz);
  vec2 plane = strength * to.xy;
  float bright = cpLit(lab.x, strength, to.z);
  // How far this colour could go before the screen runs out, then ease into it.
  float lo = 0.0;
  float hi = 4.0;
  for (int k = 0; k < ${SEARCH}; k++) {
    float mid = 0.5 * (lo + hi);
    if (cpFits(cpFromLab(vec3(bright, plane * mid)))) lo = mid; else hi = mid;
  }
  float used = 1.0 / max(lo, 1e-3);
  float eased = used < ${lit(EASE_FROM)} ? used : ${lit(EASE_FROM)} + ${lit(1 - EASE_FROM)} * tanh((used - ${lit(EASE_FROM)}) / ${lit(1 - EASE_FROM)});
  float moved = smoothstep(0.0, ${lit(MOVED)}, length(plane - lab.yz) / strength);
  vec3 result = cpFromLab(vec3(bright, plane * min(lo, mix(1.0, eased / used, moved))));
  return below * (1.0 - moved) + cpToDisplay(over * clamp(result, 0.0, 1.0));
}
`;

const GLSL = `
{
  if (on > 0.5) c = cpPull(c);
}
`;

const table = (key: string): UniformDeclaration => ({
  key,
  glslType: "vec3",
  length: HALF,
  default: new Array<number>(HALF * 3).fill(0),
  derived: true,
});

const UNIFORMS: UniformDeclaration[] = [
  { key: "count", glslType: "float", default: 0, range: { min: 0, max: MAX_ANCHORS, step: 1 }, label: "anchors" },
  { key: "anchors", glslType: "vec4", length: MAX_ANCHORS, default: new Array<number>(MAX_ANCHORS * FIELDS).fill(0), label: "anchor positions" },
  { key: "on", glslType: "float", default: 0, derived: true },
  table("near"),
  table("far"),
];

/** The stage's tables for stored anchors; `on` is 0 while they do nothing. */
export function derive(values: Readonly<Record<string, UniformValue>>): Record<string, UniformValue> {
  const change = changeFor(anchorsFrom(values.count, values.anchors));
  return {
    on: changes(change) ? 1 : 0,
    near: Array.from(change.subarray(0, HALF * 3)),
    far: Array.from(change.subarray(HALF * 3)),
  };
}

export const pullStage: ProcessingStageContribution = {
  id: STAGE_ID,
  name: "Colour Pull",
  phase: "display-adjust",
  space: { encoding: "perceptual" },
  glsl: GLSL,
  helpers: HELPERS,
  uniforms: UNIFORMS,
  deriveUniforms: derive,
  dormantWhen: { on: 0 },
  mask: { maskable: true },
  presetScope: "global",
  // It looks at one pixel at a time. Without this a zoomed-in view would drop from
  // the photo's own pixels to the held size while an anchor is at work.
  windowSafe: true,
};
