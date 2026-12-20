# Snap instruments

[Sensor selections](sensors.png) · [Voltmeter and ammeter pairs](meters.png) · [Digit on](digit.png) / [off](digit-off.png) · [Bar graph on](bars.png) / [off](bars-off.png)

## Large digit · 3 × 3

[Lit and unlit views with all ten digits](large-digit.png) · [Editable artwork](large_digit.py)

Seven matching stud and socket pairs sit on a 33 × 33 white board at the standard 12-pixel pitch. The centre and bottom-centre positions have no hardware. The 15 × 23 case extends into that open space and holds an 11 × 19 cyan numeral. The nearest stud edges have three pixels of clearance, enough for the end of a nine-pixel-wide jumper approaching from outside the display.

The following wiring is a proposal for a built-in binary-coded decimal decoder. The artwork leaves the contacts unlabelled. Read the grid from above with the digit upright.

| Left | Middle | Right |
| --- | --- | --- |
| Power | Enable | Ground |
| 8 | Display | 4 |
| 2 | No terminal | 1 |

With power and enable active, add the values of the active side inputs to choose a digit. For example, 4 and 2 together light 6. Show a blank face for 10–15, disabled or unpowered. This design study includes the ten numeral masks and the blank state. The decoder and electrical behaviour are still proposals.

## Retained two-terminal study · Compact digit D

[Two lead layouts and digits 0–9](small-digit.png) · [Editable artwork](small_digit.py)

The [original D](digit.png) has a 9 × 13 case with folded pins. Both revisions use the same 5 × 7 case set directly on the nine-pixel-wide white board. This leaves one pixel of board at the front and back. The cyan numeral occupies 3 × 5 pixels. Adjacent segments share their corner pixels so the uprights stay continuous on digits such as 1 and 0.

D1 lays all six leads flat. The outer four angle toward the board corners and the middle pair line up with the stud traces. D2 tests the angle in side view, with each lead descending directly from the top edge to the board. Each lead is one 1 × 4 sheet. The flat preview lifts the metal print by 1/64 unit to keep it visible on the board surface.

Run `sh docs/renders/instruments/render.sh digit` for the digit sheets and sensor selections. Neither lead layout specifies a pinout.

## Selected sensors

The owner selected Series 02 photoresistor A with two simple downward leads, reed switch B and touch sensor B. The revised ceramic face omits the three-pixel silver markings. The two leads are thin upright sheets that land directly on the traces. B models reuse the [unchanged drawings](../sensors/simple/). The thermistor is deferred until temperature is available. None of the earlier thermistor designs was selected, so start fresh then.

## Instrument options

Each row in the analog sheet pairs the same case and scale in V and A. The azure board is a proposed colour. The printed scales, lettering and pointers use oriented planes, including the curved scale made of short straight strips. The covers are single transparent planes. Underlying readings are illustrative. Scale ranges and calibration remain open.

The white LED modules show the same examples in all eight cases. The digit reads 2 and the bar graph shows eight active cells. In the twin columns, read upward on the left first. For two rows, read left to right across the back row first. The lit preview adds a short glow around pixels that change from the dark state.

These are static artwork studies. The two-post display bases illustrate size and mounting. The electrical interface and control of individual segments remain open. Check clearance around the wider cases before integration. Dials and displays deeper than 12 units can occupy adjacent rows.

## Regenerate

Run `sh docs/renders/instruments/render.sh` from the repository root in a graphical macOS session with JDK 21 and Python 3. Prepare the display libraries once with `./gradlew --max-workers=3 :display:installDist` if needed. The hidden renderer writes these eight sheets and a separate model and texture set under `display/build/instruments/assets`. Keep its textures with its models. The local atlas identifiers can repeat between preview sets.

Edit the analog faces in [meters.py](meters.py), the digit masks in [digit.py](digit.py), the bar graph cells in [bars.py](bars.py) and the photoresistor in [study.py](study.py). [Instruments.java](Instruments.java) contains cameras, layout and the preview glow.
