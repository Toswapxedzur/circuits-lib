"""Green two-terminal parts from the 6688 kit, nos. 10, 11 and 14."""

PARTS = {
    'vibration': ('Vibration switch', 'green', 7),
    'piezo': ('Piezo sounder', 'green', 6),
    'key': ('Momentary leaf key', 'green', 6),
}


def disc(b, x, y, size, h, cut, material):
    """Square-cut round stamping. The three bands tile without overlap."""
    b.box(x, y, 0, size, h, size - cut * 2, material)
    for sign in (-1, 1):
        b.box(x, y, sign * (size - cut) / 2, size - cut * 2, h, cut, material)


def vibration(b, v):
    if v == 0:
        # Bare axial spring surrounding the fixed gold contact.
        b.box(0, 4, 0, 13, 1, 5, 'black', up=['3333333333332'] + ['1111111111111'] * 3 + ['2222222222221'])
        for s in (-1, 1):
            b.box(s * 7, 4, 0, 1, 6, 5, 'iron', up='5 5 4 4 3')
        b.box(-1, 7, 0, 11, 1, 1, 'gold')
        turns = [(6.5, 9.5, -2)]
        for x in (6, 3, 0, -3):
            turns.extend([(x, 9.5, 2), (x-1, 5.5, 2), (x-2, 5.5, -2), (x-2.5, 9.5, -2)])
        b.path(turns, 'steel')
    elif v == 1:
        # A vertically wound spring carries a brass weight next to a stop.
        b.box(-4, 4, 0, 7, 1, 5, 'iron')
        b.box(4, 4, 0, 7, 1, 3, 'steel')
        b.box(3, 5, 0, 1, 10, 3, 'iron')
        b.box(1.5, 13, 0, 2, 2, 3, 'copper')
        coil = [(-4, 5, -2)]
        for y in (5, 8, 11):
            coil.extend([(-2, y+.5, -2), (-2, y+1, 2), (-6, y+2, 2), (-6, y+2.5, -2), (-4, y+3, -2)])
        b.path(coil, 'steel')
        disc(b, -4, 14, 7, 3, 1, 'gold')
        b.box(-4, 17, 0, 3, 1, 3, 'iron', up='544 212 432')
    elif v == 2:
        # A sealed, ribbed vibration cartridge with both leads at one end.
        b.box(0, 5, 0, 11, 5, 5, 'black', up=['55444444443','44444444443','44444444443','33333333332','22222222221'])
        b.box(-6, 5, 0, 1, 5, 5, 'iron')
        b.box(6, 5, 0, 1, 5, 5, 'blue')
        for x in (-4, 4):
            b.box(x, 4, 0, 1, 1, 5, 'steel')
            b.box(x, 10, 0, 1, 1, 5, 'steel')
            for z in (-3, 3):
                b.box(x, 4, z, 1, 7, 1, 'steel')
        b.path([(6.5, 7.5, 1), (8, 7.5, 1), (8, 4, 0)], 'steel')
        b.path([(6.5, 7.5, -1), (8, 7.5, -1), (8, 5, -4), (-8, 5, -4), (-8, 4.5, 0)], 'steel')
    else:
        # Cantilever with a hammer that can strike either face of a C-contact.
        b.box(-6, 4, 0, 3, 5, 5, 'iron')
        b.box(-6, 9, 0, 3, 1, 5, 'steel', up='665 544 212 443 332')
        b.box(-.5, 8, 0, 8, 0, 3, 'steel', up='56665554 45555444 34444333')
        b.box(5, 7, 0, 3, 3, 5, 'copper')
        b.box(8, 4, 0, 1, 8, 3, 'steel')
        b.box(5.5, 4, 0, 4, 2, 3, 'gold')
        b.box(5.5, 11, 0, 4, 1, 3, 'gold')


