# Contact and mount index

Coordinates are X,Z in model pixels. Positive Z faces the viewer. Contacts appear in terminal order from zero. A down arrow means to wire underneath. The JSON also records Y, socket positions and structural seats. The last column lists the minimum supporting assemblies for the illustrated installation. Repetition requires separate seats.

## Physics

| ID | Part | Contacts | Support |
|---|---|---|---|
| 5 | Clutch | Coil A (-12,12) · Coil B (12,12) | board, frame0, frame0 |
| shaft2 | Disc brake | Coil A (-12,0) · Coil B (12,0) | board, frame0 |
| 48 | Rail turntable | Motor A (-12,108) · Motor B (12,108) | frame0, frame0, frame0, frame0 |
| 16 | Geared motor | M1 (-12,0) · M2 (12,0) | board |
| 27 | Point motor | COIL1 (-12,0) · COIL2 (12,0) | shelf |
| 31 | Motor driver | V+ (-12,6) · CMD (0,6) · GND (12,6) · M1 (-12,-6) · M2 (12,-6) | board |
| 32 | Shaft encoder | V+ (-12,-6) · GND (12,-6) · A (-12,6) · B (12,6) | board |
| 33 | Line sensor | V+ (-12,-6) · GND (12,-6) · LEFT (-12,6) · CENTER (0,6) · RIGHT (12,6) | board |
| 34 | Bumper switch | COM (-12,0) · NO (12,0) | board |
| 35 | Inertial sensor | V+ (-12,-6) · GND (12,-6) · CLK (-12,6) · DATA (12,6) | board |
| 39 | Linear actuator | M1 (-12,6) · M2 (12,6) | board |
| 73 | Program board | V+ (-24,6) · IN1 (-12,6) · IN2 (0,6) · IN3 (12,6) · GND (24,6) · OUT1 (-24,-6) · CLK (-12,-6) · DATA (12,-6) · OUT2 (24,-6) | board |
| 28 | Axle counter | V+ (-12,6) · PULSE (0,6) · GND (12,6) | board |
| 36 | Hall sensor | V+ (-12,6) · FIELD (0,6) · GND (12,6) | board |
| 77 | Load cell | V+ (-12,6) · LOAD (0,6) · GND (12,6) | board |
| 78 | Wind vane | V+ (-12,6) · ANGLE (0,6) · GND (12,6) | board |
| 79 | Rain gauge | V+ (-12,6) · RAIN (0,6) · GND (12,6) | board |
| f1 | Optical distance | V+ (-12,6) · RANGE (0,6) · GND (12,6) | board |
| f2 | Wind speed | V+ (-12,6) · SPEED (0,6) · GND (12,6) | board |
| f3 | Air pressure | V+ (-12,6) · PRESSURE (0,6) · GND (12,6) | board |
| f0 | Light colour | V+ (-12,-6) · GND (12,-6) · RED (-12,6) · GREEN (0,6) · BLUE (12,6) | board |
| f4 | Compact servo | V+ (-12,12) · ANGLE (0,12) · GND (12,12) | board |
| f5 | Heavy servo | V+ (-12,12) · ANGLE (0,12) · GND (12,12) | board |
| frame0 | Pillar or beam | — | Anchor |
| frame1 | board foot | — | frame0 |
| frame2 | elbow | — | frame0 |
| frame3 | fixed T-joint | — | frame0 |
| frame4 | swivel T-joint | — | frame0 |
| 15 | Cross joint | — | frame0 |
| 12 | hinge | — | frame0 |
| 13 | ball joint | — | ball_foot |
| 14 | mechanical turntable | — | frame0, frame0, frame0, frame0 |
| axle | Square shaft | — | bearing |
| bearing | bearing | — | board |
| hub | wheel hub | — | support_carrier |
| shaft0 | shaft coupling | — | support_carrier |
| 6 | universal joint | — | journal_9, journal_9 |
| 18 | motor adapter | — | support_carrier |
| gear | Gear | — | support_carrier |
| 3 | gear rack | — | rack_guide |
| 2 | worm screw | — | journal_8, journal_8 |
| pulley | pulley | — | support_carrier |
| belt | flat belt | — | pulley, pulley |
| shaft1 | Flywheel | — | support_carrier |
| crank | Crank arm | — | support_carrier |
| rod | connecting rod | — | crank, slide |
| slide | linear slide | — | board |
| road | Road wheel | — | hub |
| 29 | swivel caster | — | board |
| kart1 | protective bumper | — | board |
| rail | Train wheel | — | hub |
| 21 | bogie frame | — | frame0 |
| 22 | magnetic coupler | — | pivot_cap |
| 23 | buffer stop | — | board |
| railway0 | Straight track | — | railway1 |
| 41 | curved track | — | railway1 |
| 44 | incline | — | railway1 |
| 42 | turnout | — | railway1 |
| 43 | rail crossing | — | railway1 |
| railway1 | track stand | — | board |

