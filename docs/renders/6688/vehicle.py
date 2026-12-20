"""6688 DIY car. Drive axles run along Z, with the nearest wheels facing south."""

PARTS = {'car': ('DIY car chassis', 'loose', 11)}

# Moulded blue, pale deck and dark blue tyre rubber.
BLUE = '132E62 1D4580 285D9E 3477B9 4798D6 7BC4F4 B9E8FF'
PALE = '265687 3571AB 568FC8 70ABDC 98CCEF B9E3FC E0F6FF'
DECK = '275998CD 4783BDC8 609FDEBB 83B8F2B0 A5D4FFAA C8EBFFD4 E9F8FFF1'
TIRE = '0A182E 132644 203C64 2B5080 38649B 5487BA 76B6DB'

# Consecutive slices of each tyre's circumference (height, width).
PROFILES = {
    11: ((1, 5), (2, 9), (5, 11), (2, 9), (1, 5)),
    13: ((1, 5), (1, 9), (2, 11), (5, 13), (2, 11), (1, 9), (1, 5)),
    15: ((1, 7), (1, 11), (2, 13), (7, 15), (2, 13), (1, 11), (1, 7)),
    17: ((1, 7), (1, 11), (1, 13), (2, 15), (7, 17), (2, 15), (1, 13), (1, 11), (1, 7)),
}


def wheels(b, x, size, depth, span, deck_y, style):
    center = 4 + size // 2
    b.box(x, center - 1, 0, 3, 3, 2 * span + 1, 'iron')
    for s in (-1, 1):
        # The bearings seat on the shaft and extend to the lower frame.
        b.box(x, center + 2, s * (span - 2.5), 5, deck_y - center - 2, 4, BLUE)
        edge = span + depth
        z = s * (span + (depth + 1) / 2)
        y = 4
        for h, w in PROFILES[size]:
            b.box(x, y, z, w, h, depth, 'black' if style == 3 else TIRE)
            y += h
        # Raised rims, a single axle nut and, on the crawler, spoke cutouts.
        rim = size // 2 - 1
        cap = ('steel', PALE, 'white', BLUE)[style]
        if style == 3:
            face = '5566654 5124214 5244424 4445444 4244423 4124213 3444443'
            b.box(x, center - 3, s * (edge + 1), 7, 7, 1, cap, south=face, north=face)
        else:
            b.box(x, center - 2, s * (edge + 1), 5, 5, 1, cap)
        if rim >= 5:
            for a in (-1, 1):
                k = 4 if style == 3 else 3
                b.box(x + k * a, center - 1, s * (edge + 1), 1, 3, 1, cap)
                b.box(x, center + k * a, s * (edge + 1), 3, 1, 1, cap)
        b.box(x, center - 1, s * (edge + 2), 3, 3, 1, 'steel' if style else BLUE,
              south='564 423 332', north='564 423 332')


def contacts(b, x, y, pitch, destination, split=False):
    """Two snap leads bow clear of the body and turn back to the solder tabs."""
    if not split:
        b.box(x, y, 0, 7, 2, 2 * pitch + 7, 'white')
        b.box(x, y + 2, 0, 3, 1, 3, 'steel', up='565 414 343')
    dx, dy, dz = destination
    for s, wire in ((-1, 'red'), (1, 'green')):
        if split:
            b.box(x, y, s * pitch, 7, 2, 7, 'white')
        b.box(x, y + 2, s * pitch, 5, 2, 5, wire)
        b.stud(x, y + 4, s * pitch)
        b.box(dx, dy, s * dz, 2, 2, 1, 'copper')
        b.path([(x - 2, y + 3, s * pitch), (x - 5, y + 6, s * (pitch + 2)),
                (x - 4, y + 8, s * (pitch + 5)), (x + 1, y + 9, s * (pitch + 6)),
                (dx, dy + 6, s * (dz + 4)), (dx, dy + 1, s * dz)], wire)


def motor(b, x, y, z=0):
    # Longitudinal can with crimped end cap, two brushes and a reduction box.
    b.box(x, y, z, 11, 6, 9, 'steel')
    b.box(x, y + 6, z, 11, 1, 5, 'steel')
    b.box(x - 6.5, y, z, 2, 6, 9, 'iron')
    b.box(x + 8, y, z, 5, 7, 11, BLUE)
    b.box(x + 8, y + 7, z, 3, 1, 7, PALE)


