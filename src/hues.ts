// The outline's colours on the theme's own panel: every hue at one brightness,
// as near a middle one as still stands out from the panel, so the circle reads
// in a dark theme, a grey one and a light one.

import { decode, fromLab, unit } from "./oklab";

/** How strong a hue the photo has is drawn, and what is left of one it hasn't:
 *  enough to aim at. */
const STRONG = 0.13;
const FAINT = 0.25;
/** The contrast a thin line needs against what it lies on (WCAG's for graphics). */
const CONTRAST = 3;
const MIDDLE = 0.68;

const luminance = (rgb: readonly number[]): number => 0.2126 * decode(rgb[0]) + 0.7152 * decode(rgb[1]) + 0.0722 * decode(rgb[2]);

/** A resolved token, `rgb(94, 94, 94)` or a hex, as 0 to 1; a mid grey for
 *  anything else. */
export function parseColour(css: string): readonly number[] {
  const hex = /^#([0-9a-f]{6})/i.exec(css.trim());
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16) / 255);
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(css.trim());
  return rgb ? rgb.slice(1, 4).map((v) => Number(v) / 255) : [0.4, 0.4, 0.4];
}

/** The brightness (Oklab's) to draw every hue at on a panel of this colour. */
export function hueBrightness(panel: string): number {
  const ground = luminance(parseColour(panel));
  const least = (L: number) =>
    Math.min(
      ...Array.from({ length: 24 }, (_, i) => {
        const y = luminance(hueColour(i * 15, L, 1));
        return (Math.max(y, ground) + 0.05) / (Math.min(y, ground) + 0.05);
      }),
    );
  const steps = Array.from({ length: 24 }, (_, i) => 0.44 + i * 0.02).map((L) => ({ L, contrast: least(L) }));
  const enough = steps.filter((s) => s.contrast >= CONTRAST).sort((a, b) => Math.abs(a.L - MIDDLE) - Math.abs(b.L - MIDDLE));
  return (enough[0] ?? steps.sort((a, b) => b.contrast - a.contrast)[0]).L;
}

const hueColour = (hue: number, L: number, vivid: number) => {
  const [a, b] = unit(hue);
  const strength = STRONG * (FAINT + (1 - FAINT) * vivid);
  return fromLab([L, a * strength, b * strength]);
};

/** A hue as CSS: `vivid` 1 where the photo has the colour, 0 where it hasn't. */
export const hueCss = (hue: number, L: number, vivid: number): string =>
  `rgb(${hueColour(hue, L, vivid)
    .map((v) => Math.round(v * 255))
    .join(", ")})`;

const NAMES = [
  [15, "Red"],
  [55, "Orange"],
  [90, "Yellow"],
  [105, "Lime"],
  [140, "Green"],
  [195, "Cyan"],
  [250, "Blue"],
  [280, "Purple"],
  [330, "Magenta"],
  [360, "Red"],
] as const;
type HueName = (typeof NAMES)[number][1];
/** What a hue is called, from 0 to 360. */
export const hueName = (hue: number): HueName => (NAMES.find(([to]) => hue < to) ?? NAMES[0])[1];
