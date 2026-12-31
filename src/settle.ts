// The end of a gesture. An anchor gets its say as the hand moves, so a short
// drag ends before it has all of it. The edit stores it whole at once, as every
// anchor at rest counts whole, and the live view alone eases over the last of
// the change, so nothing jumps under the hand.

import type { Anchor } from "./anchors";
import { anchorsPatch } from "./params";
import { api } from "./rt";

export const SETTLE_MS = 180;

let frame = 0;

/** Ends an easing early: the view draws the edit as stored. */
export function stopSettling(): void {
  if (!frame) return;
  cancelAnimationFrame(frame);
  frame = 0;
  api.develop.setViewValues(null, target);
}
let target: { maskId?: string } | undefined;

/** Eases the live view from how `from` counted to `to`, whose anchors all count
 *  whole. `maskId` names the mask they belong to, null for the photo's own. */
export function settle(from: readonly Anchor[], to: readonly Anchor[], maskId: string | null): void {
  stopSettling();
  const grips = to.map((a) => from.find((o) => o.home === a.home && o.hue === a.hue)?.grip ?? 1);
  if (grips.every((g) => g === 1) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  target = maskId === null ? undefined : { maskId };
  const start = performance.now();
  const step = () => {
    const t = Math.min(1, (performance.now() - start) / SETTLE_MS);
    if (t === 1) return stopSettling();
    const e = 1 - (1 - t) ** 3;
    api.develop.setViewValues(anchorsPatch(to.map((a, i) => ({ ...a, grip: grips[i] + (1 - grips[i]) * e }))), target);
    frame = requestAnimationFrame(step);
  };
  step();
}
