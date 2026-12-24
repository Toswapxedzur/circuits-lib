# Environmental sensors and servos

Use the [current connection kit](../../interfaces/README.md) for stud locations, control assignments and pillar supports. The original comparison drawings below preserve earlier designs.

The owner selected **light colour A, optical distance A, wind speed F, air pressure A, compact servo B and heavy-duty servo F** from `828fb98`. [View the selected set](selected.png) · [Watch the wind rotor and both servo arms](selected.gif)

The colour receiver faces up. The rangefinder and wind rotor face forward. Pressure A uses the metal lid with a central vent. The owner found the compact servo variants visually similar and chose B. The white nylon twin link identifies the compact unit and the gold twin arm identifies the larger one.

The original comparisons retain eight options per part. All 48 use the same 3 × 2 board footprint and preview scale. Teal marks sensors and orange marks mechanisms, following the [mount colours](../README.md). The larger wind rotors need free space around the board.

| Part | What changes | Editable drawing |
| --- | --- | --- |
| 1 · [Light colour](colour.png) | B, E and F face forward. The others look up. C and H show a filter array. D shields the window from side light. | [colour.py](colour.py) |
| 2 · [Optical distance](rangefinder.png) | B, F and H look up. The others look forward. The larger blue window collects the return. The small red window marks the emitter. | [rangefinder.py](rangefinder.py) |
| 3 · [Wind speed](wind.png) · [Rotation](anemometers.gif) | A–D have open cups on a vertical spindle. B has one red cup for counting turns. E, F and H face forward. G measures vertical flow. H has a fixed guard. | [wind.py](wind.py) |
| 4 · [Air pressure](pressure.png) | A, C and E use a small lid vent. G has a screen. B and F have tall inlets, D faces forward and H has a short metal inlet. | [pressure.py](pressure.py) |
| 5 · [Compact servo](compact.png) | The blue case carries a light nylon arm. The holes and slot go through the arm. B retains the earlier twin link. | [compact.py](compact.py) |
| 6 · [Heavy-duty servo](torque.png) | The larger gearbox carries a metal arm. C has a 4 × 4 drive socket for the [selected square shaft](../octagon/README.md). F keeps the earlier gold twin arm on a wider case. | [torque.py](torque.py) |

[Watch both servo sizes turn](servos.gif). The two sizes extend the [earlier B and F selections](../../expansion/README.md). The two case sizes are selected. Exact torque ratings remain open. Each output shaft turns with its arm through a quarter turn and back. The arm moves above the case and the three contacts stay fixed. A linked rod, load and travel stops would need separate clearance checks.

## Proposed connections

Viewed as drawn, the front row runs left to right. The RGB receiver senses incoming light. The coloured marks identify its filters and stay the same under different illumination.

| Part | Rear row | Front row |
| --- | --- | --- |
| Light colour | Supply, ground | Red output, green output, blue output |
| Distance, wind, pressure | Empty | Supply, reading, ground |
| Both servos | Empty | Supply, angle command, ground |

The snaps show the proposed connections for a game module with independent scalar signals. The comparison models contain artwork only. Sensor response, wind and pressure fields, supply limits, servo torque and game integration remain open. The motion previews prescribe angles for inspection.

## Physical references

- [Adafruit TCS34725](https://learn.adafruit.com/adafruit-color-sensors) informed the dark optical window and the red, green, blue and clear cells. The filter marks are enlarged for legibility. The clear channel stays internal.
- [ST VL53L1X, figure 18](https://www.st.com/resource/en/datasheet/vl53l1x.pdf#page=23) and [Benewake TFmini Plus](https://ai.benewake.com/en/resources/technical-documents/tfmini-plus-user-manual/) informed the separate optical apertures and the enclosed ranging heads.
- [Robinson anemometer](https://collections.whipplemuseum.cam.ac.uk/objects/12294/) and [classroom cup meter](https://www.haines.com.au/anemometer.html) informed the tangential cups. [Gill propeller](https://www.youngusa.com/product/gill-propeller-anemometer/) and [Testo vane meter](https://www.testo.com/en-UK/products/flow-measurement/vane-anemometers/testo-417-0563-0417/p/0563-0417) informed the angled blades and fixed rim.
- [Bosch BMP390, section 7.6](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmp390-ds002.pdf#page=52) informed the metal cap and exposed vent. [Honeywell ABP](https://automation.honeywell.com/content/dam/honeywell-edam/sps/common/en-us/industries/healthcare-and-life-sciences/medical-equipment/documents/sps-medical-abp-series.pdf#page=5) informed the axial and side ports.
- [SG90 micro servo](https://ozeki.hu/attachments/589/SG90MicroServo_datasheet.pdf) and [horn set](https://www.himodel.com/radios/Servo_Horn_Set_for_Towerpro_SG90.html) informed the blue case, ears and nylon links. [Hitec HS-645MG](https://www.hiteccs.com/actuators/product-details/HS-645MG) and [Hitec servo accessories](https://www.multiplex-rc.de/userdata/files/MPX-Industriekatalog-2025--V03-Seiten-150-WEB72-EN.pdf#page=147) informed the larger gear housing, offset shaft and linkage choices.

## Regeneration

From the design checkout with JDK 21 and the display distribution installed, run `sh docs/renders/motion/field/render.sh`. Append `still` to skip all animations. The intermediate models and atlas are in `display/build/field`.

[models.py](models.py) checks eight distinct shapes per part, contact count, pixel alignment, face connectivity, box overlap and texture dimensions. It compares each servo endpoint with a rigid 90° rotation. It fits shaft A into heavy-duty C at both endpoints, checking contact at the four walls and the flange. For all 24 rotating assemblies it checks the swept radius against the fixed parts at overlapping heights or depths. [Field.java](Field.java) renders the comparison sheets, the selected set and three 36-frame loops with the same upper-left light.