## Circuits

| ID | Part | Contacts | Support |
|---|---|---|---|
| s0 | Solar panel | PV+ (-12,18) · PV- (12,18) | board |
| s1 | Battery holder | BAT+ (-12,-6) ↓ · BAT- (12,-6) | board |
| s3 | Hand generator | GEN+ (-12,6) · GEN- (12,6) | board |
| s4 | DC motor | M+ (-12,0) · M- (12,0) | board |
| s6 | Low-speed motor | M+ (-12,0) · M- (12,0) | board |
| s7 | Fan | M+ (-12,0) · M- (12,0) | board |
| s8 | Speaker | SPK+ (-12,0) · SPK- (12,0) | board |
| s9 | Microphone | MIC+ (-12,0) · MIC- (12,0) | board |
| s10 | Piezo sounder | IN+ (-12,0) · IN- (12,0) | board |
| s11 | FM radio | V+ (-12,6) · OUT (0,6) · GND (12,6) | board |
| s12 | Recording circuit | V+ (-12,6) · OUT (0,6) · GND (12,6) · MIC (-12,-6) · REC (12,-6) | board |
| s13 | Music circuit | V+ (-12,6) · OUT (0,6) · GND (12,6) · START (-12,-6) · STOP (12,-6) | board |
| s14 | Alarm circuit | V+ (-12,6) · OUT (0,6) · GND (12,6) · ENABLE (-12,-6) · MODE (12,-6) | board |
| s15 | Space sounds | V+ (-12,6) · OUT (0,6) · GND (12,6) · TRIG (-12,-6) · SELECT (12,-6) | board |
| s16 | Lamp off | A (-12,0) · B (12,0) | board |
| s17 | Lamp on | A (-12,0) · B (12,0) | board |
| s18 | LED off | A (-12,0) · K (12,0) | board |
| s19 | LED on | A (-12,0) · K (12,0) | board |
| s20 | RGB LED | COM+ (-12,0) · G- (12,0) · R- (-12,-12) · B- (12,-12) | board |
| s21 | Spotlight | V+ (-12,0) ↓ · GND (12,0) ↓ | board |
| s22 | Tilting laser | V+ (-12,0) · GND (12,0) | board |
| s23 | Digit display | V+ (-12,-12) · EN (0,-12) · GND (12,-12) · D8 (-12,0) · D4 (12,0) · D2 (-12,12) · D1 (12,12) | board |
| s24 | Slide switch | A (-12,0) · B (12,0) | board |
| s25 | Push button | A (-12,0) · B (12,0) | board |
| s26 | Vibration switch | A (-12,0) · B (12,0) | board |
| s27 | Tilt switch | LEFT (-12,0) ↓ · RIGHT (12,0) ↓ · COM (0,-12) | board |
| s28 | Reed switch | A (-12,0) · B (12,0) | board |
| s29 | Touch pad | A (-12,0) · B (12,0) | board |
| s30 | Photoresistor | A (-12,0) · B (12,0) | board |
| s31 | IR receiver | V+ (-12,0) · GND (12,0) · OUT (0,-12) | board |
| s32 | Resistor | A (-12,0) · B (12,0) | board |
| s33 | Diode | A (-12,0) · K (12,0) | board |
| s34 | Photodiode | A (-12,0) · K (12,0) | board |
| s35 | NPN transistor | C (-12,0) · E (12,0) · B (0,-12) | board |
| s36 | PNP transistor | C (-12,0) · E (12,0) · B (0,-12) | board |
| s37 | IC | P0 (-12,-6) ↓ · P1 (0,-6) ↓ · P2 (12,-6) ↓ · P3 (-12,6) ↓ · P4 (0,6) ↓ · P5 (12,6) ↓ | board |
| s38 | Power amplifier | V+ (-12,6) · OUT+ (0,6) · GND (12,6) · IN (-12,-6) · OUT- (12,-6) | board |
| s40 | Slide resistor | END (-12,0) · WIPER (12,0) | board |
| s41 | T resistor | END1 (-12,0) · END2 (12,0) · WIPER (0,-12) | board |
| s42 | Rotary resistor | END (-12,0) · WIPER (12,0) | board |
| s43 | 0.02 µF capacitor | A (-12,0) · B (12,0) | board |
| s44 | 0.1 µF capacitor | A (-12,0) · B (12,0) | board |
| s45 | Small capacitor | C+ (-12,0) · C- (12,0) | board |
| s46 | Medium capacitor | C+ (-12,0) · C- (12,0) | board |
| s47 | Large capacitor | C+ (-12,0) · C- (12,0) | board |
| s48 | Voltmeter | V+ (-12,0) ↓ · V- (12,0) ↓ | board |
| s49 | Ammeter | I+ (-12,0) ↓ · I- (12,0) ↓ | board |
| s50 | Maze probe | TIP (13,0) | clip_s50 |
| s51 | One-snap wire | TAP (0,0) | board |
| s52 | Jumper leads | GREEN1 (-15,-9) · GREEN2 (-5,-9) · RED1 (15,-9) · RED2 (5,-9) | board |
| s53 | Audio cable | RETURN (-11,12) · SIGNAL (11,12) | board |
| s54 | Metal wire | END1 (-11,-9) · END2 (11,-9) | board |
| e1 | Knife switch | A (-12,0) · B (12,0) | board |
| e2 | Limit switch | COM (-12,0) ↓ · NO (12,0) | board |
| e3 | Rocker switch | A (-12,0) · B (12,0) | board |
| e4 | Rotary selector | COM (-12,6) ↓ · T1 (12,6) ↓ · T2 (-12,-6) ↓ · T3 (12,-6) ↓ | board |
| e5 | Coin cell | BAT+ (-12,0) · BAT- (12,0) | board |
| e6 | Barrel jack | CENTRE (-12,0) · SLEEVE (12,0) | board |
| e7 | Inductor | A (-12,0) ↓ · B (12,0) ↓ | board |
| e8 | Variable capacitor | A (-12,0) · B (12,0) | board |
| e9 | Bridge rectifier | DC+ (-12,6) ↓ · DC- (12,6) ↓ · AC1 (-12,-6) ↓ · AC2 (12,-6) ↓ | board |
| e10 | Quartz crystal | A (-12,0) · B (12,0) | board |
| e11 | Optical interrupter | A (-12,6) ↓ · K (12,6) ↓ · C (-12,-6) ↓ · E (12,-6) ↓ | board |
| e12 | PIR sensor | V+ (-12,6) · OUT (0,6) ↓ · GND (12,6) | board |
| e13 | Ultrasonic sensor | V+ (-12,6) ↓ · GND (12,6) ↓ · TRIG (-12,-6) ↓ · ECHO (12,-6) ↓ | board |
| e14 | Water sensor | A (-12,0) · B (12,0) | board |
| e17 | Water pump | M+ (-12,0) ↓ · M- (12,0) ↓ | board |
| e18 | Winch | M+ (-12,0) ↓ · M- (12,0) | board |
| e19 | Oscilloscope | IN (-12,6) ↓ · REF (12,6) ↓ · V+ (-12,-6) ↓ · GND (12,-6) ↓ | board |
| e20 | Signal generator | OUT (-12,0) ↓ · REF (12,0) ↓ · V+ (-12,-12) · GND (12,-12) | board |
| e21 | Pulse counter | V+ (-12,6) ↓ · IN (0,6) ↓ · GND (12,6) ↓ | board |
| e22 | Compass | A (-12,0) · B (12,0) | board |
| transformer | Transformer | P1 (-12,6) ↓ · S1 (12,6) ↓ · P2 (-12,-6) ↓ · S2 (12,-6) ↓ | board |
| fuse | Fuse | A (-12,0) · B (12,0) | board |
| breaker | Breaker | A (-12,0) · B (12,0) | board |
| relay | Relay | NC (-12,6) · COM (0,6) · NO (12,6) · COIL1 (-12,-6) ↓ · COIL2 (12,-6) ↓ | board |
| electromagnet | Electromagnet | COIL+ (-12,0) ↓ · COIL- (12,0) ↓ | board |
| solenoid | Solenoid | COIL1 (-12,0) ↓ · COIL2 (12,0) ↓ | board |
| traffic_light | Traffic light | RED (-12,6) ↓ · GREEN (12,6) ↓ · AMBER (-12,-6) ↓ · COM- (12,-6) ↓ | board |
| barrier | Barrier | M+ (-12,0) · M- (12,0) | board |
| bell | Bell | COIL1 (-12,0) · COIL2 (12,0) | board |
| w2 | 2-snap wire | END1 (-6,0) · END2 (6,0) | board |
| w3 | 3-snap wire | END1 (-12,0) · END2 (12,0) · TAP1 (0,0) | board |
| w4 | 4-snap wire | END1 (-18,0) · END2 (18,0) · TAP1 (-6,0) · TAP2 (6,0) | board |
| w5 | 5-snap wire | END1 (-24,0) · END2 (24,0) · TAP1 (-12,0) · TAP2 (0,0) · TAP3 (12,0) | board |
| w6 | 6-snap wire | END1 (-30,0) · END2 (30,0) · TAP1 (-18,0) · TAP2 (-6,0) · TAP3 (6,0) · TAP4 (18,0) | board |
| w7 | 7-snap wire | END1 (-36,0) · END2 (36,0) · TAP1 (-24,0) · TAP2 (-12,0) · TAP3 (0,0) · TAP4 (12,0) · TAP5 (24,0) | board |
| panel6 | both tint 5 6 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| tube6 | lens convex 7 6 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| panel8 | both tint 5 8 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| tube8 | lens convex 7 8 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| panel10 | both tint 5 10 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| tube10 | lens convex 7 10 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| panel12 | both tint 5 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| tube12 | lens convex 7 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| panel16 | both tint 5 16 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |
| tube16 | lens convex 7 16 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |
| panel20 | both tint 5 20 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |
| tube20 | lens convex 7 20 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |
| panel24 | both tint 5 24 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |
| tube24 | lens convex 7 24 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |
| mirror24 | both silver 5 24 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |
| concave24 | lens concave 7 24 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |
| setting0 | both clear 5 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| setting1 | both tint 5 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| setting2 | both smoke 5 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| setting3 | both bronze 5 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| setting4 | both half 5 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| setting5 | both silver 5 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| basepan12 | basepan 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (0,6) ↓ | board |
| basepan24 | basepan 24 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ | board |
| basetilt12 | basetilt 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · V (0,6) ↓ | board |
| basetilt24 | basetilt 24 | GND (18,6) ↓ · V+ (-18,6) ↓ · V (18,-6) ↓ | board |
| baseboth12 | baseboth 12 | GND (12,6) ↓ · V+ (-12,6) ↓ · H (-12,-6) ↓ · V (12,-6) ↓ | board |
| baseboth24 | baseboth 24 | GND (18,6) ↓ · V+ (-18,6) ↓ · H (-18,-6) ↓ · V (18,-6) ↓ | board |

