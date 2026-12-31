// Oklab, the plane the colours move in, and the hue circle drawn on it: even
// steps to the eye, red at 0, running clockwise on screen as core's wheels do.

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

export const RAD = Math.PI / 180;
/** Red's angle in Oklab, where the circle's hues start. */
export const RED = 29.23;

export const wrap = (degrees: number): number => ((((degrees + 180) % 360) + 360) % 360) - 180;
export const turn = (degrees: number): number => ((degrees % 360) + 360) % 360;

/** A hue as a direction in Oklab's a and b. */
export const unit = (hue: number): Vec2 => [Math.cos((hue + RED) * RAD), Math.sin((hue + RED) * RAD)];
export const hueOf = (a: number, b: number): number => turn(Math.atan2(b, a) / RAD - RED);

export const decode = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const encode = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Rows of the matrices between linear sRGB, Oklab's cone response and Oklab. */
export const RGB_TO_CONES: readonly Vec3[] = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];
export const CONES_TO_LAB: readonly Vec3[] = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];
export const LAB_TO_CONES: readonly Vec3[] = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548],
];
export const CONES_TO_RGB: readonly Vec3[] = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701],
];

const times = (m: readonly Vec3[], [x, y, z]: Vec3): Vec3 => [
  m[0][0] * x + m[0][1] * y + m[0][2] * z,
  m[1][0] * x + m[1][1] * y + m[1][2] * z,
  m[2][0] * x + m[2][1] * y + m[2][2] * z,
];

export function linearToLab(rgb: Vec3): Vec3 {
  const [l, m, s] = times(RGB_TO_CONES, rgb);
  return times(CONES_TO_LAB, [Math.cbrt(l), Math.cbrt(m), Math.cbrt(s)]);
}
/** Display sRGB, 0 to 1, to Oklab. */
export const toLab = (r: number, g: number, b: number): Vec3 => linearToLab([decode(r), decode(g), decode(b)]);

/** Oklab to linear sRGB, unclipped. */
export function toLinear(lab: Vec3): Vec3 {
  const [l, m, s] = times(LAB_TO_CONES, lab);
  return times(CONES_TO_RGB, [l ** 3, m ** 3, s ** 3]);
}

/** Oklab to display sRGB, clipped to the screen. */
export function fromLab(lab: Vec3): Vec3 {
  const [r, g, b] = toLinear(lab).map((v) => encode(Math.min(1, Math.max(0, v))));
  return [r, g, b];
}
