// The colour circle. Its outline is the control: pulled out, the other colours
// gather to that hue; pushed in, the colour goes; slid round, it turns. The
// outline is vivid where the photo has the colour now. It takes a drag where
// the outline is, and what the hand doesn't touch stays put.

import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { APART, counting, gripped, letGo, MAX_ANCHORS, nudge, type Anchor } from "./anchors";
import { changeFor, type Change } from "./change";
import { anchorDetail, degrees, signed } from "./history";
import { hueBrightness, hueCss, hueName } from "./hues";
import { turn, wrap, RAD, type Vec2 } from "./oklab";
import { HALF_SIZE, outlineOf, placeAt, POINTS, pointOf, REST, SPAN, weightAt, type Outline } from "./outline";
import { BINS, vividness, type Amounts } from "./presence";
import { api, React } from "./rt";
import { SETTLE_MS, stopSettling } from "./settle";

/** How near a press takes hold of an anchor, in the drawing's units. */
const GRAB = 13;
/** How far an anchor moves for the hand's travel with Shift held, as core's
 *  sliders and wheels do. */
const FINE = 0.25;
/** A press that trembles less than this is still a click. */
const CLICK_SLOP = 3;
/** How long the wheel rests before its turns are one undo step. */
const WHEEL_REST_MS = 300;
const MARK = 12;
const WIDEST = 320;

/** The chosen anchor: one of the edit's, or by its hue one that was only put on
 *  the outline. That one changes nothing, so it isn't part of the edit until it,
 *  or any other, is moved. */
export type Chosen = { index: number } | { placed: number } | null;

interface RingProps {
  anchors: readonly Anchor[];
  /** The anchors as stored now. Keys and the wheel can outrun the drawing, so a
   *  step starts from these rather than from the last ones drawn. */
  live(): readonly Anchor[];
  /** The hues of the anchors put on the outline since the last gesture. */
  placed: readonly number[];
  onPlace(placed: readonly number[]): void;
  /** What the photo has of every hue before these anchors; null until measured. */
  had: Amounts | null;
  chosen: Chosen;
  onChoose(chosen: Chosen): void;
  /** Live, on every step of a gesture. */
  onChange(anchors: readonly Anchor[]): void;
  /** The gesture ended: one undo step. `from` is how the anchors counted until
   *  then, and `to` how they are stored. */
  onSettle(from: readonly Anchor[], to: readonly Anchor[]): void;
  onCommit(what: string, detail: string): void;
}

interface Drag {
  /** Every anchor as it was before any stepped aside, and the one in the hand. */
  anchors: Anchor[];
  index: number;
  at: Vec2;
  from: Vec2;
  last: Vec2;
  moved: boolean;
}

/** An anchor only put on the outline, as it would join the edit's. */
const placedAnchor = (hue: number, line: Outline): Anchor => ({ home: hue, hue, weight: weightAt(line, hue), grip: 0 });

/** The chosen anchor among the edit's, or as it would join them. */
export function chosenAnchor(anchors: readonly Anchor[], chosen: Chosen, line: Outline): Anchor | null {
  if (!chosen) return null;
  return "index" in chosen ? (anchors[chosen.index] ?? null) : placedAnchor(chosen.placed, line);
}

/** What choosing a hue chooses: the anchor that is there, or a place for a new
 *  one; null when the circle holds all it can. */
export function choiceAt(anchors: readonly Anchor[], placed: readonly number[], hue: number): Chosen {
  const near = (other: number) => Math.abs(wrap(other - hue)) < APART;
  const index = anchors.findIndex((a) => near(a.hue));
  if (index >= 0) return { index };
  const there = placed.find(near);
  if (there !== undefined) return { placed: there };
  return anchors.length + placed.length < MAX_ANCHORS ? { placed: turn(hue) } : null;
}

const pathOf = (points: readonly Vec2[]): string => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join("");

/** The outline as drawn: at once under the hand, and easing over when an anchor
 *  has been taken away or an undo changed it. */
