# Colour Pull for Safelight

A [Safelight](https://github.com/anthonyreimche/SafeLight) extension that adds a
colour circle to Develop. Its outline is the control: there are no sliders and no
menus.

## What it does

- **Pull the outline out** at a hue and the photo's other colours gather to it.
  All the way out, nothing else is left.
- **Push it in** and that colour goes.
- **Slide it round** and the colour turns into the one you slide it to.

Each place you take hold of becomes an anchor, up to eight. The outline bulges or
dents only around its anchors, so it shows what you did and nothing else. It is
vivid where the photo has a colour now and faint where it doesn't.

A colour that changes hue also moves toward the brightness its new hue is fullest
at, so bright yellow pulled to red turns red rather than pink. Greys stay as they
are.

## Controls

| To | Do this |
|---|---|
| Make or move an anchor | Drag the outline |
| Keep a colour as it is, such as skin | Click it on the outline, or pick it with the eyedropper, then pull the others |
| Change only its weight | Hold **Ctrl** (**Cmd** on a Mac) while dragging, or **Shift+scroll** |
| Move it finely | Hold **Shift** while dragging |
| Choose a colour from the photo | Click the eyedropper, then the photo |
| Join two anchors | Let one go on the other |
| Remove an anchor | Double-click it, or press **Delete** |
| Use the keyboard | Arrow keys change weight and hue, by 10 with **Shift**; **Enter** goes to the next anchor |

Reset is in the panel's header menu. The panel can also be added to a mask, where
it changes only what the mask covers.

## Good to know

- On the way to one hue, the colours opposite it pass near grey. A smooth change
  can't avoid that.
- Red has less brightness to work with than yellow, so a bright yellow pulled
  fully to red keeps about two thirds of its fine detail. A pale yellow turns
  coral: a pastel stays a pastel in its new hue.

## Development

```
npm ci
npm run check      # types, build and tests
npm run test:gpu   # the real shader, in a Safelight checkout (SAFELIGHT_CORE)
```

`test/reference/trial.json` holds the answers of the design trial the maths was
approved in; the tests hold the port to them.

Licensed under the GPL, version 3 or later.
