# Meter studies

## B · Short strip

[Moving scale](strip.gif) · [Oblique view and three readings](strip.png) · [Editable meter and strip](strip.py)

The owner chose B for refinement. Both 17 × 9 cases leave two board pixels between each side and the nearest stud. The 7-pixel unit panel keeps the original letter size. The 9 × 7 window has a fixed, one-pixel pointer on its centre column (x = 3). The marks slide left as the reading rises and right as it falls. Four blank columns beyond each end of the printed scale let its first and last marks reach the pointer.

The loop illustrates nine positions. It does not set the range or precision of either instrument. The watch interaction below applies to this revision. Live readings and the watch remain design proposals.

## Original options

[Eight matching pairs](pairs.png) · [Overhead comparison](top.png)

These editable design studies replace the detailed meter concepts for review. The voltmeter is always on the left with a V and a red pointer. The ammeter is on the right with an A and a blue pointer. Both meters in a row share the same case, camera, scale and pointer position. The positions illustrate the artwork.

## Watch interaction

The face gives a rough reading. Show the exact value and the matching unit in the watch while the meter is held or the cursor points at the scale. Include the needle, the spaces between the ticks and the glass over them in the target. Moving over a stud or separate unit badge alone should not open the watch. Keep it visible until both conditions have ended.

| Pair | Scale area | Case width × depth |
| --- | --- | --- |
| A | Upper half of ivory face | 17 × 16 |
| B (original) | Horizontal window at right | 19 × 9 |
| C | Recess above the brass plate | 17 × 17 |
| D | Right half of white dial | 19 × 13 |
| E | Lower half of dial | 15 × 17 |
| F | Vertical ruler and index at left | 15 × 15 |
| G | Window to the right of the unit badge | 19 × 11 |
| H | Upper arc through the pivot | 17 × 17 |

These are static drawings. The watch and live readings are interaction specifications. B and G fit within the 12-unit row pitch. The other cases need clearance on adjacent rows.

## Regenerate

Run `sh docs/renders/instruments/dials/render.sh` from the checkout root on macOS with JDK 21 and Python 3. If the display libraries are missing, prepare them with `./gradlew --max-workers=3 :display:installDist`. The hidden renderer writes the three PNG sheets and the GIF loop. Preview assets stay together in `display/build/dials/assets`.

Every texture pixel covers one model unit on each axis. Angled pointers use one-pixel-wide sheet geometry and an integer length. The generator checks all box and pointer dimensions against their sprite grids before rendering.

## Editable artwork

Design each case with the same two-post base and a clean rectangular silhouette. Use one texel to one unit on every face. Board top is y = 4. Positive z points toward the viewer. See the [drawing helpers](../../sensors/README.md) for b.box.

For revised B, `strip.draw(b,kind,offset)` shows nine columns of TAPE starting at offset 0 through 8. The generator checks stud clearance, pointer alignment and fixed geometry across frames.

Each original module exports NAMES and STOPS, then draw(b,v,kind) for v starting at 0 and kind 'V' or 'A'. STOPS gives the distance of each printed trace endpoint from the centre of the base on either side, at z = 0.

Import helpers with `from face import stamp, pointer`. Use `stamp(rows,kind,inks)` as the up= value of a box, where rows is a list of strings or a single whitespace-delimited string. inks is a dictionary of extra characters to RGB hex (no #). Replace a 5 × 5 patch with the unit symbol by writing a single @ in the patch's top left cell. Leave the other 24 spaces as background characters. Default symbol is charcoal. Pass a fourth positional argument to stamp for a different hex text colour. Keep ample space between the full 5 × 5 unit and the needle.

`pointer(b,kind,x,y,z,length,angle)` puts a one-unit wide zero-thickness coloured sheet at height y above the dial, starting at the x,z pivot, aimed towards the back at 0 degrees, right at 90. It has no hub. Use integer length. Needle is red for V or blue for A. In the preview, y must be higher than the print and lower than any glass. Horizontal or vertical index bars can use this too. Draw an optional pivot in the print or on a thin sheet. No actual numbers on the face. The watch shows the reading on hold or while hovering the scale.