## Accessories, variants and fittings

| ID | Part | Contacts | Support |
|---|---|---|---|
| s2 | Loose cell | — | s1 |
| s5 | Motor rotor | — | s4 |
| s56 | Fibre tree | — | s57 |
| s57 | Tree holder | — | s20 |
| s58 | Light guide | — | s57 |
| s60 | Metal hooks | — | e18 |
| s61 | Permanent magnet | — | clip_s61 |
| s62 | Battery cover | — | s1 |
| s63 | Fluorescent rotor | — | s6 |
| support_carrier | Pillar bearing | — | frame0 |
| platform_top | D rotating deck | — | 14 |
| rack_guide | Rack saddle | — | frame0 |
| pivot_cap | Drawbar retainer | — | frame0 |
| gear1 | Gear 8 | — | support_carrier |
| gear2 | Gear 16 | — | support_carrier |
| gear4 | Gear 32 | — | support_carrier |
| gear5 | Gear 40 | — | support_carrier |
| pulley1 | pulley 12 | — | support_carrier |
| pulley2 | pulley 24 | — | support_carrier |
| pulley4 | pulley 48 | — | support_carrier |
| pulley5 | pulley 60 | — | support_carrier |
| belt1 | flat belt 12 | — | pulley1, pulley1 |
| belt2 | flat belt 24 | — | pulley2, pulley2 |
| belt4 | flat belt 48 | — | pulley4, pulley4 |
| belt5 | flat belt 60 | — | pulley5, pulley5 |
| fibre1 | lead2_1 | — | board |
| fibre2 | lead2_2 | — | board |
| fibre3 | lead2_3 | — | board |
| fibre4 | lead2_4 | — | board |
| power0 | Lens -3 | — | tube12 |
| power1 | Lens -2 | — | tube12 |
| power2 | Lens -1 | — | tube12 |
| power3 | Lens 0 | — | tube12 |
| power4 | Lens 1 | — | tube12 |
| power5 | Lens 2 | — | tube12 |
| power6 | Lens 3 | — | tube12 |
| journal_8 | Pillar bearing 8 | — | frame0 |
| journal_9 | Pillar bearing 9 | — | frame0 |
| ball_foot | Ball joint shoe | — | board |
| shelf | Point motor shelf | — | frame0 |
| clip_s50 | Probe clip | — | frame0 |
| clip_s61 | Magnet clip | — | frame0 |