def draw(b, key, v):
    if v == 0:
        # Full-length clear tray, one drive unit and transverse white bridge.
        for x in (-14, 14):
            wheels(b, x, 13, 5, 13, 17, v)
        b.box(0, 17, 0, 45, 2, 27, DECK)
        for s in (-1, 1):
            b.box(0, 17, s * 14, 43, 2, 1, BLUE)
            for x in (-19, 19):
                b.box(x, 19, s * 10, 3, 1, 3, PALE, up='565 414 333')
        b.box(-14, 19, 0, 9, 3, 13, BLUE)
        b.box(-14, 22, 0, 5, 1, 9, PALE)
        b.box(8.5, 19, 0, 20, 1, 13, BLUE)
        motor(b, 7, 20)
        contacts(b, -5, 19, 12, (0.5, 23, 5))

    elif v == 1:
        # Open ladder frame. A transverse steel motor sits on the rear crossmember.
        for x in (-16, 16):
            wheels(b, x, 11, 4, 10, 13, v)
        for s in (-1, 1):
            b.box(0, 13, 8 * s, 47, 3, 5, BLUE)
            b.box(0, 16, 8 * s, 45, 1, 3, PALE)
            b.box(16 * s, 13, 0, 11, 3, 11, PALE)
            b.box(24 * s, 13, 0, 1, 3, 17, TIRE)
        b.box(-16, 16, 0, 9, 1, 11, BLUE)
        b.box(-16, 17, 0, 7, 2, 15, PALE)
        b.box(16, 16, 0, 9, 1, 11, BLUE)
        b.box(16, 17, 0, 9, 6, 11, 'steel')
        b.box(16, 23, 0, 5, 1, 11, 'steel')
        for s in (-1, 1):
            b.box(16, 17, 7 * s, 9, 7, 3, BLUE)
        contacts(b, -2, 17, 9, (10.5, 20, 6))

    elif v == 2:
        # Low tapered nose, small front wheels and two broad stepped rear mudguards.
        wheels(b, -15, 11, 4, 9, 14, v)
        wheels(b, 13, 17, 6, 11, 15, v)
        b.box(-9, 14, 0, 23, 3, 17, PALE)
        b.box(12.5, 15, 0, 20, 2, 17, PALE)
        b.box(-22, 14, 0, 3, 2, 13, BLUE)
        b.box(-15, 17, 0, 9, 2, 13, BLUE)
        b.box(-16, 19, 0, 5, 1, 9, PALE)
        for s in (-1, 1):
            b.box(13, 15, s * 10, 17, 7, 3, BLUE)
            b.box(13, 22, s * 13, 15, 1, 9, DECK)
            b.box(13, 22, s * 18, 13, 1, 1, BLUE)
        b.box(10, 17, 0, 21, 2, 13, BLUE)
        motor(b, 8, 19)
        contacts(b, -5, 17, 9, (1.5, 22, 5))

    else:
        # Short, high-clearance crawler. Twin drive cans leave a central shaft visible.
        for x in (-12, 12):
            wheels(b, x, 15, 7, 12, 16, v)
        b.box(0, 16, 0, 37, 4, 11, BLUE)
        for s in (-1, 1):
            b.box(0, 16, s * 9, 35, 4, 7, PALE)
            b.box(0, 20, s * 9, 35, 1, 7, BLUE)
            b.box(-19.5, 16, s * 7, 2, 3, 9, TIRE)
            b.box(-10, 21, s * 9, 11, 2, 7, PALE)
            b.box(7, 21, s * 9, 11, 6, 7, 'steel')
            b.box(7, 27, s * 9, 11, 1, 3, 'steel')
            b.box(14, 21, s * 9, 3, 7, 7, BLUE)
            b.box(0.5, 21, s * 9, 2, 6, 7, 'iron')
        b.box(0, 20, 0, 31, 2, 3, 'iron')
        for x in (-12, 12):
            b.box(x, 22, 0, 5, 2, 7, PALE)
        contacts(b, -10, 23, 9, (0.5, 24, 13), split=True)
