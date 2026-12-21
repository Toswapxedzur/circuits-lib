"""Slotted optical switches. Both windows look into the same open channel."""

NAMES = ('Narrow gate', 'Flange mount', 'Raised gate', 'Wide channel')


def draw(b, v, active):
    # Post width, clear slot, height above the bridge, depth, lead length.
    width, gap, height, depth, lift = (
        (4, 5, 9, 5, 0),
        (4, 7, 7, 7, 0),
        (3, 5, 10, 5, 3),
        (4, 9, 8, 5, 0),
    )[v]
    span = 2 * width + gap
    foot = 4 + lift
    if lift:
        for x in (-4, 4):
            for z in (-2, 2):
                b.box(x, 4, z, 1, lift, 1, 'steel')
    if v == 1:
        # Fasteners through the two short ears of the flanged package.
        for x in (-8.5, 8.5):
            b.box(x, 4, 0, 2, 2, 5, 'black')
            b.box(x, 6, 0, 2, 1, 3, 'steel', up='65 21 43')
    b.box(0, foot, 0, span, 2, depth, 'black',
          up=['3' * width + '2' * gap + '3' * width] * depth,
          south=['3' * span, '2' * span])
    for side in (-1, 1):
        # Recessed infrared filter on the emitter, dark glass on the receiver.
        lens = {'a': 'D95B53', 'b': '8F2530'} if side < 0 else {'a': '8394AC', 'b': '344259'}
        rows = ['2' * depth] * height
        edge = '2' * ((depth - 3) // 2)
        rows[1:5] = [edge + band + edge for band in ('000', '0a0', '0b0', '111')]
        inner = 'east' if side < 0 else 'west'
        front = ['4' + '3' * (width - 1)] + ['3' * (width - 1) + '2'] * (height - 1)
        b.box(side * (gap + width) / 2, foot + 2, 0, width, height, depth, 'black',
              south=front, **{inner: (rows, lens)})
