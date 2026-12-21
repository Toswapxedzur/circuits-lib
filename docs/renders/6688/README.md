# CircuitsLib · 6688

[Full series](picks/series.png) · [33 selected 6688 parts](picks/lineup.png) · [Selection PDF](picks/6688-picks.pdf) · [Original ten comparison sheets](6688.pdf)

## Selected parts and revisions

The [segmented fibre and adapter designs](../fibre/README.md) replace the fixed coil and sleeve pair in the current design study. The earlier comparison sheets below preserve the original 6688 artwork.

The owner chose **vibration switch B from round 3**, the black 11 × 3 × 3 capsule with silver end caps and angled leads. Its label is highlighted on both lineups. The series sheet includes the earlier sensor, instrument, generator and laser choices and both power states of lamp B and LED A. The sheets use different magnifications to keep small accessories readable.

[Updated microphone, fan and tilt switch](picks/changes.png) shows the three parts from above and near board height. The upright microphone sits directly on the board with nine openings in its top grille. The fan pairs housing C with plain white A blades. The tilt switch keeps A’s end contacts and B’s proportions inside an opaque black housing.

The [revised group](picks/revised.png) uses low-speed motor A, plain white fan, fluorescent rotor A without its outer hoop, spotlight B, a combined A/B tilt switch, an upright microphone, audio lead B with a transparent junction, wire #1 and FM radio C. The one-stud wire uses the end textures and hardware of wire #2 with the intervening pitch removed. The second wire beside it is for comparison.

[Profiles at the same scale](picks/profiles.png) show the 7 × 7 laser head next to the enlarged 11 × 11 spotlight. Both dimensions of the spotlight body and lens increased by two pixels from B.

[Optics, leads and accessories](picks/selected.png) retain A for the tree, holder, light guide, adapters, optical fiber, jumpers, metal wire, battery cover, magnet, maze probe and photodiode. Metal hooks, IR receiver and piezo sounder use B. Push button A already closes while held and springs open on release, so it covers the momentary key. The [shared cases and ratings](picks/shared.png) retain the single drawings from sheet 9. Unspecified families remain outside the current set.

[Vibration switch, third round](picks/vibration.png) uses the same 11 × 3 × 3 dimensions as the axial resistor. Each green strip carries the white contact and coil behind the capsule. A has a continuous black sleeve, B has silver end caps, C has two crimped seams and D uses flat folded contacts. A–C reuse the resistor’s angled leads.

These are design previews. Edit [the two lineup layouts](picks/lineup.py), [the selection](picks/draw.py), [revised geometry](picks/revisions.py) and [fan](fans.py). The previous low-profile switch studies are preserved at revision `f7631d3`. Run `sh docs/renders/6688/picks/render.sh` and then `python3 -B docs/renders/6688/picks/book.py` from the root with the prerequisites below. The original comparisons remain available.

## Original exploration

Choose a letter independently for each row. On sheet 9 only the radio has four options. The rest of that sheet shows one treatment per function or rating. Sheet 10 shows the storage case from the catalog header, then three examples of how matching parts look together. The tree plugs and holders are paired by letter.

## Drawings

