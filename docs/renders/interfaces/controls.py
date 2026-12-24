"""Contact maps and mechanical interfaces for the selected control modules."""
from copy import deepcopy
from math import hypot


def move(e, x=0, y=0, z=0):
    e = deepcopy(e)
    for side in ('from', 'to'):
        e[side] = [a + b for a, b in zip(e[side], (x, y, z))]
    return e


def block(sample, x, y, z, w, h, d):
    """Copy the moulding's materials. Y is the lower face."""
    e = deepcopy(sample)
    e['from'] = [x-w/2, y, z-d/2]
    e['to'] = [x+w/2, y+h, z+d/2]
    return e


def intersects(e, lo, hi):
    return all(max(a, c) < min(b, d)
               for a, b, c, d in zip(e['from'], e['to'], lo, hi))


def validate(model, contacts):
    parts = model['elements']
    # A 9 px wire can land on each stud. Each corresponding lower socket
    # accepts a board or pillar cap stud, with no intervening solid.
    expected = {(x, z) for _, x, z in contacts}
    studs = [(x+1.5, z+1.5) for e in parts for x, y, z in [e['from']]
             if y == 4 and e['to'] == [x+3, 5, z+3]]
    assert len(contacts) == len(studs) == len(expected) and set(studs) == expected
    for x, z in studs:
        walls = [e for e in parts if e['from'][1] == -1 and e['to'][1] == 0
                 and intersects(e, (x-2.5, -1, z-2.5), (x+2.5, 0, z+2.5))]
        assert len(walls) == 4
        assert not any(intersects(e, (x-1.5, -1, z-1.5), (x+1.5, 0, z+1.5))
                       or intersects(e, (x-4.5, 5, z-4.5), (x+4.5, 9, z+4.5))
                       for e in parts)
    for i, e in enumerate(parts):
        assert not any(intersects(other, e['from'], e['to']) for other in parts[:i]), (model['id'], i)
    for field in ('visual', 'collision'):
        for side, fn in [('from', min), ('to', max)]:
            model[field][side] = [fn(e[side][i] for e in parts) for i in range(3)]


def servo(parts, heavy):
    # As in motion/platform/powered.py, keep the case, centre its output
    # and place the front contacts one pitch forward of the shaft centre.
    lid = 18 if heavy else 16
    body = [move(e, z=6 if i < 21 else (4 if heavy else 3))
            for i, e in enumerate(parts) if e['from'][1] < lid]
    cap, flange, rim = parts[29:32] if heavy else parts[25:28]
    y = lid + 2
    body.extend([block(cap, 0, lid, 0, 8, 1, 8),
                 block(flange, 0, lid+1, 0, 6, 1, 6)])
    head = []
    for s in (-1, 1):
        head.extend([block(rim, 0, y, 3*s, 8, 4, 2),
                     block(rim, 3*s, y, 0, 2, 4, 4)])
    head.append(block(rim, -5, y+1, 0, 2, 2, 4))
    # All angles clear the body. The shaft seats on the flange at y.
    assert max(e['to'][1] for e in body) == y
    assert not any(intersects(e, (-2, y, -2), (2, y+48, 2)) for e in body+head)
    assert hypot(6, 2) < 12-4.5
    parts[:] = body + head


def encoder(parts):
    # The original 8 px square insert would bind in its square housing.
    # Recess a fixed 6 px sleeve around the shaft and put the rotating
    # insert between the housing's front face and the black index bezel.
    a, b = parts[34:36]
    liner, rotor = [], []
    for s in (-1, 1):
        liner.extend([block(a, 0, 19.5+3.5*s, 0, 8, 1, 6),
                      block(b, 3.5*s, 17, 0, 1, 6, 6)])
        rotor.extend([block(a, 0, 19+3*s, 4, 8, 2, 2),
                      block(b, 3*s, 18, 4, 2, 4, 2)])
    fixed = parts[:34] + liner + [move(e, z=1) for e in parts[38:]]
    assert hypot(2, 2) < 3
    assert not any(intersects(e, (-3, 17, -24), (3, 23, 24))
                   or intersects(e, (-6, 14, 3), (6, 26, 5)) for e in fixed)
    assert not any(intersects(e, (-2, 18, -24), (2, 22, 24)) for e in rotor)
    # Retain the fixed bezel at its four corners, beyond the insert sweep.
    posts = [block(parts[31], x, y, 4, 1, 1, 2)
             for x in (-5, 5) for y in (15, 24)]
    assert hypot(4.5, 4) > hypot(4, 4)
    parts[:] = fixed + posts + rotor