function useRelaxed(line: Outline, inHand: () => boolean): Outline {
  const { useLayoutEffect, useRef, useState } = React;
  const [easing, setEasing] = useState<Outline | null>(null);
  const drawn = useRef(line);
  useLayoutEffect(() => {
    const from = drawn.current;
    const still = inHand() || from.every((v, i) => Math.abs(v - line[i]) * SPAN < 0.5) || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) {
      drawn.current = line;
      setEasing(null);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / SETTLE_MS);
      const e = 1 - (1 - t) ** 3;
      drawn.current = line.map((v, i) => from[i] + (v - from[i]) * e);
      setEasing(t < 1 ? drawn.current : null);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [line]);
  return easing ?? line;
}

export function Ring({ anchors, live, placed, onPlace, had, chosen, onChoose, onChange, onSettle, onCommit }: RingProps) {
  const { useEffect, useMemo, useRef, useState } = React;
  const { ColourMark, tokens, useResolvedTokens } = api.ui;
  const t = api.i18n.useT();
  const theme = useResolvedTokens();

  const key = JSON.stringify(anchors);
  const change: Change = changeFor(anchors);
  const line = useMemo(() => outlineOf(anchors), [key]);
  const vivid = useMemo(() => (had ? vividness(had, change) : null), [had, change]);
  const brightness = useMemo(() => hueBrightness(theme.surface1), [theme.surface1]);

  const drag = useRef<Drag | null>(null);
  /** The anchors the keys or the wheel left, until their undo step is made. */
  const stepping = useRef<string | null>(null);
  const shown = useRelaxed(line, () => drag.current !== null || stepping.current !== null);
  const [aimed, setAimed] = useState<number | null>(null);
  const [holding, setHolding] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);

  const now = chosenAnchor(anchors, chosen, shown);
  const latest = useRef({ chosen, placed });
  latest.current = { chosen, placed };
  const choose = (next: Chosen) => {
    latest.current.chosen = next;
    onChoose(next);
    if (next && "placed" in next && !latest.current.placed.includes(next.placed)) place([...latest.current.placed, next.placed]);
  };
  const place = (next: readonly number[]) => {
    latest.current.placed = next;
    onPlace(next);
  };

  /** The pointer in the drawing, from the middle. Both sides are in the page's
   *  own px, so Interface scale changes nothing. */
  const pointer = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = box.current!.getBoundingClientRect();
    const k = (2 * HALF_SIZE) / r.width;
    return [(e.clientX - r.left) * k - HALF_SIZE, (e.clientY - r.top) * k - HALF_SIZE];
  };
  const inside = ([x, y]: Vec2) => Math.hypot(x, y) < HALF_SIZE;
  const hueOfPoint = ([x, y]: Vec2) => turn(Math.atan2(y, x) / RAD);
  const anchorUnder = ([x, y]: Vec2): Chosen => {
    let best: { index: number; far: number } | null = null;
    for (const [index, a] of anchors.entries()) {
      const [p, q] = pointOf(a.hue, a.weight);
      const far = Math.hypot(x - p, y - q);
      if (far < GRAB && (!best || far < best.far)) best = { index, far };
    }
    return best && { index: best.index };
  };

  /** The stored anchors with the placed ones among them, and where the chosen one
   *  is: what a gesture works on. */
  const taken = (choice: NonNullable<Chosen>): { list: Anchor[]; index: number } => {
    const stored = live();
    const line = outlineOf(stored);
    const waiting = latest.current.placed;
    const list = [...stored, ...waiting.map((hue) => placedAnchor(hue, line))];
    return { list, index: "index" in choice ? choice.index : stored.length + waiting.indexOf(choice.placed) };
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const p = pointer(e);
    const choice = inside(p) ? (anchorUnder(p) ?? choiceAt(live(), latest.current.placed, hueOfPoint(p))) : null;
    stopSettling();
    choose(choice);
    if (!choice) return;
    const { list, index } = taken(choice);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { anchors: list, index, at: pointOf(list[index].hue, list[index].weight), from: p, last: p, moved: false };
    setHolding(true);
    setAimed(null);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = pointer(e);
    const d = drag.current;
    if (!d) {
      setAimed(inside(p) && !anchorUnder(p) ? hueOfPoint(p) : null);
      return;
    }
    if (!d.moved && Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) < CLICK_SLOP) return;
    const k = e.shiftKey ? FINE : 1;
    const [dx, dy] = [(p[0] - d.last[0]) * k, (p[1] - d.last[1]) * k];
    d.last = p;
    d.at = [d.at[0] + dx, d.at[1] + dy];
    const a = d.anchors[d.index];
    if (e.ctrlKey || e.metaKey) {
      // Weight only: the anchor stays on its own line from the middle.
      const [x, y] = [Math.cos(a.hue * RAD), Math.sin(a.hue * RAD)];
      const far = Math.max(0, d.at[0] * x + d.at[1] * y);
      d.at = [far * x, far * y];
    }
    const first = !d.moved;
    d.moved = true;
    d.anchors[d.index] = { ...a, ...placeAt(d.at, a.hue) };
    d.anchors = gripped(d.anchors, Math.hypot(dx, dy));
    onChange(counting(d.anchors, d.index));
    if (first) {
      place([]);
      choose({ index: d.index });
    }
  };

  const onPointerUp = () => {
    const d = drag.current;
    if (!d) return;
    if (d.moved) {
      const end = letGo(d.anchors, d.index);
      onSettle(counting(d.anchors, d.index), end.anchors);
      onChange(end.anchors);
      choose({ index: end.moving });
      onCommit("anchor", anchorDetail(end.anchors[end.moving]));
    }
    drag.current = null;
    setHolding(false);
  };

  const remove = (index: number) => {
    const list = live();
    const gone = list[index];
    if (!gone) return;
    onChange(list.filter((_, i) => i !== index));
    choose(null);
    onCommit("remove anchor", anchorDetail(gone));
  };

  const lift = (hue: number) => {
    place(latest.current.placed.filter((h) => h !== hue));
    choose(null);
  };

  const onDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    const p = pointer(e);
    const under = anchorUnder(p);
    if (under && "index" in under) return remove(under.index);
    const at = choiceAt(live(), latest.current.placed, hueOfPoint(p));
    if (inside(p) && at && "placed" in at && latest.current.placed.includes(at.placed)) lift(at.placed);
  };

  // ── Keys and the wheel ──
  const step = (weight: number, hue: number) => {
    const at = latest.current.chosen;
    if (!at || drag.current) return;
    const { list, index } = taken(at);
    if (!list[index]) return;
    const next = nudge(list, index, weight, hue);
    stepping.current = JSON.stringify(next);
    if (list.some((a) => a.grip < 1)) onSettle(next.map((a, i) => ({ ...a, grip: list[i].grip })), next);
    else stopSettling();
    onChange(next);
    place([]);
    choose({ index });
  };
  const commitSteps = () => {
    const left = stepping.current;
    stepping.current = null;
    const [stored, at] = [live(), latest.current.chosen];
    // Another photo may have opened, or an undo come, before the wheel's rest.
    if (left === null || JSON.stringify(stored) !== left) return;
    const a = at && "index" in at ? stored[at.index] : null;
    if (a) onCommit("anchor", anchorDetail(a));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = e.shiftKey ? 10 : 1;
    const by = { ArrowUp: [n, 0], ArrowDown: [-n, 0], ArrowRight: [0, n], ArrowLeft: [0, -n] }[e.key];
    const [list, at] = [live(), latest.current.chosen];
    if (by) {
      // Nothing chosen yet: the first press only chooses.
      if (at) step(by[0], by[1]);
      else choose(list.length ? { index: 0 } : { placed: 0 });
    } else if (e.key === "Enter" && list.length) {
      choose({ index: at && "index" in at ? (at.index + 1) % list.length : 0 });
    } else if ((e.key === "Delete" || e.key === "Backspace") && at) {
      if ("index" in at) remove(at.index);
      else lift(at.placed);
    } else return;
    e.preventDefault();
  };

  // React's own wheel listener is passive, so it couldn't keep the dock from
  // scrolling under the ring.
  const wheel = useRef({ step, commitSteps });
  wheel.current = { step, commitSteps };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let rest: ReturnType<typeof setTimeout> | null = null;
    const settle = () => {
      rest = null;
      wheel.current.commitSteps();
    };
    const onWheel = (e: WheelEvent) => {
      const by = e.deltaY || e.deltaX;
      if (!e.shiftKey || !by) return;
      e.preventDefault();
      wheel.current.step(-2 * Math.sign(by), 0);
      if (rest !== null) clearTimeout(rest);
      rest = setTimeout(settle, WHEEL_REST_MS);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (rest === null) return;
      clearTimeout(rest);
      settle();
    };
  }, []);

  const spot = (hue: number): Vec2 => pointOf(hue, weightAt(shown, hue));
  const outline = useMemo(() => Array.from({ length: POINTS }, (_, i) => pointOf((i * 360) / POINTS, shown[i])), [shown]);
  const percent = (v: number) => `${(100 * (v + HALF_SIZE)) / (2 * HALF_SIZE)}%`;
  const marks = [
    ...anchors.map((a, i) => ({ a, on: chosen !== null && "index" in chosen && chosen.index === i })),
    ...placed.map((hue) => ({ a: placedAnchor(hue, shown), on: chosen !== null && "placed" in chosen && chosen.placed === hue })),
  ];

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={t("Colour circle")}
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={now ? Math.round(now.weight * 100) : 0}
      aria-valuetext={now ? `${t(hueName(now.hue))}, ${t("hue {hue}° · weight {weight}", { hue: degrees(now.hue), weight: signed(now.weight) })}` : t("No anchor chosen")}
      data-keyboard-capture=""
      title={t("Drag the outline out to gather colours toward a hue, in to take it away, or round to turn it. Click it to put an anchor that keeps its colour while you move others. Ctrl keeps the hue, Shift moves finely, and a double-click removes an anchor.")}
      style={{ position: "relative", width: "100%", maxWidth: WIDEST, aspectRatio: "1", margin: "0 auto", borderRadius: "50%", touchAction: "none", userSelect: "none", cursor: api.cursors.resolve(holding ? "panning" : "pan") }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setAimed(null)}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
      onKeyUp={(e) => {
        if (e.key.startsWith("Arrow")) commitSteps();
      }}
      onBlur={commitSteps}
    >
      <svg viewBox={`${-HALF_SIZE} ${-HALF_SIZE} ${2 * HALF_SIZE} ${2 * HALF_SIZE}`} width="100%" height="100%" aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
        <path d={`${pathOf(outline)}Z`} fill={tokens.textPrimary} fillOpacity={0.07} />
        {marks.length > 0 && <circle r={REST} fill="none" stroke={tokens.surface4} />}
        {marks.map(({ a }, i) => {
          const [x, y] = pointOf(a.hue, a.weight);
          return <line key={i} x2={x} y2={y} stroke={tokens.textMuted} />;
        })}
        {outline.map((p, i) => {
          const next = outline[(i + 1) % POINTS];
          const hue = ((i + 0.5) * 360) / POINTS;
          return (
            <path
              key={i}
              d={pathOf([p, next])}
              stroke={hueCss(hue, brightness, vivid?.[Math.floor((hue * BINS) / 360)] ?? 0)}
              strokeWidth={3}
              strokeLinecap="round"
            />
          );
        })}
        {aimed !== null && !holding && <circle cx={spot(aimed)[0]} cy={spot(aimed)[1]} r={3.5} fill={tokens.textPrimary} stroke={tokens.surface1} strokeWidth={2} />}
      </svg>
      {marks.map(({ a, on }, i) => {
        const [x, y] = pointOf(a.hue, a.weight);
        return (
          <span
            key={i}
            data-anchor={on ? "chosen" : ""}
            style={{ position: "absolute", left: percent(x), top: percent(y), transform: "translate(-50%, -50%)", display: "flex", padding: 2, borderRadius: "50%", background: tokens.surface1, pointerEvents: "none" }}
          >
            <ColourMark colour={hueCss(a.hue, brightness, 1)} filled={on} size={MARK} />
          </span>
        );
      })}
    </div>
  );
}
