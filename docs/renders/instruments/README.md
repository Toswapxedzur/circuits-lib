# Snap instruments

[Sensor selections](sensors.png) · [Voltmeter and ammeter pairs](meters.png) · [Digit on](digit.png) / [off](digit-off.png) · [Bar graph on](bars.png) / [off](bars-off.png)

## Selected sensors

The owner selected Series 02 photoresistor A with two simple downward leads, reed switch B and touch sensor B. The revised ceramic face omits the three-pixel silver markings. The two leads are thin upright sheets that land directly on the traces. B models reuse the [unchanged drawings](../sensors/simple/). The thermistor is deferred until temperature is available. None of the earlier thermistor designs was selected, so start fresh then.

## Instrument options

Each row in the analog sheet pairs the same case and scale in V and A. The azure board is a proposed colour. The printed scales, lettering and pointers use oriented planes, including the curved scale made of short straight strips. The covers are single transparent planes. Underlying readings are illustrative. Scale ranges and calibration remain open.

The white LED modules show the same examples in all eight cases. The digit reads 2 and the bar graph shows eight active cells. In the twin columns, read upward on the left first. For two rows, read left to right across the back row first. The lit preview adds a short glow around pixels that change from the dark state.

These are static artwork studies. The two-post display bases illustrate size and mounting. The electrical interface and control of individual segments remain open. Check clearance around the wider cases before integration. Dials and displays deeper than 12 units can occupy adjacent rows.

## Regenerate

Run `sh docs/renders/instruments/render.sh` from the repository root in a graphical macOS session with JDK 21 and Python 3. Prepare the display libraries once with `./gradlew --max-workers=3 :display:installDist` if needed. The hidden renderer writes these six sheets and a separate model and texture set under `display/build/instruments/assets`. Keep its textures with its models. The local atlas identifiers can repeat between preview sets.

Edit the analog faces in [meters.py](meters.py), the digit masks in [digit.py](digit.py), the bar graph cells in [bars.py](bars.py) and the photoresistor in [study.py](study.py). [Instruments.java](Instruments.java) contains cameras, layout and the preview glow.
