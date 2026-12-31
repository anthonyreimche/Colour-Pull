// What the photo gets from a set of anchors: a small table round the circle,
// read with a smooth curve (a periodic cubic B-spline), so few enough steps to
// travel as uniforms still follow the full table to under 1 %.

import type { Anchor } from "./anchors";
import { decode, encode, linearToLab, toLinear, type Vec3 } from "./oklab";
import { lightOf, lit } from "./light";
import { DIRECTIONS, tableOf } from "./table";

/** Steps in the table, sent as two lists: a stage's list holds 64 at most. */
export const STEPS = 96;
export const HALF = STEPS / 2;

/** The spline's control points: where the direction goes (x, y) and how its
 *  brightness moves (z), flattened, for each step from Oklab's own zero. */
export type Change = Float64Array;

/** Less than this and the photo can't show it. */
const NOTHING = 1e-5;

export function changeOf(anchors: readonly Anchor[]): Change {
  const table = tableOf(anchors);
  const light = lightOf(table, anchors);
  const every = DIRECTIONS / STEPS;
  const at = (list: (i: number) => number, x: number) => {
    const i = Math.floor(x);
    return list(i % DIRECTIONS) + (x - i) * (list((i + 1) % DIRECTIONS) - list(i % DIRECTIONS));
  };
  const points = Array.from({ length: STEPS }, (_, n): Vec3 => {
    const x = n * every;
    return [at((i) => table[i][0], x), at((i) => table[i][1], x), at((i) => light[i], x)];
  });
  return controls(points);
}

/** The control points whose curve passes through `points`: each is a quarter
 *  as tied to its neighbours as to itself, so this settles fast. */
function controls(points: readonly Vec3[]): Change {
  const n = points.length;
  let now = Float64Array.from(points.flat());
  for (let round = 0; round < 24; round++) {
    const next = new Float64Array(now.length);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        next[3 * i + k] = (6 * points[i][k] - now[3 * ((i + 1) % n) + k] - now[3 * ((i - 1 + n) % n) + k]) / 4;
      }
    }
    now = next;
  }
  return now;
}

/** Where a direction goes, and how its brightness moves. `angle` in radians. */
export function readChange(change: Change, angle: number): Vec3 {
  const x = (((angle / (2 * Math.PI)) % 1) + 1) * STEPS;
  const i = Math.floor(x);
  const t = x - i;
  const w = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3];
  const sum = (k: number) => w.reduce((s, v, d) => s + v * change[3 * ((i + d - 1 + STEPS) % STEPS) + k], 0) / 6;
  return [sum(0), sum(1), sum(2)];
}

const REST = changeOf([]);

/** Whether a change does anything. */
export const changes = (change: Change): boolean => change.some((v, i) => Math.abs(v - REST[i]) > NOTHING);

/** How close to the screen's limit a colour goes before it is eased into it. */
export const EASE_FROM = 0.7;
/** Halvings of the search for the limit. */
export const SEARCH = 12;
/** A colour this near the limit counts as on it. */
export const EDGE_SLACK = 5e-4;
/** How far a colour has moved, for its strength, when the easing is all in. */
export const MOVED = 0.3;

/** One display-encoded colour, above 1 where it is brighter than the screen and
 *  below 0 where it lies outside sRGB: the reference the shader is tested by. */
export function changeColour(change: Change, seen: Vec3): Vec3 {
  const below = seen.map((v) => Math.min(0, v));
  const light = seen.map((v, i) => decode(v - below[i]));
  const over = Math.max(1, ...light);
  const [L, x, y] = linearToLab([light[0] / over, light[1] / over, light[2] / over]);
  const strength = Math.hypot(x, y);
  if (strength < 1e-5) return seen;
  const [tx, ty, by] = readChange(change, Math.atan2(y, x));
  const to: Vec3 = [lit(L, strength, by), strength * tx, strength * ty];
  const fits = (k: number) => toLinear([to[0], to[1] * k, to[2] * k]).every((v) => v >= -EDGE_SLACK && v <= 1 + EDGE_SLACK);
  let [lo, hi] = [0, 4];
  for (let i = 0; i < SEARCH; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  const used = 1 / Math.max(lo, 1e-3);
  const eased = used < EASE_FROM ? used : EASE_FROM + (1 - EASE_FROM) * Math.tanh((used - EASE_FROM) / (1 - EASE_FROM));
  const t = Math.min(1, Math.hypot(to[1] - x, to[2] - y) / strength / MOVED);
  const moved = t * t * (3 - 2 * t);
  const k = Math.min(lo, 1 + (eased / used - 1) * moved);
  const [p, q, s] = toLinear([to[0], to[1] * k, to[2] * k]).map((v, i) => below[i] * (1 - moved) + encode(over * Math.min(1, Math.max(0, v))));
  return [p, q, s];
}

const recent = new Map<string, Change>();
/** changeOf, kept for the last few sets: the panel and the render ask for the
 *  same one on every step of a drag. */
export function changeFor(anchors: readonly Anchor[]): Change {
  const key = JSON.stringify(anchors);
  const known = recent.get(key);
  if (known) return known;
  const change = changeOf(anchors);
  recent.set(key, change);
  if (recent.size > 8) recent.delete(recent.keys().next().value!);
  return change;
}
