// The brightness that goes with a hue. A screen's fullest yellow is far
// brighter than its fullest red, so a yellow that turns red and keeps its
// brightness can only be pink. A colour that changes hue therefore moves toward
// the brightness its new hue is fullest at: yellow comes down on the way to
// red, red goes up on the way to yellow. Greys, colours an anchor holds and
// colours that only lose strength keep theirs.

import type { Anchor } from "./anchors";
import { toLab, unit, type Vec2, type Vec3 } from "./oklab";
import { MOST, NEAR } from "./pull";

/** The most two near colours may end up apart, colour and brightness together. */
const LIMIT = 2;
/** Below about this strength a colour is nearly grey, and its noise must not
 *  become grain. */
export const TOE = 0.02;
/** From about this strength on the shift stays level, or the stronger of two
 *  neighbours would fall further and the detail between them would go. MORE
 *  makes up for what that takes. */
export const LEVEL = 0.18;
const MORE = 1.15;
/** How far round the circle, in degrees, holding back at one hue is felt, and
 *  how often it is measured again. */
const EASED = 24;
const PASSES = 4;

interface EdgePoint {
  at: number;
  bright: number;
  strong: number;
}
type Waves = readonly Vec2[];

/** The edge of the screen's colours, round from Oklab's zero: how bright and
 *  how strong each hue is at its fullest. */
function screenEdge(): EdgePoint[] {
  const side = 600;
  const corners: ((t: number) => Vec3)[] = [
    (t) => [1, t, 0],
    (t) => [1 - t, 1, 0],
    (t) => [0, 1, t],
    (t) => [0, 1 - t, 1],
    (t) => [t, 0, 1],
    (t) => [1, 0, 1 - t],
  ];
  const points = corners.flatMap((corner) =>
    Array.from({ length: side }, (_, n): EdgePoint => {
      const [L, a, b] = toLab(...corner(n / side));
      return { at: (Math.atan2(b, a) + 2 * Math.PI) % (2 * Math.PI), bright: L, strong: Math.hypot(a, b) };
    }),
  );
  return points.sort((p, q) => p.at - q.at);
}

/** The edge as its first few waves round the circle, which have no corners. */
function waves(edge: readonly EdgePoint[], what: "bright" | "strong", count: number): Waves {
  return Array.from({ length: count + 1 }, (_, m): Vec2 => {
    let [p, q] = [0, 0];
    edge.forEach((e, i) => {
      const next = edge[(i + 1) % edge.length];
      const wide = (next.at - e.at + 2 * Math.PI) % (2 * Math.PI);
      p += (wide * (e[what] * Math.cos(m * e.at) + next[what] * Math.cos(m * next.at))) / 2;
      q += (wide * (e[what] * Math.sin(m * e.at) + next[what] * Math.sin(m * next.at))) / 2;
    });
    return [p / (m ? Math.PI : 2 * Math.PI), q / Math.PI];
  });
}

const edge = screenEdge();
const BRIGHT = waves(edge, "bright", 3);
const STRONG = waves(edge, "strong", 2);

function read(list: Waves, x: number, y: number): number {
  const t = Math.atan2(y, x);
  return list.reduce((sum, [p, q], m) => sum + p * Math.cos(m * t) + q * Math.sin(m * t), 0);
}

/** The most a small step in colour or brightness can grow, from how the map
 *  changes with strength (r) and round the circle (t); the third of each is
 *  brightness. The largest singular value, by power steps. */
function growth(r: Vec3, t: Vec3): number {
  const a = r[0] * r[0] + r[1] * r[1] + r[2] * r[2];
  const b = r[0] * t[0] + r[1] * t[1] + r[2] * t[2];
  const d = t[0] * t[0] + t[1] * t[1] + t[2] * t[2];
  let [p, q, s, n] = [1, 0.7, 0.9, 1];
  for (let i = 0; i < 14; i++) {
    const x = a * p + b * q + r[2] * s;
    const y = b * p + d * q + t[2] * s;
    const z = r[2] * p + t[2] * q + s;
    n = Math.hypot(x, y, z);
    [p, q, s] = [x / n, y / n, z / n];
  }
  return Math.sqrt(n);
}

