# Shaft-driven rotating platform

[Eight deck options](options.png) · [Underside and cutaway](connection.png) · [Insertion and movement](drive.gif)

The owner chose a square drive for both servos. Structural sockets hold posts fixed. This platform is a candidate replacement for the [mechanical turntable](../mechanics/turntable.py). The rail turntable remains separate. No new design has been selected for integration.

## How it connects

The blue frame seats on four separate [A pillars](../frame/README.md). Four 6 × 6 square sockets take the top 4 px of those posts. Their centres span 24 px on each axis on the 3 × 3 grid. A bearing carries the upper board on the frame. Only the orange hub, upper bearing plate, deck and its load follow the shaft.

Align the flats of [shaft A](../octagon/README.md) with the orange opening underneath. Slide the shaft up 8 model pixels into the 4 × 4 socket until the end reaches the steel shoulder. The four flat sides transmit torque. The 8 × 8 outer sleeve sweeps a diameter of about 11.31 px in the 12 px fixed opening. The shaft stays aligned with a drive beneath the platform. With the pictured 48 px shaft, allow 40 px below the socket. A lower board in that space needs a hole. The animation leaves the motor, lower board and four feet out of view.

E shows the fit for every variant. The section follows the shaft during rotation, keeping its square faces aligned with the view. The right panel shows a 4 × 2 board on the four studs, turning 90 degrees and returning before the shaft withdraws. The board has four illustrated underside recesses. The prescribed motion assumes a retained bearing and shaft. Retention hardware, loading, forces, motor fit and simulation behavior remain open.

| Deck | Studs | Layout |
| --- | ---: | --- |
| A | 9 | Full 3 × 3 grid |
| B | 4 | Two ends of a rectangular bridge |
| C | 5 | Centre and four arms |
| D | 4 | Octagonal plate with a 2 × 2 grid |
| E | 4 | Compact 2 × 2 square |
| F | 6 | Three parallel strips |
| G | 4 | Outermost corners of the 3 × 3 grid |
| H | 4 | Four cardinal points around the exposed bearing plate |

## Editable sources

From the design checkout, with JDK 21 and the installed display libraries, run `sh docs/renders/motion/platform/render.sh`. Add `still` to skip the animation. [Platform geometry](platforms.py), [bridges](bridges.py), [octagonal decks](discs.py) and the [renderer](Platform.java) generate the comparisons without modifying game assets. Models and atlas export to `display/build/platform`. The checks cover the 3 × 3 and 5 × 5 fixed frame spans, eight distinct decks, attachment grids, clearances, socket contact and the illustrated load.

The [VEX turntable bearing](https://www.vexrobotics.com/276-5652.html) informed the separate load support. The [square drive and locking bar](https://kb.vex.com/hc/en-us/articles/360035591372-Using-V5-Shafts) informed the shaft interface. Dimensions are CircuitsLib design choices.
