// The anchors as one table round the circle. Every colour of one hue goes the
// same way, in proportion to its strength, so where each direction goes is all
// the photo needs.

import { MAX_ANCHORS, type Anchor } from "./anchors";
import { RAD, wrap, type Vec2 } from "./oklab";
import { fillFor, place, resolve, SMOOTH, type Direction, type Pull } from "./pull";

/** Directions in the full table, from Oklab's own zero. */
export const DIRECTIONS = 360;
/** How many degrees either side of an anchor's colour come along with it. */
const REACH = 40;
/** Anchors put on hues at least this far apart hold their own colour while
 *  another is turned; nearer ones are one colour. */
const OWN_COLOUR = 24;

const hold = (hue: number, keep: number): Pull => ({ home: hue, hue, amount: 0, reach: REACH, keep });

/** The anchors as steps, each working on what the one before left: every turn,
 *  in the order they were made, then all pulls and pushes together. */
function stepsOf(anchors: readonly Anchor[]): Pull[][] {
  const steps: Pull[][] = [];
  anchors.forEach(({ home, hue }, k) => {
    const by = wrap(hue - home);
    if (!by) return;
    const amount = 0.55 * (1 - Math.exp(-Math.abs(by) / 14)) + 0.45 * Math.min(1, Math.abs(by) / 150);
    // Aim past the anchor by what the colour keeps of itself, or it would fall short.
    const past = Math.asin(Math.max(-1, Math.min(1, ((1 - amount) / amount) * Math.sin(by * RAD)))) / RAD;
    // Earlier anchors hold what they have by now; a later one put on this very
    // colour came after it left.
    const others = anchors.flatMap((o, i) =>
      i < k ? [hold(o.hue, o.grip)] : i > k && Math.abs(wrap(o.home - home)) >= OWN_COLOUR ? [hold(o.home, o.grip)] : [],
    );
    steps.push([{ home, hue: hue + past, amount, reach: REACH }, ...others]);
  });
  if (anchors.some((a) => a.weight)) {
    steps.push(
      anchors.flatMap(({ hue, weight, grip }) => {
        const amount = weight * grip;
        const own: Pull = { home: hue, hue, amount, reach: REACH, keep: grip };
        return amount > 0 ? [own, { hue, amount }] : [own];
      }),
    );
  }
  return steps;
}

function sendOf(anchors: readonly Anchor[]): Direction {
  const steps = stepsOf(anchors).map(resolve);
  return (direction) => {
    let [x, y] = direction;
    let length = 1;
    for (const step of steps) {
      [x, y] = place([x, y], step);
      const l = Math.hypot(x, y);
      if (l < 1e-9) return [0, 0];
      [x, y, length] = [x / l, y / l, length * l];
    }
    return [x * length, y * length];
  };
}

/** Where each direction goes. Turns made on turned colours can multiply, so a
 *  table steeper than SMOOTH has its changes softened round the circle until it
 *  isn't. It can't blur the photo: it is the same for every pixel of one hue. */
export function tableOf(all: readonly Anchor[]): Vec2[] {
  const send = sendOf(all.slice(0, MAX_ANCHORS).filter((a) => a.grip > 0));
  const fill = fillFor(send);
  const from = Array.from({ length: DIRECTIONS }, (_, i): Vec2 => [Math.cos(i * RAD), Math.sin(i * RAD)]);
  const table = from.map((u): Vec2 => {
    const [x, y] = send(u);
    const kept = 1 + fill * (1 - Math.min(1, Math.hypot(x, y)));
    return [kept * x, kept * y];
  });
  if (steepest(table) <= SMOOTH) return table;
  const change = table.map(([x, y], i): Vec2 => [x - from[i][0], y - from[i][1]]);
  let [lo, hi] = [0.5, 70];
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (steepest(softened(from, change, mid)) <= SMOOTH) hi = mid;
    else lo = mid;
  }
  return softened(from, change, hi);
}

function steepest(table: readonly Vec2[]): number {
  const step = 2 * Math.sin(RAD / 2);
  return table.reduce((most, p, i) => {
    const q = table[(i + 1) % DIRECTIONS];
    return Math.max(most, Math.hypot(q[0] - p[0], q[1] - p[1]) / step);
  }, 0);
}

function softened(from: readonly Vec2[], change: readonly Vec2[], degrees: number): Vec2[] {
  const wide = Math.min(DIRECTIONS / 2, Math.ceil(degrees * 2.5));
  const bell = Array.from({ length: wide + 1 }, (_, d) => Math.exp(-((d / degrees) ** 2)));
  const all = bell.reduce((sum, v, d) => sum + (d ? 2 * v : v), 0);
  return from.map((u, i): Vec2 => {
    let [x, y] = [change[i][0] * bell[0], change[i][1] * bell[0]];
    for (let d = 1; d <= wide; d++) {
      const p = change[(i + d) % DIRECTIONS];
      const q = change[(i - d + DIRECTIONS) % DIRECTIONS];
      x += bell[d] * (p[0] + q[0]);
      y += bell[d] * (p[1] + q[1]);
    }
    return [u[0] + x / all, u[1] + y / all];
  });
}
