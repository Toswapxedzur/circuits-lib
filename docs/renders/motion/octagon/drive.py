"""Square drive bars with the working length clear of all end fittings."""
from materials import ALLOY, ORANGE, IRON, RUBBER, CHALK

NAMES = ('Plain steel', 'Square stop', 'Cross pin', 'Twin rings',
         'Set collar', 'Thrust washer', 'Drive sleeve', 'Lock bar')


def collar(b, z, depth, material, width, *, clipped=False, screw=False):
    """Four pieces around a 4 × 4 bore. Cut back the corners for round fittings."""
    wall = (width - 4) // 2
    span = 4 if clipped else width
    for sign in (-1, 1):
        b.box(sign * (2 + wall / 2), 14, z, wall, 4, depth, material,
              north=[c * wall for c in ('4332' if sign > 0 else '5443')])
    top = ['6' + '5' * (span - 2) + '4'] + ['5' + '4' * (span - 2) + '3'] * (depth - 1)
    if screw:
        # A bright lip and a dark socket in the top of the collar.
        top = ('5664 5ab4 4cd3 4332',
               dict(zip('abcd', (CHALK.split()[5], ALLOY.split()[3],
                                  ALLOY.split()[2], IRON.split()[0]))))
    b.box(0, 18, z, span, wall, depth, material, up=top,
          north=['5' * (span // 2) + '4' * (span // 2)] * wall)
    b.box(0, 14 - wall, z, span, wall, depth, material,
          north=['3' * (span // 2) + '2' * (span // 2)] * wall)


def draw(b, v):
    # Broad glints run along the flats. The cut ends stay bright on blackened bar.
    dark = v in (1, 2, 5, 6)
    bar = IRON if dark else ALLOY
    end = ('6554 5443 4332 3221', dict(zip('123456', ALLOY.split()[1:])))
    b.box(0, 14, 0, 4, 4, 48, bar,
          up=['5443'] * 10 + ['6554'] * 4 + ['5543'] * 6 +
             ['5443'] * 19 + ['5544'] * 8 + ['4332'],
          west=['4' * 10 + '5' * 5 + '4' * 33, '3' * 48, '3' * 48, '2' * 48],
          east=['3' * 32 + '4' * 5 + '3' * 11, '2' * 48, '2' * 48, '1' * 48],
          north=end, south=end)

    if v == 1:
        collar(b, -23, 2, ORANGE, 8)
    elif v == 2:
        # Only the exposed ends of the steel pin protrude from the square stock.
        for x in (-3.5, 3.5):
            b.box(x, 15, -21, 3, 2, 2, ALLOY, up='655 544', north='443 322')
    elif v == 3:
        for z in (-22, -17):
            collar(b, z, 2, RUBBER, 6)
    elif v == 4:
        collar(b, -20, 4, ORANGE, 8, clipped=True, screw=True)
    elif v == 5:
        # One thin washer, with two pixel steps at each corner.
        collar(b, -19.5, 1, ALLOY, 10, clipped=True)
        for x in (-3, 3):
            b.box(x, 18, -19.5, 2, 2, 1, ALLOY, north='54 44')
            b.box(x, 12, -19.5, 2, 2, 1, ALLOY, north='32 22')
    elif v == 6:
        # A long square sleeve stops short of the projecting drive tip.
        collar(b, -19, 6, ORANGE, 6)
    elif v == 7:
        # One open 2 × 2 bolt hole through each ear of the flat lock bar.
        for x in (-4, 4):
            b.box(x, 17, -23, 4, 1, 2, ORANGE, north='5444')
            b.box(x, 14, -23, 4, 1, 2, ORANGE, north='3222')
            for dx in (-1.5, 1.5):
                b.box(x + dx, 15, -23, 1, 2, 2, ORANGE, north='4 3')
        b.box(0, 18, -23, 6, 1, 2, ORANGE, north='555444', up='665554 554443')
        b.box(0, 13, -23, 6, 1, 2, ORANGE, north='332222')