def actuator(parts, deck, foot):
    # Keep both 4 px pin eyes and the original 12 px stroke. A short neck
    # brings the fixed eye onto the same grid as the extended one.
    ram = [move(e, 1 if 6 <= i < 10 else 6, 12, -6) for i, e in enumerate(parts)]
    ram.append(block(parts[9], -17.5, 10, -6, 5, 4, 6))
    for x in (-13, 5):
        for z in (-8, -4):
            ram.append(block(foot, x, 4, z, 2, 2, 4))
    parts[:] = deepcopy(deck[:9] + deck[15:21]) + ram
    for x in (-24, 24):
        assert not any(intersects(e, (x-2, 10, -18), (x+2, 14, 18)) for e in parts)


def program_board(parts):
    # Five positions across. The rear centre remains occupied by the PCB.
    for e in parts[:3]:
        e['from'][0], e['to'][0] = -28.5, 28.5
    for dx in (-12, 36):
        parts.extend(move(e, x=dx) for e in parts[3:9] + parts[21:27])


def apply(models, register):
    def elements(k):
        return models[k]['elements']

    actuator(elements('39'), elements('f4'), elements('34')[19])
    encoder(elements('32'))
    program_board(elements('73'))
    for key in ('f4', 'f5'):
        servo(elements(key), key == 'f5')

    def add(key, name, contacts, usage):
        validate(models[key], contacts)
        register(key, name, contacts, usage)

    def row(z, *names):
        return [(name, 12*(i-len(names)//2), z)
                for i, name in enumerate(names) if name]

    def pair(z, left, right):
        return row(z, left, None, right)

    supply = pair(-6, 'V+', 'GND')
    add('16', 'Geared motor', pair(0, 'M1', 'M2'),
        'Reverse polarity to reverse. 2×2 pin at x=0 y=16 z=6..12 drives adapter 18.')
    add('27', 'Point motor', pair(0, 'COIL1', 'COIL2'),
        'Energize to pull, release to return. 2×2 lug at x=0 z=23 y=7..10.')
    add('31', 'Motor driver', row(6, 'V+', 'CMD', 'GND') + pair(-6, 'M1', 'M2'),
        'Signed CMD drives the motor pair. Zero stops drive. Share ground with 73.')
    add('32', 'Shaft encoder', supply + pair(6, 'A', 'B'),
        'Quadrature A/B. 4×4 rotating bore along Z at x=0 y=20 z=3..5. Support shaft separately.')
    add('33', 'Line sensor', supply + row(6, 'LEFT', 'CENTER', 'RIGHT'),
        'Three reflectance readings in local X order. Mount optics facing the surface.')
    add('34', 'Bumper switch', pair(0, 'COM', 'NO'),
        'Press the +Z bar to close the dry contact. Release to open.')
    add('35', 'Inertial sensor', supply + pair(6, 'CLK', 'DATA'),
        'Clock from 73. Read acceleration and angular velocity over the two-wire bus.')
    add('39', 'Linear actuator', pair(6, 'M1', 'M2'),
        'Reverse to retract. 4×4 eyes along Z at y=12 z=-6. Fixed x=-24, moving x=12..24.')
    add('73', 'Program board', row(6, 'V+', 'IN1', 'IN2', 'IN3', 'GND')
        + row(-6, 'OUT1', 'CLK', None, 'DATA', 'OUT2'),
        'Three independent inputs, two signed commands to separate drivers and a simultaneous two-wire bus.')
    for key, name, signal, usage in [
        ('28', 'Axle counter', 'PULSE', 'Signed pulse per axle. Left then right is positive. Rail centre z=-7.5.'),
        ('36', 'Hall sensor', 'FIELD', 'Signed magnetic field at the black package.'),
        ('77', 'Load cell', 'LOAD', 'Downward load on the plate at x=8.5 y=15 z=-4. Support the fixed base.'),
        ('78', 'Wind vane', 'ANGLE', 'Read nose direction. Keep the vane sweep clear above y=12.'),
        ('79', 'Rain gauge', 'RAIN', 'Rainfall reading. Keep the funnel open.'),
        ('f1', 'Optical distance', 'RANGE', 'Forward range through the paired windows.'),
        ('f2', 'Wind speed', 'SPEED', 'Read rotor speed. Keep the front rotor clear.'),
        ('f3', 'Air pressure', 'PRESSURE', 'Ambient pressure at the top vent.'),
    ]:
        add(key, name, row(6, 'V+', signal, 'GND'), usage)
    add('f0', 'Light colour', supply + row(6, 'RED', 'GREEN', 'BLUE'),
        'Upward RGB receiver. Connect the three outputs to IN1..3 on 73.')
    for key, name, y in [('f4', 'Compact servo', 18), ('f5', 'Heavy servo', 20)]:
        add(key, name, row(12, 'V+', 'ANGLE', 'GND'),
            f'Angle command. 4×4 socket on +Y at x=z=0, y={y}..{y+4}. Support the load independently.')
