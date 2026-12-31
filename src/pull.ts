// How colours move. A colour is a place in Oklab's plane, and it becomes a
// weighted average of itself and the anchors; nothing looks at a hue angle.
// Averages can't tear: near colours end near each other. The price is one no
// smooth map escapes: on the way to one hue, the colours opposite it pass near
// grey.

import { RAD, unit, type Vec2 } from "./oklab";

export interface Pull {
  /** Where it points, in degrees. */
  hue: number;
  /** -1, none of that hue left, to 1, nothing else left. */
  amount: number;
  /** Degrees either side of `home` it owns: at rest it holds them against
   *  every other pull, pulled it moves only them. Left out, it pulls every hue. */
  reach?: number;
  /** The hue it was put on; left out, the one it points to. */
  home?: number;
  /** 0 to 1, how firmly a reach holds against the others. */
  keep?: number;
}

interface Resolved {
  to: Vec2;
  home: Vec2;
  amount: number;
  owns: number;
  keeps: number;
  width: number;
  push: number;
}

export type Direction = (direction: Vec2) => Vec2;

/** How much a colour prefers the anchor it is near. More separates two anchors
 *  better and stretches the colours between them more. */
export const NEAR = 1.2;
/** How closely a push without a reach keeps to its own hue. */
const PUSH = 6;
const PUSH_WIDTH = 1 / Math.sqrt(PUSH);
/** How much of the strength lost on the way is given back, at most. */
const FILL = 0.7;
/** The most two near colours may end up apart, against how near they were. */
export const SMOOTH = 1.95;
const WHOLE = 180;
/** A reach's edge is this many times the width of its bell. */
const EDGE = 2.2;
/** A bell's least width in radians, times the root of how far its colours move:
 *  narrower is an edge, wider holds colours nobody asked for. */
const WIDEN = 0.9;
/** The whole pull never quite divides by zero. */
export const MOST = 0.9999;

export function resolve(pulls: readonly Pull[]): Resolved[] {
  const list = pulls.map((n): Resolved => {
    const reach = n.reach ?? WHOLE;
    const width = (reach / EDGE) * RAD;
    return {
      to: unit(n.hue),
      home: unit(n.home ?? n.hue),
      amount: n.amount,
      // Owning fades in as the reach leaves the far side, so narrowing one never jumps.
      owns: Math.min(1, Math.max(0, (178 - reach) / 100)) ** 1.4,
      keeps: n.keep ?? 1,
      width,
      push: Math.max(PUSH_WIDTH, width),
    };
  });
  // What each owner changes at its home sets how gently it has to begin there:
  // against the others, and against no owner at all, or two holds side by side
  // would excuse each other.
  const shared = list.map((n) => ({ ...n, owns: 0, amount: n.amount * (1 - n.owns) }));
  const needs = list.map((n, i) => {
    if (!n.owns || !n.keeps) return 0;
    const own = owned(n, n.home);
    const moved = [list.filter((_, k) => k !== i), shared].map((rest) => {
      const [x, y] = place(n.home, rest);
      return Math.hypot(own[0] - x, own[1] - y);
    });
    return WIDEN * Math.sqrt(Math.min(1, Math.max(...moved)));
  });
  return list.map((n, i) => ({ ...n, width: Math.max(n.width, needs[i]) }));
}

/** Where an owner alone sends a direction. A push only holds here: what it
 *  takes comes off last. */
function owned({ to, amount }: Resolved, [x, y]: Vec2): Vec2 {
  const by = Math.max(0, amount);
  return [(1 - by) * x + by * to[0], (1 - by) * y + by * to[1]];
}

/** Where the pulls send a direction, as a place inside the unit circle. */
export function place([ux, uy]: Vec2, list: readonly Resolved[]): Vec2 {
  let [x, y] = [ux, uy];
  for (const { to, amount, owns } of list) {
    if (amount >= 0 || owns === 1) continue;
    // Only from what is left, or two pushes side by side would overshoot past grey.
    const taken = -amount * (1 - owns) * Math.hypot(x, y) * Math.exp(PUSH * (x * to[0] + y * to[1] - 1));
    x -= taken * to[0];
    y -= taken * to[1];
  }
  const left = Math.hypot(x, y);
  if (left > 1e-6) {
    let [px, py, weights, odds] = [0, 0, 0, 0];
    for (const { to, amount, owns } of list) {
      const by = Math.min(MOST, amount * (1 - owns));
      if (by <= 0) continue;
      const near = Math.exp((NEAR * (x * to[0] + y * to[1])) / left);
      // Against each other the anchors weigh by the square, against the colour
      // itself by odds: both make equal steps of the hand look equal in the photo.
      const w = by * by * near;
      px += w * to[0];
      py += w * to[1];
      weights += w;
      odds += (by / (1 - by)) * near;
    }
    if (weights > 0) {
      const share = odds / (1 + odds);
      x = (1 - share) * x + (share * left * px) / weights;
      y = (1 - share) * y + (share * left * py) / weights;
    }
  }
  let [ox, oy, sum, none] = [0, 0, 0, 1];
  for (const n of list) {
    if (!n.owns) continue;
    const bell = Math.exp((ux * n.home[0] + uy * n.home[1] - 1) / (n.width * n.width));
    // Flat on top, so the colours beside the picked one are held or moved with it.
    const holds = n.owns * n.keeps * (1 - (1 - bell) * (1 - bell));
    const [rx, ry] = owned(n, [ux, uy]);
    ox += holds * rx;
    oy += holds * ry;
    sum += holds;
    none *= 1 - holds;
  }
  if (sum > 1e-6) {
    x = none * x + ((1 - none) * ox) / sum;
    y = none * y + ((1 - none) * oy) / sum;
  }
  for (const { to, amount, owns, push } of list) {
    if (amount >= 0 || !owns) continue;
    // As wide as asked, not as wide as its hold had to grow, or it takes from
    // colours far off.
    const taken = -amount * owns * Math.hypot(x, y) * Math.exp((ux * to[0] + uy * to[1] - 1) / (push * push));
    x -= taken * to[0];
    y -= taken * to[1];
  }
  return [x, y];
}

/** As much strength as can be given back for a map of directions and still stay
 *  smooth. The map is measured round the wheel, so no combination needs testing. */
export function fillFor(send: Direction): number {
  const ends = Array.from({ length: 180 }, (_, i) => send(unit(i * 2)));
  const step = 2 * Math.sin(RAD);
  const worst = (fill: number) => {
    let most = 0;
    let [px, py] = [0, 0];
    for (let i = 0; i <= 180; i++) {
      const [x, y] = ends[i % 180];
      const k = 1 + fill * (1 - Math.min(1, Math.hypot(x, y)));
      if (i) most = Math.max(most, Math.hypot(k * x - px, k * y - py) / step);
      [px, py] = [k * x, k * y];
    }
    return most;
  };
  if (worst(FILL) <= SMOOTH) return FILL;
  let [lo, hi] = [0, FILL];
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    if (worst(mid) <= SMOOTH) lo = mid;
    else hi = mid;
  }
  return lo;
}