| Sheet | What to compare | Editable artwork |
| --- | --- | --- |
| [01 · Motors and motion](motion.png) | Low-speed motor, two-blade multicolor fan, fluorescent rotor and car chassis. A keeps the motor closed, C shows the winding and D exposes the reduction gears. | [Motor](drive.py) · [Fans](fans.py) · [Chassis](vehicle.py) |
| [02 · Light and projection](projection.png) | Spotlight, star projector, projector dome and clear rod. The spotlight changes from a short drum to a hooded lamp, a wide light and an upward-facing head. | [Spotlight](drive.py) · [Projection](stars.py) |
| [03 · Stands and baseboard](supports.png) | Stand top, shaft, triangular base and baseboard. The four 10 × 7 grids keep the 12-unit pitch while varying the openings. | [Stand](stands.py) · [Grid](grid.py) |
| [04 · Fiber optics](optics.png) | Fiber-optic tree, tree holder, light guide and black/clear fiber adapter pair. The plumes have a narrow spray, flat fan, two tiers or three tufts. | [Fibers](optics.py) · [Adapters](fittings.py) |
| [05 · Cables and leads](leads.png) | Red/green jumpers, audio cable, metal wire and optical fiber. Compare the plug shapes, grip ribs, strain relief and cable routing. | [Leads](cables.py) |
| [06 · Small parts](fittings.png) | Snap #1, battery cover, metal hooks and magnet. The four lids use a smooth top, two ribs, slide rails or a hinge. | [Fittings](fittings.py) · [Accessories](accessories.py) |
| [07 · Switches and probe](switches.png) | Momentary leaf key, vibration switch, tilt switch and maze probe. The tilt mechanism is enclosed in A and D and visible in B and C. | [Springs](spring.py) · [Tilt switch](transducers.py) · [Probe](accessories.py) |
| [08 · Light and sound](sensors.png) | IR receiver, photodiode, microphone and piezo sounder. The receiver has a front eye, upward eye, metal shield or recessed slit. | [Sensors](transducers.py) · [Piezo](spring.py) |
| [09 · FM radio and shared designs](cases.png) | Four three-snap radios. Music, alarm, space-war sounds, recording and power amplifier share a five-snap shell. The multicolor LED shows all three dies. The 0.02 µF and 0.1 µF capacitors share a dipped body. | [Circuits](circuits.py) · [Capacitors](variants.py) |
| [10 · Storage and assemblies](pairings.png) | Storage case with end clips, twin latches, bridge handle or drawers. Assembled stand, tree in holder and rotor on motor reuse the matching drawings. | [Case and assemblies](pairings.py) |

## Catalog coverage

The owner's 6688 parts index has 75 entries. Excluding the three manuals leaves 72 physical entries. Sheets 1–9 cover 41 of them, with 33 rows of four and eight individual drawings. The 31 other entries use earlier artwork listed below. The storage case is an extra from the header photo. Its contents are miniature illustrations.

| Existing entries | Artwork |
| --- | --- |
| Solar panel, DC motor, 3 V battery holder, speaker, slide switch, PNP, NPN and variable resistor | [Selection](../selection/lineup.png) |
| Hand generator and laser module | [2 × 3 generator](../crank-laser/dynamo.png) · [Pivoting laser](../crank-laser/tilt.png) |
| Snap #2 through #7 | [Short](../collection/wires-2.png) · [Long](../collection/wires-5.png) |
| Red and green LEDs, 3 V and 6 V lamps | [LED A and lamp B](../selection/lights.png) |
| Touch pad, reed switch and photoresistor | [Selected sensors](../instruments/sensors.png) |
| 10, 100 and 470 µF | [Small A, medium B and large D](../collection/capacitors.png) |
| 100 Ω, 1 kΩ, 5.1 kΩ, 10 kΩ and 100 kΩ | [Resistor C](../collection/electronics.png) |

The earlier sheets show the shared shapes. Individual values and colour changes can reuse those shapes. The leaf key and fluorescent hoop have separate entries because their construction differs from the existing push button and propeller.

## Preview scope

Static concepts for selection. No runtime assets or electrical behavior change. The positions of the eight perimeter studs on the projector are inferred from the photo. Contacts, clearance during motion and the contents of the storage case are illustrative. The baseboard is a kit accessory study. The existing in-game grid stays unchanged.

The camera and magnification are fixed within each comparison row. Different rows use different magnifications. Axis-aligned surfaces use one texel per model unit. The radiating blades use oriented faces. The bent leads have a one-unit square section with flat colours. [Model helpers](model.py) reuse the BC3b strips, selected steel and socket texture. [Layout](Catalog.java) uses the project's renderer and an upper-left light.

With JDK 21 and the display distribution in place, run from the checkout root.

```sh
sh docs/renders/6688/render.sh
python3 -B docs/renders/6688/book.py
```

The second step uses ReportLab. For an individual sheet, pass its filename stem to the first command, such as `sh docs/renders/6688/render.sh motion`. Run a full set before binding the PDF. [Generation](generate.py) checks the sheet inventory and distinct constructions. The model helpers check face sizes and intersections between solid opaque boxes. Generated preview assets live under `display/build/6688/assets`.
