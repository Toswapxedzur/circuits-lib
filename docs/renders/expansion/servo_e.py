"""Hobby servos with drilled nylon pushrod arms."""
NAMES = ('Long reach', 'Twin throw', 'Bell crank', 'Slot horn')


def draw(b, v, active):
    width, depth, height, pivot, nylon = (
        (13, 7, 10, -3, 'white'),
        (11, 7, 11, 2, 'gold'),
        (15, 9, 8, -3, 'white'),
        (13, 9, 10, 3, 'red'),
    )[v]
    z = (-5, -3, -3, -2)[v]
    top = 4 + height
    # The mounting ears sit just under the gearbox lid.
    b.box(0, 4, z, width, height, depth, 'black',
          south=['4' * (width-2) + '32', '3' * (width-1) + '2', '1' * width]
                + ['4' + '3' * (width-3) + '22'] * (height-4) + ['2' * width])
    for side in (-1, 1):
        b.box(side * (width+2)/2, top-3, z, 2, 1, 5, 'black',
              up=['44', '44', '40' if side == 1 else '04', '33', '22'])
    for x, colour in enumerate(('black', 'red', 'amber'), -1):
        b.box(x, 4, z+(depth+1)/2, 1, 2, 1, colour)
    b.box(pivot, top, z, 5, 1, 5, 'black')
    b.box(pivot, top+1, z, 3, 1, 3, 'steel')

    # Turn the complete linkage around the spline. The cutouts go all
    # the way through the arms, so the casing is visible through each.
    def horn(x, dz, w, d):
        if active:
            x, dz, w, d = -dz, x, d, w
        b.box(pivot+x, top+2, z+dz, w, 1, d, nylon)

    horn(0, 0, 3, 3)
    b.box(pivot, top+3, z, 1, 1, 1, 'iron', up=['5'])
    if v == 3:
        # A single long adjustment slot with a closed outer end.
        for side in (-1, 1):
            horn(-4, side, 5, 1)
        horn(-6, 0, 1, 1)
    else:
        def arm(dx, dz, reach):
            for side in (-1, 1):
                radius = (2 + reach) / 2
                horn(dx*radius + dz*side, dz*radius + dx*side,
                     reach-1 if dx else 1, reach-1 if dz else 1)
            for r in range(reach, 1, -2):
                horn(dx*r, dz*r, 1, 1)
        arm(1, 0, (7, 5, 5)[v])
        if v == 1:
            arm(-1, 0, 5)
        if v == 2:
            arm(0, -1, 5)