def piezo(b, v):
    if v == 0:
        # Ceramic wafer on an exposed brass disc, bonded at the silver spot.
        disc(b, 0, 4, 15, 1, 3, 'gold')
        disc(b, 0, 5, 11, 1, 2, 'cream')
        disc(b, 0, 6, 7, 1, 1, 'white')
        b.box(2, 7, 0, 3, 1, 3, 'steel', up='665 554 433')
        b.path([(3, 7.5, 0), (6, 8.5, 0), (8, 6.5, 0), (8, 4, 0)], 'red')
    elif v == 1:
        # Low green cover; the port and capacitor symbol follow the kit print.
        b.box(0, 4, 0, 13, 2, 9, 'green', up=([
            '5555544444443',
            '44w4wwwww4w43',
            '44w4w444w4w43',
            '44w4w111w4w43',
            'www4w101w4www',
            '44w4w111w4w43',
            '44w4wwwww4w43',
            '44w4444444w43',
            '3333333333332',
        ], {'w':'EDF6EE'}))
        for x in (-2, 2):
            b.box(x, 6, 0, 1, 1, 3, 'gold')
        for z in (-2, 2):
            b.box(0, 6, z, 5, 1, 1, 'gold')
    elif v == 2:
        # Deep black resonator can with a stepped lip and an actual open throat.
        disc(b, 0, 4, 15, 1, 3, 'iron')
        disc(b, 0, 5, 13, 5, 2, 'black')
        b.box(0, 10, 0, 13, 2, 3, 'black', up='4444411144443 4444410144443 3333311133332')
        for z in (-3, 3):
            b.box(0, 10, z, 13, 2, 3, 'black')
        for z in (-5.5, 5.5):
            b.box(0, 10, z, 9, 2, 2, 'black')
        for x in (-3, 3):
            b.box(x, 12, 0, 3, 1, 3, 'iron')
        for z in (-3, 3):
            b.box(0, 12, z, 9, 1, 3, 'iron')
    else:
        # Stamped slots over a recessed diaphragm in a rectangular case.
        b.box(0, 4, 0, 15, 2, 9, 'iron')
        b.box(0, 6, 0, 11, 1, 7, 'gold', up=['33333333332'] + ['34455554443'] * 5 + ['22222222221'])
        for x in (-6.5, 6.5):
            b.box(x, 6, 0, 2, 3, 9, 'green')
        for z in (-4, 4):
            b.box(0, 6, z, 11, 3, 1, 'green')
        for x in (-4, -2, 0, 2, 4):
            b.box(x, 8, 0, 1, 1, 7, 'green', up='5 4 4 4 4 4 3')


def key(b, v):
    if v == 0:
        # Folded bare spring with bright parallel tooling lines.
        b.box(-6, 4, 0, 3, 1, 3, 'gold', up='655 514 433')
        b.box(6, 4, 0, 3, 1, 5, 'steel', up='665 544 312 443 332')
        b.box(5, 5, 0, 1, 3, 5, 'iron')
        b.box(-1, 8, 0, 13, 1, 5, 'steel', up=[
            '5666655555444', '4555666555444', '4455566655444',
            '4455556665444', '3344445554333'])
        b.box(-6, 7, 0, 1, 1, 3, 'copper')
    elif v == 1:
        # Two narrow return leaves carrying a common thumb bar.
        b.box(-6, 4, 0, 3, 3, 7, 'iron')
        for z in (-2.5, 2.5):
            b.box(-6, 7, z, 3, 1, 2, 'steel', up='665 433')
            b.box(0, 7, z, 9, 0, 2, 'steel', up='556665554 344555443')
        b.box(5.5, 7, 0, 2, 1, 7, 'steel')
        b.box(5, 8, 0, 5, 2, 7, 'red', up='55554 44443 33332 44443 33332 44443 33332')
        b.box(5, 6, 0, 1, 1, 3, 'copper')
        b.box(6, 4, 0, 3, 1, 3, 'gold')
    elif v == 2:
        # Telegraph key: broad finger cup, narrow bar and low screw contact.
        b.box(-6, 4, 0, 3, 2, 3, 'gold')
        b.box(-6, 6, 0, 1, 1, 1, 'steel')
        b.box(6, 4, 0, 3, 5, 5, 'iron')
        b.box(0, 9, 0, 15, 1, 3, 'steel', up='555566655554444 445556665544443 333444555443332')
        b.box(6, 10, 0, 3, 1, 3, 'gold', up='665 112 443')
        b.box(-5, 8, 0, 3, 1, 3, 'copper')
        b.box(-5, 10, 0, 3, 2, 3, 'iron')
        disc(b, -5, 12, 9, 2, 2, 'black')
        disc(b, -5, 14, 7, 1, 1, 'iron')
    else:
        # A bowed leaf with a floating central contact over the fixed return.
        b.box(-6, 4, 0, 3, 2, 5, 'steel', up='665 544 212 443 332')
        b.box(3.5, 4, 0, 8, 1, 3, 'copper')
        b.box(0, 5, 0, 1, 1, 1, 'gold')
        b.box(7, 5, 0, 1, 3, 5, 'green')
        for x in (-4, 6):
            b.box(x, 6 if x < 0 else 8, 0, 1, 0, 5, 'steel')
        b.box(-3.5, 6, 0, 0, 3, 5, 'steel')
        b.box(5.5, 8, 0, 0, 1, 5, 'steel')
        b.box(1, 9, 0, 9, 1, 5, 'steel')
        b.box(0, 7, 0, 3, 2, 3, 'iron')
        b.box(0, 10, 0, 5, 1, 7, 'white', up='66655 55554 44443 55554 44443 55554 44443')


def draw(b, key, v):
    _PART_DRAWERS[key](b, v)


_PART_DRAWERS = {'vibration': vibration, 'piezo': piezo, 'key': key}
