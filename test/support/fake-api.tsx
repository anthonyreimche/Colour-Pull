// A stand-in Safelight API over real React and zustand, with only what this
// extension uses: reading any other member throws and names it. The photo's edit
// is a param bag in a store, so the panel re-renders when it changes, and
// getParams reads it as it is now, as the host's does.

import * as React from "react";
import { create } from "zustand";
import type { ButtonProps, ColourMarkProps, PanelContribution, ParamScope, PickDragTool, ProcessingStageContribution, RowProps, SafelightAPI, StackProps, TextProps } from "../../src/safelight";

type Bag = Record<string, unknown>;

function strict<T extends object>(members: T, path: string): T {
  return new Proxy(members, {
    get(target, key) {
      if (key in target || typeof key === "symbol") return Reflect.get(target, key);
      throw new Error(`the fake API has no ${path}.${key}`);
    },
  });
}

const fill = (text: string, values?: Readonly<Record<string, string | number>>) =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

const e = React.createElement;
const tokens = Object.fromEntries(["surface1", "surface4", "textPrimary", "textMuted"].map((k) => [k, `var(--${k})`]));

export interface Rig {
  api: SafelightAPI;
  panels: PanelContribution[];
  stages: ProcessingStageContribution[];
  unregistered: string[];
  /** The photo's bag, or the mask's while one is set. */
  bag(): Bag;
  steps: { label: string; detail?: string }[];
  /** Replaces the photo's bag from outside the panel, as an undo would. */
  replace(bag: Bag): void;
  setMask(id: string | null): void;
  maskBag(): Bag;
  open(photoId: string): void;
  pickDrag(): PickDragTool | null;
  releasePickDrag(): void;
  /** What sampleView answers. */
  sample(rgb: readonly [number, number, number] | null): void;
  notices: string[];
  /** Every setViewValues call, in order. */
  viewValues: { values: Bag | null; maskId?: string }[];
  captures: { paramBag?: Bag }[];
  asked: Set<string>;
}

export function fakeApi(initial: Bag = {}, messages: Record<string, string> = {}): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>) => {
    asked.add(key);
    return fill(messages[key] ?? key, values);
  };
  const develop = create<{ photoId: string; params: object; previewParams: null; paramBag: Bag; histogram: object }>()(() => ({
    photoId: "one",
    params: {},
    previewParams: null,
    paramBag: { ...initial },
    histogram: {},
  }));
  const mask = create<{ id: string | null; bag: Bag }>()(() => ({ id: null, bag: {} }));
  const pick = create<{ held: PickDragTool | null }>()(() => ({ held: null }));
  const steps: Rig["steps"] = [];
  const panels: PanelContribution[] = [];
  const stages: ProcessingStageContribution[] = [];
  const unregistered: string[] = [];
  const notices: string[] = [];
  const viewValues: Rig["viewValues"] = [];
  const captures: Rig["captures"] = [];
  let sampled: readonly [number, number, number] | null = null;

  const merged = (bag: Bag, patch: Bag) => Object.fromEntries(Object.entries({ ...bag, ...patch }).filter(([, v]) => v !== undefined));
  const setPhoto = (patch: Bag) => develop.setState((s) => ({ paramBag: merged(s.paramBag, patch) }));
  const commitEdit = async (label: string, options?: { detail?: string }) => void steps.push({ label, detail: options?.detail });
  const store = Object.assign(<T,>(select: (s: object) => T) => develop((s) => select({ ...s, setDynParams: setPhoto, commitEdit })), {
    getState: () => ({ ...develop.getState(), setDynParams: setPhoto, commitEdit }),
    subscribe: develop.subscribe,
  });

  function useParamScope(): ParamScope {
    const id = mask((s) => s.id);
    develop((s) => s.paramBag);
    mask((s) => s.bag);
    const bag = () => (id === null ? develop.getState().paramBag : mask.getState().bag);
    return {
      maskId: id,
      getParam: (key) => bag()[key],
      getParams: bag,
      setParams: (patch) => (id === null ? setPhoto(patch) : mask.setState((s) => ({ bag: merged(s.bag, patch) }))),
      commit: (label, options) => void steps.push({ label, detail: options?.detail }),
    };
  }

  const members = {
    react: React,
    registerPanel: (p: PanelContribution) => void panels.push(p),
    registerProcessingStage: (s: ProcessingStageContribution) => void stages.push(s),
    unregisterProcessingStage: (id: string) => void unregistered.push(id),
    stores: strict({ useDevelopStore: store }, "stores"),
    cursors: strict({ resolve: (token: string) => token }, "cursors"),
    components: strict({ PickerIcon: () => e("i") }, "components"),
    i18n: strict({ useT: () => t }, "i18n"),
    develop: strict(
      {
        useParamScope,
        setPickDrag: (tool: PickDragTool | null) => pick.setState({ held: tool }),
        usePickDragHeld: () => pick((s) => s.held !== null),
        sampleView: async () => sampled,
        setViewValues: (values: Bag | null, options?: { maskId?: string }) => void viewValues.push({ values, ...options }),
        captureFrame: async (_params: object, options: { paramBag?: Bag }) => {
          captures.push(options);
          return { width: 1, height: 1, close() {} };
        },
      },
      "develop",
    ),
    ui: strict(
      {
        tokens: strict(tokens, "ui.tokens"),
        useResolvedTokens: () => ({ surface1: "rgb(94, 94, 94)" }),
        notify: (n: { message: string }) => void notices.push(n.message),
        Button: ({ active, variant: _v, size: _s, ...rest }: ButtonProps) => e("button", { ...rest, "aria-pressed": active }),
        ColourMark: ({ colour, filled }: ColourMarkProps) => e("b", { "data-colour": colour, "data-filled": String(filled === true) }),
        Row: ({ children }: RowProps) => e("div", null, children),
        Stack: ({ children }: StackProps) => e("div", null, children),
        Text: ({ children }: TextProps) => e("span", { "data-text": "" }, children),
      },
      "ui",
    ),
  };

  return {
    api: strict(members, "api") as unknown as SafelightAPI,
    panels,
    stages,
    unregistered,
    bag: () => develop.getState().paramBag,
    maskBag: () => mask.getState().bag,
    steps,
    replace: (bag) => develop.setState({ paramBag: { ...bag } }),
    setMask: (id) => mask.setState({ id }),
    open: (photoId) => develop.setState({ photoId, paramBag: {} }),
    pickDrag: () => pick.getState().held,
    releasePickDrag: () => pick.setState({ held: null }),
    sample: (rgb) => void (sampled = rgb),
    notices,
    viewValues,
    captures,
    asked,
  };
}
