# Segmented optical fibre

[Eight clear designs](clear.png) · [Four widths and removable collimator](clear-widths.png) · [Clear adapters on devices](clear-devices.png) · [Moving connection](clear-bend.gif)

## Selected artwork · C

The owner selected **C · Ribbed grip** from the colourless comparison at `26ece75`. The cable has frosted faces, dark seams at the bends and no visible inner strand. The four width samples, removable collimator, device connections and moving laser example all use C.

The current A–H sheet compares one 3-pixel jacket on the same bend with a close-up of each plug. Each design supports widths of 1, 2, 3 and 4 pixels. The 5 × 5 tip seats 2 pixels into the shared adapter.

| Option | Plug | Jacket |
| --- | --- | --- |
| A | Plain sleeve | Broad, even face shading |
| B | Twin collars | A pale ring at each joint |
| **C** | **Ribbed grip** | Frosted faces and dark seams |
| D | Square flange | Subtle changes in reflection along the bends |
| E | Flat grip | Smooth frosted faces |
| F | Stepped boot | Alternating glints along one edge |
| G | Side rails | Short side marks at the joints |
| H | Top key | A white band every third link |

Highlights span a face or mark a joint. The cable, plugs, clips and collimator use only translucent greyscale texels. The devices retain their original colours. [clear.py](clear.py) draws the jackets, A–D plugs and adapter materials. [clear_tips.py](clear_tips.py) draws E–H. To regenerate these previews, run the following from the design checkout.

```sh
sh docs/renders/fibre/render.sh --clear
```

The existing renderer draws oriented faces in the opaque pass. The clear preview compiles an isolated copy under the build directory that draws the fibre faces in the blended pass. An integrated version would need equivalent support for transparent cable faces. These studies leave the game unchanged.

## Earlier colour studies

[Moving laser-to-lens connection](bend.gif) · [Widths and plug choices](leads.png) · [Fitted adapters](devices.png) · [Separated parts](exploded.png) · [Collimator detail](collimator.png)

This proposal replaces the fixed coil and black/clear adapter pair on the [earlier 6688 sheet](../6688/picks/selected.png). The collar, plug, flexible cable and device are separate models. A appears in the assembled examples for comparison. The letters on these earlier sheets apply only to the colour studies.

### Original jackets

The square jacket can be 1, 2, 3 or 4 model pixels wide. Each width accepts the four plug treatments shown at 3 pixels. A uses a white body with a cyan collar, B a dark boot, C a translucent sleeve and D an ivory grip. The nickel tip is always 5 × 5 pixels and seats 2 pixels into the socket. A change in jacket width has no implied effect on optical power or core diameter.

Each flexible link is four pixels long. The centreline bends at its joints, and consecutive spans meet at a shared cross section. The first and last spans point along their plug axes. The animation uses 20 spans, a 3-pixel jacket and a fixed laser. The 12-pixel [H lens](../square/README.md) turns through ±20° with its adapter. The red line indicates the outgoing centre ray. The reference sweep takes up slack without stretching the 80-pixel cable.

## Adapters

Input and output describe the light path relative to the fibre. The mechanical plug is the same at both ends. The cap clips around the device and carries a small optic centred on the cable. The optical connector adds no electrical terminals.

| Device | Optical role | Fit |
| --- | --- | --- |
| Laser | Input | A pair of short clips grip the green 7-pixel hood around the beam. |
| LED | Input | A top cap leaves the red sides of the 7-pixel lens visible. |
| Spotlight | Input | A wider frame fits the 11-pixel head and centres the pickup. |
| Lamp | Input | Longer jaws hold the 7-pixel lamp wall. |
| Photodiode | Output | A narrow receiver cap shields the 5-pixel detector. |
| Lens H | Output | A rear frame matches the outside of each tube in the seven glass sizes from 6 to 24 pixels. |
| Open beam | Output or input | A short removable collimating head plugs directly onto a free end. |

The [section diagram](collimator.png) shows the proposed optical principle for a matched, near-parallel beam. A focusing optic couples light into a fibre. In reverse, the collimator takes the spreading output and forms a nearly parallel beam. A clip on a broad lamp or LED collects only part of its light. Different sources can require different internal optics despite sharing a shell. The preview draws the packaging and centre ray. Optical efficiency, lens prescription, real fibre bend limits, torsion, gravity, dynamic collisions and electrical simulation remain outside this study.

## Shared prototype

[links.py](links.py) solves the segment positions for these poses. [ports.py](ports.py) and [tips.py](tips.py) hold the plug and adapter artwork. [studies.py](studies.py) assembles the original devices, generates the cable faces and checks fit. [Fibre.java](Fibre.java) renders the diagrams, isolated alternatives and 48-frame loop.

Both render modes require JDK 21 and the display distribution. To regenerate the earlier colour studies, run the following.

```sh
sh docs/renders/fibre/render.sh
```

The script stages earlier selected components in the build directory. It checks seated cap clearances against the six device models, the common tip and bore, both endpoint directions, segment lengths, sampled joint spacing and board clearance across the four jacket widths. The bend threshold of 35° is a preview constraint. Routing when a connection cannot reach still needs a game interaction design.
