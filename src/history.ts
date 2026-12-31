// Undo's names for what a hand did. They stay English, as they are saved with
// the edit.

import type { Anchor } from "./anchors";
import { hueName } from "./hues";

export const signed = (weight: number): string => {
  const n = Math.round(weight * 100);
  return n > 0 ? `+${n}` : String(n);
};
export const degrees = (hue: number): number => Math.round(hue) % 360;

export const anchorDetail = (a: Anchor): string => `${hueName(a.hue)} · hue ${degrees(a.hue)}° · weight ${signed(a.weight)}`;
