"""Offline pin assignments for the selected electrical drawings.

The original circuit catalogue includes a mixture of fully specified parts,
art-only boards, and loose accessories. Use the stud solids as the position
source. Preserve any original terminal numbering, including wire endpoints.
"""
from copy import deepcopy


def _offset(elements, dx=0, dy=0, dz=0):
    result = deepcopy(elements)
    for element in result:
        for side in ('from', 'to'):
            element[side] = [a + b for a, b in zip(element[side], (dx, dy, dz))]
    return result


def _centres(model, sprite):
    points = []
    for e in model['elements']:
        if e['faces'].get('up') != sprite:
            continue
        x, y, z = e['from']
        assert e['to'] == [x + 3, y + (sprite != 'a25'), z + 3], model['id']
        points.append((x + 1.5, z + 1.5))
    return points


def _check_socket(model, x, y, z):
    # A 5×5 rim must have a clear 3×3 opening for the mating stud.
    walls = []
    for e in model['elements']:
        a, b, c = e['from']
        d, f, g = e['to']
        if f <= y - 1 or b >= y:
            continue
        if a < x + 2.5 and d > x - 2.5 and c < z + 2.5 and g > z - 2.5:
            assert a >= x + 1.5 or d <= x - 1.5 or c >= z + 1.5 or g <= z - 1.5, model['id']
            walls.append((d-a)*(f-b)*(g-c))
    assert sorted(walls) == [3, 3, 5, 5], (model['id'], x, z, walls)


def _hardware(models):
    # Four-lead RGB package. Keep the marked common anode and original strip,
    # extend the other two legs underneath the lens and bridge two grey strips.
    rgb = models['s20']['elements']
    back = _offset(rgb[:15], dz=-12)
    back[1]['faces']['up'] = back[0]['faces']['up']  # unmarked plastic
    rgb.extend(back)
    rgb.extend(_offset(models['s26']['elements'][15:16], dy=-3, dz=-8))
    for dx in (1, 3):
        rgb.extend(_offset(rgb[15:16], dx=dx, dz=-2))
    # The matching blue scope base has room for separate supply and output.
    gen = models['e20']['elements']
    gen[:15] = _offset(models['e19']['elements'][:27], dz=-6)
    for key in ('s20', 'e20'):
        for bound in ('visual', 'collision'):
            models[key][bound]['from'][2] = -16.5

    # Loose leads have raised mouldings and top studs only in the original
    # artwork. Copy the socket rim and contact seat from the one-snap wire.
    for key in ('s52', 's53', 's54'):
        model = models[key]
        for x, z in _centres(model, 'a13'):
            model['elements'].extend(_offset(models['s51']['elements'][4:9], x, 4, z))
        for bound in ('visual', 'collision'):
            model[bound]['from'][1] = 3


