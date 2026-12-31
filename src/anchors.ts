// The anchors: the edit itself, and what a hand can do to them. An anchor's
// weight is how far off the circle it is, the same out as in.

import { turn, wrap } from "./oklab";

export interface Anchor {
  /** The hue it was put on, for turning that colour along when it is moved round. */
  readonly home: number;
  readonly hue: number;
  /** 1, nothing else is left; 0, on the circle; -1, its colour is gone. */
  readonly weight: number;
  /** How much of a say it has, 0 to 1. Whole at rest. In a gesture that of a new
   *  one grows with the hand's travel, so it never comes in all at once, and one
   *  the hand passes over gives its up. */
  readonly grip: number;
}

export const MAX_ANCHORS = 8;
/** Nearer than this, in degrees, two anchors are one: a hue has one weight. */
export const APART = 12;
/** One the moving anchor passes over steps aside from this far off. */
const ASIDE = 18;
/** The hand's travel, in the drawing's units, over which a new anchor gets its say. */
const GRIP = 24;

export const clampWeight = (weight: number): number => Math.min(1, Math.max(-1, weight));
const between = (a: Anchor, b: Anchor): number => Math.abs(wrap(a.hue - b.hue));

/** The anchors as they count while `moving` is in the hand: any it passes over
 *  steps aside for it. */
export function counting(anchors: readonly Anchor[], moving: number): Anchor[] {
  return anchors.map((a, i) => {
    if (i === moving) return a;
    const near = Math.min(1, Math.max(0, (between(a, anchors[moving]) - APART) / (ASIDE - APART)));
    return near === 1 ? a : { ...a, grip: a.grip * near };
  });
}

/** Every anchor's say after the hand has travelled a little further. */
export const gripped = (anchors: readonly Anchor[], travel: number): Anchor[] =>
  anchors.map((a) => (a.grip === 1 ? a : { ...a, grip: Math.min(1, a.grip + travel / GRIP) }));

/** The anchors once the hand lets go: each counts whole, and one let go on
 *  another is one with it. */
export function letGo(anchors: readonly Anchor[], moving: number): { anchors: Anchor[]; moving: number } {
  const kept = anchors.filter((a, i) => i === moving || between(a, anchors[moving]) >= APART);
  return { anchors: kept.map((a) => (a.grip === 1 ? a : { ...a, grip: 1 })), moving: kept.indexOf(anchors[moving]) };
}

/** Moves an anchor by hundredths of weight and degrees of hue, as the keys and
 *  the wheel do. It stops at its neighbours, as a curve's points do. */
export function nudge(anchors: readonly Anchor[], index: number, weight: number, hue: number): Anchor[] {
  const a = anchors[index];
  const moved: Anchor = { ...a, weight: clampWeight(a.weight + weight / 100), hue: turn(a.hue + hue), grip: 1 };
  const blocked = hue !== 0 && anchors.some((o, i) => i !== index && between(o, moved) < APART && between(o, moved) < between(o, a));
  return anchors.map((o, i) => (i !== index ? { ...o, grip: 1 } : blocked ? { ...moved, hue: a.hue } : moved));
}
