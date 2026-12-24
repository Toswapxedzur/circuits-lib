"""Stationary controls for clutch C, cast brake A and rail deck 48F.

Copy intact catalog elements to keep the snap patterns and the texture scale.
The original rotor drawings are in motion/mechanics/clutch.py, motion/shaft/
brake.py and motion/grounded/deck.py. The gearmotor is 16H, the winding
styles come from point motor 27C and the twin solenoid.
"""
from math import cos, hypot, pi

if __package__:
    from . import carrier
else:
    import carrier


def _place(target, parts, y=0, z=0, x=0, reverse=False):
    carrier.place(target, dict(elements=parts), x=x, y=y, z=z, reverse=reverse)


def _overlaps(e, lo, hi):
    return all(max(a,c) < min(b,d) for a,b,c,d in zip(e['from'], e['to'], lo, hi))


def _check(model, z, y):
    # The two metal studs each need a matching receiving socket underneath.
    elements = model['elements']
    for x in (-12, 12):
        for level, top in ((y+4, y+5), (y, y)):
            assert any(e['from'] == [x-1.5, level, z-1.5] and
                       e['to'] == [x+1.5, top, z+1.5] for e in elements)
        # A 9 px lead fits over the contact. The brake rotor sweeps
        # closest to the lead corner at x=7.5, y=9.
        assert not any(_overlaps(e, (x-4.5, y+5, z-4.5), (x+4.5, y+9, z+4.5))
                       for e in elements)
    points = [e[side] for e in elements for side in ('from', 'to')]
    points.extend(p for q in model['quads'] for p in q['corners'])
    for field in ('visual', 'collision'):
        model[field]['from'] = list(map(min, zip(*points)))
        model[field]['to'] = list(map(max, zip(*points)))


def _retain(models, target, z, hub):
    """A fixed post socket holds each independent journal even with no shaft."""
    face = abs(z)-hub
    bearing = carrier.carrier(models, False, face=face)
    carrier.check_bore(bearing)
    assert face > 5.625 and carrier.R < 4
    # Seat the round nose flush against the square hub and nowhere else.
    sign = 1 if z > 0 else -1
    assert any(e['to' if sign > 0 else 'from'][2] == sign*hub and
               e['from'][0] < 0 < e['to'][0] for e in target['elements'])
    assert max(p[2] for q in bearing['quads'] for p in q['corners']) == face
    carrier.place(target, bearing, y=-4, z=z, reverse=z > 0)
    assert not any(_overlaps(e, (-3,-20,z-3), (3,4,z+3)) for e in target['elements'])


def _clutch(models):
    clutch = models['5']
    # Lower the loose study's drive axis from 20 to bearing C's 16.
    for e in clutch['elements']:
        for p in (e['from'], e['to']):
            p[1] -= 4
    for q in clutch['quads']:
        for p in q['corners']:
            p[1] -= 4
    # A stationary axial field coil under the front sleeve. The winding
    # faces the stack across a 1 px air gap, leaving the rear hub free.
    _place(clutch, models['shaft2']['elements'][:15], z=12)
    motor = models['27']['elements']
    _place(clutch, motor[22:23], y=-1, z=15)
    _place(clutch, motor[21:22], y=-2, z=15)
    coil, cap = clutch['elements'][-2:]
    assert coil['from'] == [-3, 4, 7] and coil['to'] == [3, 10, 17]
    assert coil['to'][1] < 16-hypot(4, 4)
    assert cap['from'][2] == 17 and cap['to'][1] < 16-hypot(4, 4)
    for z in (-24, 24):
        _retain(models, clutch, z, 14)
    _check(clutch, 12, 0)


def _brake(models):
    brake = models['shaft2']
    # Retain the two studs, jaws, pad travel and red castings. Fit one
    # exposed winding and iron end plate behind each pair of piston caps.
    for sign in (-1, 1):
        _place(brake, models['solenoid']['elements'][17:18], x=4, z=sign*10.5)
        _place(brake, models['27']['elements'][21:22], z=sign*14-3)
        coil, end = brake['elements'][-2:]
        assert min(abs(coil[k][2]) for k in ('from', 'to')) == 8
        assert max(end['to'][1], coil['to'][1]) < 16-hypot(2, 2)
    assert hypot(7.5, 16-9) > 9/cos(pi/8)
    assert 16-9/cos(pi/8) > 6  # Full rotor sweep clears the orange tie.
    assert 16-carrier.R > 12  # Round rear extension clears the caliper.
    _retain(models, brake, -24, 2.5)
    _check(brake, 0, 0)


def _deck(models):
    deck = models['48']
    stand = models['railway1']['elements']
    # Stand A has a board datum at +7 and rail heads at +61. Offset the
    # same pillars by -47 so the deck (+14) shares the approach height.
    # Collar walls touch the cross along z=±7. The upper 4 px seat the
    # pillar tip, with an extra 12 px of guide down to the cross.
    for x in (-60, 60):
        for z in (-12, 12):
            for level in (-22, -18, -14, -10):
                _place(deck, stand[26:30], x=x, y=level-37, z=z)
            _place(deck, models['frame1']['elements'][16:17], x=x, y=-15, z=z)
            cap = deck['elements'][-1]
            assert cap['from'][1] == stand[23]['to'][1]-47 == -6
            assert not any(_overlaps(e, (x-3,-30,z-3), (x+3,-6,z+3))
                           for e in deck['elements'])
            assert cap['to'][1] < -4  # Lowest moving girder at this radius.
    # The bracket carries motor reaction into the fixed rim. Reverse the
    # motor so its drive pin terminates at the outer flat. A geared drive
    # within the fixed cross transmits torque to the centre pivot.
    motor = models['16']['elements']
    _place(deck, motor[:15], y=-28, z=108)
    _place(deck, motor[15:16], y=-26, z=101)
    _place(deck, motor[15:27], y=-28, z=109, reverse=True)
    assert deck['elements'][-1]['from'] == [-1, -13, 97]
    sweep = max(hypot(x, z) for e in deck['elements'][7:99]
                for x in (e['from'][0], e['to'][0])
                for z in (e['from'][2], e['to'][2]))
    assert sweep < 89 < 97
    _check(deck, 108, -28)


def apply(models, register):
    _clutch(models)
    register('5', 'Clutch', [('Coil A', -12, 12), ('Coil B', 12, 12)],
             'Energize either way to couple the two shafts. Remove power to release. '
             'Snap the fixed coil strip to the board. Two captive bearings retain the hubs. '
             'Pass pillars through the board at (0, ±24) into Y 0..4 sockets. '
             'Separate shaft ends on Z at X 0, Y 16 stop at Z ±6.')
    _brake(models)
    register('shaft2', 'Disc brake', [('Coil A', -12, 0), ('Coil B', 12, 0)],
             'Energize either way to close both pads by 1 px. Remove power to release. '
             'Snap the caliper strip to the board. Seat a pillar through the board at '
             '(0, −24) into Y 0..4. Its captive journal retains the disc. '
             'The Z shaft at X 0, Y 16 transmits torque only.')
    _deck(models)
    register('48', 'Rail turntable', [('Motor A', -12, 108), ('Motor B', 12, 108)],
             'A positive relative to B turns clockwise from above. Reverse to turn back. '
             'Stop and lock at alignment before moving the train. Strip Y -28, stud tops '
             'Y -23. Four fixed 6 × 6 pillar seats at (±60, ±12) end at Y -6. '
             'Fit pillar A and foot F on the board at Y -40. Rail heads Y 14 match stand A.')
