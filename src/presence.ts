// How much of every hue the photo has, before the anchors and after them. The
// outline is vivid where the photo has the colour and faint where it hasn't.

import { readChange, type Change } from "./change";
import { hueOf, RAD, RED, toLab } from "./oklab";

export const BINS = 180;
const WIDE = 360 / BINS;
/** Weaker than this a pixel has no hue to speak of. */
export const GREY = 0.012;
/** Pixels looked at, at most. */
const LOOKED_AT = 50_000;

export type Amounts = Float32Array;

/** What an 8-bit sRGB image has of every hue, by strength. */
export function amountsIn(data: Uint8ClampedArray): Amounts {
  const had = new Float32Array(BINS);
  const pixels = data.length / 4;
  const skip = 4 * Math.max(1, Math.round(pixels / LOOKED_AT));
  for (let i = 0; i < data.length; i += skip) {
    const [, a, b] = toLab(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    const strength = Math.hypot(a, b);
    if (strength > GREY) had[Math.floor(hueOf(a, b) / WIDE) % BINS] += strength;
  }
  return had;
}

/** What is left of every hue after a change. */
export function carried(had: Amounts, change: Change): Amounts {
  const list = new Float32Array(BINS);
  for (let i = 0; i < BINS; i++) {
    if (!had[i]) continue;
    const [a, b] = readChange(change, ((i + 0.5) * WIDE + RED) * RAD);
    const at = hueOf(a, b) / WIDE - 0.5;
    const k = Math.floor(at);
    const amount = had[i] * Math.hypot(a, b);
    list[(k + BINS) % BINS] += amount * (1 - at + k);
    list[(k + 1 + BINS) % BINS] += amount * (at - k);
  }
  return list;
}

export function softened(list: Amounts): Amounts {
  const by = 6;
  const wide = Math.ceil(by * 2.6);
  return list.map((_, i) => {
    let [sum, all] = [0, 0];
    for (let d = -wide; d <= wide; d++) {
      const g = Math.exp(-((d / by) ** 2));
      sum += g * list[(i + d + 2 * BINS) % BINS];
      all += g;
    }
    return sum / all;
  });
}

/** How vivid each hue is drawn, 0 to 1, against the most the untouched photo has
 *  of any. */
export function vividness(had: Amounts, change: Change): number[] {
  const full = Math.max(...softened(had));
  if (!full) return new Array<number>(BINS).fill(0);
  return Array.from(softened(carried(had, change)), (v) => {
    const x = Math.min(1, Math.sqrt(v / full) / 0.55);
    return x * x * (3 - 2 * x);
  });
}
