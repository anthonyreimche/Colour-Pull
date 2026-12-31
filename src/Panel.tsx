// The panel: the ring, an eyedropper in its corner, and the chosen anchor's
// numbers. It edits whatever useParamScope hands it: the photo's anchors in the
// dock, a mask's in the Masking panel's Adjust tab.

import { changeFor } from "./change";
import { degrees, signed } from "./history";
import { hueName } from "./hues";
import { hueOf, toLab } from "./oklab";
import { outlineOf } from "./outline";
import { anchorsPatch, readAnchors } from "./params";
import { carried, GREY, type Amounts } from "./presence";
import { choiceAt, chosenAnchor, Ring, type Chosen } from "./Ring";
import { api, React } from "./rt";
import type { CanvasPoint, PickDragTool } from "./safelight";
import { watchPhoto } from "./sampler";
import { settle, stopSettling } from "./settle";

function useAmounts(): Amounts | null {
  const { useEffect, useState } = React;
  const [had, setHad] = useState<Amounts | null>(null);
  useEffect(() => watchPhoto(setHad), []);
  return had;
}

/** The eyedropper: armed until it has taken one colour from the photo. */
function usePicker(take: (rgb: readonly [number, number, number]) => void): { picking: boolean; toggle(): void } {
  const { useEffect, useRef } = React;
  const tool = useRef<PickDragTool | null>(null);
  const held = api.develop.usePickDragHeld();
  const latest = useRef(take);
  latest.current = take;
  if (!held) tool.current = null;
  const drop = () => {
    if (tool.current) api.develop.setPickDrag(null);
    tool.current = null;
  };
  useEffect(() => drop, []);
  const pick = async (from: PickDragTool, point: CanvasPoint) => {
    const rgb = await api.develop.sampleView(point).catch(() => null);
    if (!rgb || tool.current !== from) return;
    drop();
    latest.current(rgb);
  };
  return {
    picking: held && tool.current !== null,
    toggle: () => {
      if (tool.current) return drop();
      const next: PickDragTool = { onPress: (point) => void pick(next, point) };
      tool.current = next;
      api.develop.setPickDrag(next);
    },
  };
}

export function ColourPullPanel() {
  const { useEffect, useMemo, useState } = React;
  const { Button, Row, Stack, Text, notify } = api.ui;
  const { PickerIcon } = api.components;
  const t = api.i18n.useT();
  const scope = api.develop.useParamScope();
  const photoId = api.stores.useDevelopStore((s) => s.photoId);
  const photoBag = api.stores.useDevelopStore((s) => s.paramBag);
  const inMask = scope.maskId !== null;
  const measured = useAmounts();
  const [chosen, setChosen] = useState<Chosen>(null);
  const [placed, setPlaced] = useState<readonly number[]>([]);
  useEffect(() => {
    setChosen(null);
    setPlaced([]);
    return stopSettling;
  }, [photoId, scope.maskId]);

  const live = () => readAnchors(scope.getParams());
  const anchors = live();
  // A mask's copy works on what the photo's own anchors left.
  const photoChange = inMask ? changeFor(readAnchors(photoBag)) : null;
  const had = useMemo(() => (measured && photoChange ? carried(measured, photoChange) : measured), [measured, photoChange]);

  const { picking, toggle } = usePicker((rgb) => {
    const [, a, b] = toLab(...rgb);
    if (Math.hypot(a, b) <= GREY) {
      notify({ message: t("That colour is too close to grey to have a hue."), tone: "info" });
      return;
    }
    const choice = choiceAt(live(), placed, hueOf(a, b));
    if (choice) {
      setChosen(choice);
      if ("placed" in choice && !placed.includes(choice.placed)) setPlaced([...placed, choice.placed]);
    } else notify({ message: t("The circle holds eight anchors. Double-click one to remove it."), tone: "info" });
  });

  const now = chosenAnchor(anchors, chosen, outlineOf(anchors));
  return (
    <Stack gap={6} style={inMask ? undefined : { padding: 12 }}>
      <div style={{ position: "relative" }}>
        <Ring
          // A gesture ends with the photo or the mask it began on.
          key={`${photoId} ${scope.maskId}`}
          anchors={anchors}
          live={live}
          placed={placed}
          onPlace={setPlaced}
          onSettle={(from, to) => settle(from, to, scope.maskId)}
          had={had}
          chosen={chosen}
          onChoose={setChosen}
          onChange={(next) => scope.setParams(anchorsPatch(next))}
          onCommit={(what, detail) => scope.commit(`Colour Pull ${what}`, { detail })}
        />
        <div style={{ position: "absolute", top: 0, right: 0 }}>
          <Button variant="ghost" size="sm" active={picking} aria-label={t("Picker")} title={t("Click a colour on the photo to choose it on the circle")} onClick={toggle}>
            <PickerIcon />
          </Button>
        </div>
      </div>
      <Row justify="space-between" style={{ minHeight: 18 }}>
        <Text tone="secondary">{now ? t(hueName(now.hue)) : ""}</Text>
        <Text>{now ? t("hue {hue}° · weight {weight}", { hue: degrees(now.hue), weight: signed(now.weight) }) : ""}</Text>
      </Row>
    </Stack>
  );
}