/** How far each direction's brightness moves for a unit of strength, for a
 *  table of where the directions go. Wherever that would be too steep on top of
 *  what the colour does there, it holds back. */
export function lightOf(table: readonly Vec2[], anchors: readonly Anchor[]): number[] {
  const size = table.length;
  const step = (2 * Math.PI) / size;
  const pulls = anchors
    .filter((a) => a.weight * a.grip > 0)
    .map((a) => {
      const to = unit(a.hue);
      return { to, by: Math.min(MOST, a.weight * a.grip), bright: read(BRIGHT, to[0], to[1]) };
    });
  const wanted = table.map(([x, y], i) => {
    const [ux, uy] = [Math.cos(i * step), Math.sin(i * step)];
    const own = read(BRIGHT, ux, uy);
    const left = Math.min(1, Math.hypot(x, y));
    // A colour goes by its new hue as far as it has one. On its way past grey it
    // hasn't, and goes by how far it is pulled, or the one opposite an anchor
    // would change all at once at the end. Squared, because what hue is left
    // near grey turns about for no reason anyone can see.
    const trust = left * left;
    let [sum, bright, odds] = [0, 0, 0];
    for (const p of pulls) {
      const near = Math.exp(NEAR * (ux * p.to[0] + uy * p.to[1]));
      const weight = p.by * p.by * near;
      sum += weight;
      bright += weight * p.bright;
      odds += (p.by / (1 - p.by)) * near;
    }
    const pulled = sum ? (odds / (1 + odds)) * (bright / sum - own) : 0;
    const now = left < 1e-6 ? 0 : read(BRIGHT, x, y) - own;
    return (MORE * (trust * now + (1 - trust) * pulled)) / read(STRONG, ux, uy);
  });

  const reach = Math.round((EASED * size) / 360);
  const span = Array.from({ length: 2 * reach + 1 }, (_, k) => k - reach);
  const bell = span.map((d) => 1 + Math.cos((Math.PI * d) / (reach + 1)));
  const all = bell.reduce((sum, v) => sum + v, 0);
  // Holding back has a slope of its own, so measure again. Always only round the
  // spot that is too steep: taking it off everywhere makes the whole photo
  // flicker as such a spot comes and goes.
  let light = wanted;
  for (let pass = 0; pass < PASSES; pass++) {
    const can = allowed(table, light, step);
    if (Math.min(...can) === 1) break;
    const least = can.map((_, i) => Math.min(...span.map((d) => can[(i + d + size) % size])));
    light = light.map((v, i) => (v * span.reduce((sum, d, k) => sum + bell[k] * least[(i + d + size) % size], 0)) / all);
  }
  return light;
}

/** The share of its shift each direction can have and stay within LIMIT. */
function allowed(table: readonly Vec2[], light: readonly number[], step: number): number[] {
  const size = table.length;
  return light.map((v, i) => {
    const [p, q] = [table[i], table[(i + 1) % size]];
    const [dx, dy, dv] = [(q[0] - p[0]) / step, (q[1] - p[1]) / step, (light[(i + 1) % size] - v) / step];
    const fits = (k: number) => growth([p[0], p[1], v * k], [dx, dy, dv * k]) <= LIMIT;
    if (fits(1)) return 1;
    let [lo, hi] = [0, 1];
    for (let n = 0; n < 7; n++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  });
}

/** A colour's brightness after the shift. Bright colours come down by an
 *  amount, not by a share, so the detail in them stays; going up leaves white
 *  and black where they are. */
export function lit(L: number, strength: number, by: number): number {
  const g = (strength * strength) / (strength + TOE);
  const level = g / (1 + (g / LEVEL) ** 4) ** 0.25;
  const l = Math.min(1, Math.max(0, L));
  return L + by * level * (by < 0 ? l * (2 - l) : 4 * l * (1 - l));
}