# In the absence of legacy numbering the drawing order is front row (+Z)
# left to right, then rear row. See instruments/README.md for the BCD layout.
_PARTS = {
    's0': ('Solar panel', 'PV+ PV-', 'Light-dependent output. The other two sockets support the rear edge only.'),
    's1': ('Battery holder', 'BAT+ BAT-', 'Two seated cells in series. Hide elements 31–35 and 36–40 for empty bays (zero-based). The +Z sockets are support only.'),
    's2': ('Loose cell', '', 'Axial negative pad at (-9,0,0), positive button at (10,0,0). On insertion use the shorter seated cell in s1. No board snaps.'),
    's3': ('Hand generator', 'GEN+ GEN-', 'Turn the crank for output. Reversing rotation reverses polarity.'),
    's4': ('DC motor', 'M+ M-', 'Reverse drive to reverse rotation. Rotor captured between case and cap at y=10..11.'),
    's5': ('Motor rotor', '', 'Captured in DC motor case at y=10.5, spin about Y. Replaces the preview rotor.'),
    's6': ('Low-speed motor', 'M+ M-', 'Reverse drive to reverse rotation. Pin transmits torque only.'),
    's7': ('Fan', 'M+ M-', 'Power the integral motor. Leave the blade sweep clear.'),
    's8': ('Speaker', 'SPK+ SPK-', 'Drive with an audio signal.'),
    's9': ('Microphone', 'MIC+ MIC-', 'Bias and read the signal over the same pair.'),
    's10': ('Piezo sounder', 'IN+ IN-', 'Drive with a varying voltage.'),
    's11': ('FM radio', 'V+ OUT GND', 'Audio output shares the supply return. Tune locally.'),
    's12': ('Recording circuit', 'V+ OUT GND MIC REC', 'High REC records the microphone input. A falling edge starts playback.'),
    's13': ('Music circuit', 'V+ OUT GND START STOP', 'Trigger or stop the audio output.'),
    's14': ('Alarm circuit', 'V+ OUT GND ENABLE MODE', 'Enable output and select alarm mode.'),
    's15': ('Space sounds', 'V+ OUT GND TRIG SELECT', 'Select the effect and pulse the trigger.'),
    's16': ('Lamp off', 'A B', 'Nonpolar filament.'),
    's17': ('Lamp on', 'A B', 'Lit state of s16.'),
    's18': ('LED off', 'A K', 'Forward current from anode to cathode.'),
    's19': ('LED on', 'A K', 'Lit state of s18.'),
    's20': ('RGB LED', 'COM+ G- R- B-', 'Common anode at the plus mark. Sink each colour separately.'),
    's21': ('Spotlight', 'V+ GND', 'Power the light and aim the head mechanically.'),
    's22': ('Tilting laser', 'V+ GND', 'Power the beam and aim the head mechanically.'),
    's23': ('Digit display', 'V+ EN GND D8 D4 D2 D1', 'Enable high displays the BCD sum. Blank when disabled or above 9.'),
    's24': ('Slide switch', 'A B', 'Maintained contact.'),
    's25': ('Push button', 'A B', 'Closes while pressed.'),
    's26': ('Vibration switch', 'A B', 'Momentary closure on vibration.'),
    's27': ('Tilt switch', 'LEFT RIGHT COM', 'Stem connects to the selected end on tilt.'),
    's28': ('Reed switch', 'A B', 'Closes in a magnetic field.'),
    's29': ('Touch pad', 'A B', 'Touch bridges the two electrodes.'),
    's30': ('Photoresistor', 'A B', 'Resistance varies with illumination.'),
    's31': ('IR receiver', 'V+ GND OUT', 'Read the received pulse train on the stem.'),
    's32': ('Resistor', 'A B', 'Fixed resistance.'),
    's33': ('Diode', 'A K', 'White band marks the cathode.'),
    's34': ('Photodiode', 'A K', 'Measure light-dependent current across this pair.'),
    's35': ('NPN transistor', 'C E B', 'Collector and emitter on the bar. Base on the stem.'),
    's36': ('PNP transistor', 'C E B', 'Collector and emitter on the bar. Base on the stem.'),
    's37': ('IC', 'P0 P1 P2 P3 P4 P5', 'Route all six pins from below. The case blocks top plugs. Assign functions per chip.'),
    's38': ('Power amplifier', 'V+ OUT+ GND IN OUT-', 'Single-ended input with a differential load across OUT+ and OUT-.'),
    's40': ('Slide resistor', 'END WIPER', 'Two-terminal rheostat.'),
    's41': ('T resistor', 'END1 END2 WIPER', 'Stem taps the resistive track.'),
    's42': ('Rotary resistor', 'END WIPER', 'Two-terminal rheostat.'),
    's43': ('0.02 µF capacitor', 'A B', 'Nonpolar film capacitor.'),
    's44': ('0.1 µF capacitor', 'A B', 'Nonpolar film capacitor.'),
    's45': ('Small capacitor', 'C+ C-', 'Charge across the pair.'),
    's46': ('Medium capacitor', 'C+ C-', 'Charge across the pair.'),
    's47': ('Large capacitor', 'C+ C-', 'Charge across the pair.'),
    's48': ('Voltmeter', 'V+ V-', 'Measure across the load.'),
    's49': ('Ammeter', 'I+ I-', 'Insert in series.'),
    's50': ('Maze probe', 'TIP', 'Handheld. Attach a lead to the top stud at y=8..9. Touching the tip at (-18.5,5.5,0) closes the path to the maze wire.'),
    's51': ('One-snap wire', 'TAP', 'Bonds the stacked contacts vertically.'),
    's52': ('Jumper leads', 'GREEN1 GREEN2 RED1 RED2', 'Two isolated leads. Join like colours. Place each end independently, socket y=3..4, stud y=6..7.'),
    's53': ('Audio cable', 'RETURN SIGNAL', 'Green to plug sleeve, red to tip. Ring isolated. Place ends independently, socket y=3..4, stud y=7..8.'),
    's54': ('Metal wire', 'END1 END2', 'Bare span and both ends share one node. Place ends independently, socket y=3..4, stud y=6..7.'),
    's56': ('Fibre tree', '', 'Seat the ferrule in the tree holder at y=16..21. The shoulder rests on its upper edge.'),
    's57': ('Tree holder', '', 'Seat on the RGB LED strip at y=4. The 5×5 bore clears its lens and holds the tree.'),
    's58': ('Light guide', '', 'Turn upright and insert the 4×5 end into the tree holder. Optical coupling only.'),
    's60': ('Metal hooks', '', 'Hang from a lifting line or hook block. Mechanical load only.'),
    's61': ('Permanent magnet', '', 'Loose magnetic target held near a reed or Hall sensor.'),
    's62': ('Battery cover', '', 'Clips onto the battery holder.'),
    's63': ('Fluorescent rotor', '', 'Centre on the low-speed motor thrust face at y=13. The 1×1 pin drives the bore. Retain on the housing.'),
    'e1': ('Knife switch', 'A B', 'Close the blade to conduct.'),
    'e2': ('Limit switch', 'COM NO', 'Closes on mechanical contact.'),
    'e3': ('Rocker switch', 'A B', 'Maintained contact.'),
    'e4': ('Rotary selector', 'COM T1 T2 T3', 'Connect common to one throw at a time.'),
    'e5': ('Coin cell', 'BAT+ BAT-', 'Integral holder feeds the two snaps.'),
    'e6': ('Barrel jack', 'CENTRE SLEEVE', 'Plug centre and outer contact feed separate snaps.'),
    'e7': ('Inductor', 'A B', 'Single winding.'),
    'e8': ('Variable capacitor', 'A B', 'Adjust capacitance with the trimmer.'),
    'e9': ('Bridge rectifier', 'DC+ DC- AC1 AC2', 'Rear AC input, front rectified output.'),
    'e10': ('Quartz crystal', 'A B', 'Connect across the oscillator circuit.'),
    'e11': ('Optical interrupter', 'A K C E', 'Front emitter diode, rear detector transistor.'),
    'e12': ('PIR sensor', 'V+ OUT GND', 'Motion drives OUT high.'),
    'e13': ('Ultrasonic sensor', 'V+ GND TRIG ECHO', 'Pulse TRIG and time the return pulse on ECHO.'),
    'e14': ('Water sensor', 'A B', 'Water changes conductance between the electrodes.'),
    'e17': ('Water pump', 'M+ M-', 'Power the internal motor. The hose ports carry water.'),
    'e18': ('Winch', 'M+ M-', 'Reverse drive to pay out the lifting line.'),
    'e19': ('Oscilloscope', 'IN REF V+ GND', 'Measure IN relative to REF. Rear pair supplies the display.'),
    'e20': ('Signal generator', 'OUT REF V+ GND', 'Rear pair powers the oscillator. Set the output locally.'),
    'e21': ('Pulse counter', 'V+ IN GND', 'Count rising edges on IN.'),
    'e22': ('Compass', 'A B', 'Passive magnetic needle. Two isolated mounting studs, open circuit.'),
    'transformer': ('Transformer', 'P1 S1 P2 S2', 'Left pair primary, right pair isolated secondary.'),
    'fuse': ('Fuse', 'A B', 'Insert in series. Open when blown.'),
    'breaker': ('Breaker', 'A B', 'Insert in series. Reset after a trip.'),
    'relay': ('Relay', 'NC COM NO COIL1 COIL2', 'Rear winding changes the centre contact from NC to NO.'),
    'electromagnet': ('Electromagnet', 'COIL+ COIL-', 'Reverse current to swap poles. Aim mechanically.'),
    'solenoid': ('Solenoid', 'COIL1 COIL2', 'Power the winding to retract the plunger.'),
    'traffic_light': ('Traffic light', 'RED GREEN AMBER COM-', 'Drive each lamp against the common return.'),
    'barrier': ('Barrier', 'M+ M-', 'Forward raises the arm. Reverse lowers it. Keep the sweep free.'),
    'bell': ('Bell', 'COIL1 COIL2', 'Pulse the winding to strike the gong.'),
}


