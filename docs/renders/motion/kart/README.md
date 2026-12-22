# Snap-board kart

[Three picks](selected.png) · [Steering loop](motion.gif) · [Still at full input](assembly.png) · [Original steering assembly](../steering/README.md)

I chose **B / A / E** for a passive kart. These are design recommendations. Integration is pending owner approval.

| Eight options | Pick | Reason | Editable art |
| --- | --- | --- | --- |
| [Driver seats](seat.png) | B · Open back | A short ivory pad picks up the two-spoke wheel. The rectangular opening keeps the studs behind the seat visible. | [seat.py](seat.py) |
| [Front bumpers](bumper.png) | A · End caps | A single straight bar follows the flat tie rods. Two dark ends mark the corners without hiding the steering. | [bumper.py](bumper.py) |
| [Rear wheel mounts](carrier.png) | E · Narrow neck | A short silver bridge repeats the narrow arm of front knuckle F. Two bolts echo hub H. | [carrier.py](carrier.py) |

## Assembly

A 7 × 13 board carries the [B/G/F steering set](../steering/selected.png) from `26f3626` and four copies of road wheel B with hub H. The orange mechanical strips sit under the column, the front pivots and the fixed rear mounts. Blue structural mounts carry the bumper and seat. All 17 underside sockets land on separate studs. No electrical terminals are needed.

The front pivots sit 96 model pixels apart. The wheelbase is also 96 px. The independent rear stubs have a 4 × 4 section through a 6 × 6 opening so the shaft corners clear the walls as they turn. The fixed rear brackets have no steering pins. The preview shows the column moving through ±22° on a stationary board. Wheel spin, ground contact, propulsion and driving dynamics are outside this study.

## References

- The [Tillett T11](https://tillett.co.uk/t11/) and [moulded low-back seat](https://monsterscooterparts.com/products/low-back-seat-for-go-karts-drift-trikes-e41-0074-x01) informed the seat pan, sides and openings.
- [Motorsport UK](https://www.motorsportuk.org/wp-content/uploads/2020/07/motorsport-uk-yearbook-2020.pdf#page=382), [RiMO](https://www.rimo-germany.com/uploads/2/6/0/8/26082447/rimo_imagebroschuere_2017_web_2.pdf#page=64) and [KG](https://www.kgkarting.it/wp-content/uploads/2025/01/CATALOGO-KG-2025-1.pdf#page=10) informed the bumper rails, rubber returns and lower lip.
- [Trojan's hub and stub assembly](https://trojan.co.nz/filescust11/SHOP/FittingInstructions/FI17%20-%20NON%20BRAKED%20HUB%20STUB%20KIT%20SET%20ASSEMBLY%20INSTRUCTIONS.pdf#page=1) and [REV bearing blocks](https://www.revrobotics.com/15mm-Pillow-Blocks/) informed the short axle and bearing housing. Here each wheel and its square stub turn together inside the bracket.

## Regenerate

Run `sh docs/renders/motion/kart/render.sh` from the design checkout with JDK 21 and the installed display distribution. Add `still` to skip the GIF. [kart.py](kart.py) checks eight distinct models per part, the rear axle clearance, the socket layout, both 68 and 80 px bumper widths and a 441-position steering sweep. The comparison uses one width throughout. [Kart.java](Kart.java) sets the three picks and reuses the front steering transforms for the 40-frame loop. Intermediate models and poses live under `display/build/kart`.
