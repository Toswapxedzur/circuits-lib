# Servo stands and removable optics

The [square optics revision](../square/README.md) replaces these earlier insert shapes, makes a mirror a glass setting and raises the tube pivot for the longer body. The pin layout below still applies.

[Motion preview](motion.gif) · [Panels](panels.png) · [Empty and fitted stands with pin map](swaps.png) · [Seven pairs of lens tubes](lenses.png)

This design study revises the [passive mirror and lens studies](../optics/README.md). The stand carries the electronics. Its removable insert has no terminals. A stand can be empty, keep its current pose and accept an insert of its own family and size.

## Independent position control

Two terminals would only cover the supply. Each axis also needs its own angle command under the proposed servo interface. Both axes use the same power and ground. Looking towards the front of the glass, read each row from left to right.

| Stand | Front row | Rear row | Movement |
| --- | --- | --- | --- |
| Horizontal panel | V+, H, GND | Empty | The foot turns the whole panel left and right. |
| Vertical panel | V+, V, GND | Empty | The supports stay fixed while the panel tilts up and down. |
| Dual-axis panel or tube | V+, GND | H, V | The foot turns both uprights. The insert tilts between them. |

Red marks V+, charcoal marks GND, teal marks H and amber marks V. The drawing uses terminal 0 for GND, 1 for V+, 2 for the single command or H on the dual model, and 3 for the second command V. The stand occupies a 2 × 3 snap footprint. Its optical centre is 11.5 model pixels above the bottom of the board, level with the existing laser.

The preview uses absolute target angles. A horizontal turn carries the local tilt axis with it. The loop sweeps ±54° horizontally and ±36° vertically to demonstrate independent movement. These are example poses. Electrical signal encoding, travel limits, power loss, neighbouring wires and the lighting simulation remain open for integration.

## Inserts and fit

- A flat stand takes a mirror or a plain glass panel. Change the four sample colours and opacities in [panels.json](panels.json) using #RRGGBB and a face opacity from 0 to 1. Edge shading follows the colour. Ordinary glass has no band setting or beam bending.
- A tube stand takes a convex or concave lens of the matching size. Both ends have glass. The tube hides the internal curve. The blue plus and red minus identify the two forms. The only lens choices are size and concavity.
- XXS, XS, S, M, L, XL and XXL have proposed glass widths of 6, 7, 8, 9, 10, 11 and 12 model pixels. The dimension is measured across the centre of the glass. The largest glass spans exactly one stud pitch. Its tube is 14 pixels wide and the two outer supports bring the full head to 16 pixels. All seven stands share a board footprint.

## Rebuild the artwork

Run from the design checkout with JDK 21 and the existing display distribution installed.

```sh
sh docs/renders/stands/render.sh
```

[holders.py](holders.py) draws the feet, uprights, clips and pin markings. [inserts.py](inserts.py) draws the panes and mirror. [tubes.py](tubes.py) draws the lens shells and both windows. [studies.py](studies.py) generates separate models for the support and insert, then assembles matching combinations under `display/build/stands`. [Stands.java](Stands.java) drives the preview transforms and renders the sheets and animation.

The generator checks contact positions, unique terminal IDs, matching families and widths, glass at both ends of each tube, neutral solid overlaps, pitch clearance above the crossbar and the rotating foot’s clearance from the studs. The renderer checks for clipping. These checks cover the art prototype. No production models or circuit behaviours are changed.