def apply(models, register):
    _hardware(models)
    parts = dict(_PARTS)
    for n in range(2, 8):
        names = ['END1', 'END2'] + [f'TAP{i+1}' for i in range(n-2)]
        note = 'All studs share a node. Only the two ends have bottom sockets.'
        parts[f'w{n}'] = (f'{n}-snap wire', ' '.join(names), note)

    for key, (name, signals, note) in parts.items():
        model = models[key]
        studs = _centres(model, 'a1862' if key.startswith('w') else 'a13')
        sockets = _centres(model, 'a25')
        for x, z in sockets:
            _check_socket(model, x, 4 if key in ('s52', 's53', 's54') else 0, z)
        # The loose cell's original two axial connectors are holder contacts.
        legacy = [] if key == 's2' else sorted(model['connectors'], key=lambda c: c['terminal'])
        order = [(c['at'][0], c['at'][2]) for c in legacy]
        assert all(c['terminal'] == i for i, c in enumerate(legacy)), key
        order.extend(p for p in studs if p not in order)
        assert len(set(order)) == len(studs) == len(signals.split()), (key, studs, signals)
        if key.startswith('w'):
            assert set(order[:2]) == set(sockets), key
        elif key != 's50':
            assert set(studs) <= set(sockets), key
        if studs and key not in ('s50', 's52', 's53', 's54', 's37'):
            # Wide cases can prevent a full-width strip from seating on top.
            # The underside remains accessible on every one of these boards.
            if any(e['from'][1] < 9 and e['to'][1] > 4 and
                   e['faces'].get('up') not in ('a13', 'a1862') and
                   e['from'][0] < x+4.5 and e['to'][0] > x-4.5 and
                   e['from'][2] < z+4.5 and e['to'][2] > z-4.5
                   for x, z in studs for e in model['elements']):
                note += ' Feed wide strips from below where the case obstructs the top.'
        register(key, name, [(s, x, z) for s, (x, z) in zip(signals.split(), order)], note)
