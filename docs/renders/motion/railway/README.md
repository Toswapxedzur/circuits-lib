# Railway tracks and stands

The [selected design](selected.png) combines **track A’s rectangular ties**, **B’s light concrete** and **stand A (single post)** from `6a18ee9`. Each tie keeps a constant 6 × 4 pixel section across its full 52 pixel length. The six ties sit on 12 pixel centres. The original comparisons below preserve the individual options.

Eight straight track designs and eight independently selectable stands. [Track sheet](tracks.png) · [Stand sheet](stands.png) · [All 64 pairings](pairs.png) · [Wheel alignment](fit.png) · [Moving wheelset](crossing.gif)

The comparison grid uses track letters across the top and stand letters down the left. All options use one texel per model pixel. The blue seats and feet follow the [structural colour assignment](../README.md). Wood, stone, concrete, rail clips and steel retain their material colours.

## Track profiles

| Letter | Treatment |
| --- | --- |
| A | Open oak sleepers with small dark spikes |
| B | Concrete sleepers with narrower centres and raised seats |
| C | Steel ladder with continuous strips under the rails |
| D | Closely spaced dark wooden sleepers and oxidised rail webs |
| E | Timber ties set into a shallow gravel bed |
| F | Concrete slab panels with individual dark rail pads |
| G | Separate concrete blocks linked by slender steel bars |
| H | Bridge track with longitudinal beams and two lower check rails |

The rail section follows the broad foot, narrow web and polished head in [British Steel's rail profiles](https://www.britishsteel.co.uk/what-we-do/rail/profile-selector-vignole/). [Vossloh's fastenings](https://www.vossloh.com/en/products/system-300) informed the seating pads and clips. [Concrete ties](https://www.voestalpine.com/nortrak/static/sites/nortrak/.downloads/Heavy-Haul-Concrete-Crosstie.pdf#page=1) and [Kato slab track](https://katousa.com/product/product-68/) informed the two concrete treatments B and F.

## Stands

A and B reuse [pillar A and foot F](../frame/selected.png) under a single or double post cap. C has a concrete hammerhead. D has a timber trestle with crossed braces. E leaves a clear passage under a steel portal. F uses a masonry arch. G places the upright to one side. H is a low cradle for track close to the board. The mounting surfaces of A–G sit 44 pixels above the stud tops. H sits 9 pixels above them.

The stand references include [Kato piers](https://www.katomodels.com/product/n/pier), [FHWA's hammerhead example](https://www.fhwa.dot.gov/bridge/nbis/pubs/nhi23027.pdf#page=91), [Alaska Railroad trestles](https://tile.loc.gov/storage-services/master/pnp/habshaer/ak/ak0600/ak0622/data/ak0622data.pdf#page=9), [Chicago's elevated steel supports](https://tile.loc.gov/storage-services/master/pnp/habshaer/il/il1000/il1026/data/il1026data.pdf#page=13) and [Newton Cap Railway Viaduct](https://historicengland.org.uk/listing/the-list/list-entry/1269762).

## Proposed dimensions and movement

- A section is 72 pixels long, or six stud pitches. The inside rail faces are 36 pixels apart, or three pitches. Each head is 3 pixels wide, giving 39 pixels between rail centres. These dimensions follow the selected [train wheel A, shaft A and hub H](../octagon/README.md).
- Both wheel flanges face inward. The 5-pixel tread straddles the head with one pixel to spare on each side. Hold-down clips lie outside or below the swept flange envelope.
- In the [rolling preview](crossing.gif), two sections of the selected track each sit on stand A. The wheelset travels across the seam at constant axle height. Distance along the track controls both position and rotation. The rolling radius is 12 pixels. As the visible octagons rotate, the corners enter the rail head by up to 0.99 pixels. The circular contact model keeps the axle level.
- This is a design prototype. The loop prescribes the travel distance. Force simulation, structural loading, latching and game integration remain separate.

## Regeneration and checks

Run `sh docs/renders/motion/railway/render.sh` from the checkout root with the installed display distribution and JDK 21. Append `still` for the comparison sheets and alignment view alone. Intermediate assets go under `display/build/railway`.

Edit `track.py` for rail and sleeper shapes, `stands.py` for mounts and crosspieces, and `trestle.py` and `viaduct.py` for braced and masonry structures. `models.py` checks texture dimensions, stud fit, part connectivity, section joins, flange clearance and both rail seats for all 64 combinations. It also checks that the selected track matches A’s geometry and has six full rectangular ties. `Railway.java` renders the comparisons and rotates the wheelset as a single assembly.
