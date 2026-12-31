// The anchors in the photo's or a mask's params. Only they are stored; the
// stage's tables are worked out from them for every frame (stage.ts).

import { clampWeight, MAX_ANCHORS, type Anchor } from "./anchors";
import { turn } from "./oklab";

export const EXT_ID = "colour-pull";
export const STAGE_ID = `${EXT_ID}.pull`;
export const KEY = { count: `${STAGE_ID}.count`, anchors: `${STAGE_ID}.anchors` } as const;
export const ALL_KEYS: readonly string[] = Object.values(KEY);
/** Merged over a render's params, draws the photo without this extension. */
export const BYPASS: Readonly<Record<string, unknown>> = { [KEY.count]: 0 };
/** Numbers an anchor is stored as: home, hue, weight, grip. */
export const FIELDS = 4;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Anchors from stored values, leaving out any that don't read as one. */
export function anchorsFrom(count: unknown, values: unknown): Anchor[] {
  if (!finite(count) || !Array.isArray(values)) return [];
  const anchors: Anchor[] = [];
  for (let i = 0; i < Math.min(MAX_ANCHORS, Math.round(count)); i++) {
    const [home, hue, weight, grip]: unknown[] = values.slice(i * FIELDS, (i + 1) * FIELDS);
    if (!finite(home) || !finite(hue) || !finite(weight) || !finite(grip)) continue;
    anchors.push({ home: turn(home), hue: turn(hue), weight: clampWeight(weight), grip: Math.min(1, Math.max(0, grip)) });
  }
  return anchors;
}

export const readAnchors = (params: Readonly<Record<string, unknown>>): Anchor[] => anchorsFrom(params[KEY.count], params[KEY.anchors]);

/** What to store for a set of anchors. None clears the keys, so the photo is as
 *  it was before the first. */
export function anchorsPatch(anchors: readonly Anchor[]): Record<string, unknown> {
  if (!anchors.length) return { [KEY.count]: undefined, [KEY.anchors]: undefined };
  const values = new Array<number>(MAX_ANCHORS * FIELDS).fill(0);
  anchors.forEach((a, i) => [a.home, a.hue, a.weight, a.grip].forEach((v, k) => (values[i * FIELDS + k] = v)));
  return { [KEY.count]: anchors.length, [KEY.anchors]: values };
}
