"""Air variable capacitors. The comb on the right is stationary."""

NAMES = ('Brass spindle', 'Thumb wheel', 'Front spindle', 'Twin vane')

SLOT = '66654 55444 00000 54443 43332'


def draw(b, v, active):
    # Number of moving vanes, vane depth, shaft material, end view.
    count, depth, shaft, front = (
        (3, 9, 'gold', False),
        (2, 9, 'steel', False),
        (2, 11, 'gold', True),
        (2, 7, 'gold', False),
    )[v]
    edge = 6 if depth >= 9 else 5
    center = 4 + depth / 2
    offset = -5.5 if front else 4

    def plate(x, lift, w, h, d, material, **face):
        # The fixed end bearing is ceramic. All offsets are measured from it.
        if front:
            b.box(x, center - d / 2, offset + lift + h / 2, w, d, h, material, **face)
        else:
            b.box(x, offset + lift, 0, w, h, d, material, **face)

    plate(0, 0, 2 * edge + 1, 2, depth, 'cream')
    cap = 4 * count + 1
    if front:
        b.box(edge, 4, .5, 1, 7, 8, 'iron')
    else:
        plate(edge, 2, 1, cap - 2, 3, 'iron')
    # Stator plates stop short of the shaft. The rotor plates stop short
    # of the rail. Each has an air gap of one unit to the next plate.
    for i in range(count):
        lift = 2 + 4 * i
        plate(edge / 2, lift, edge - 1, 1, depth, 'steel')
        plate(-2, lift, 3, 2, 3, shaft)
        plate(-.5, lift + 2, 8, 1, depth - 2, 'steel',
              **({'south': ['45544332'] * (depth - 2)} if front else {'south': ['45544332']}))
        if i + 1 < count:
            plate(-2, lift + 3, 3, 1, 3, shaft)

    if v == 1:
        plate(-2, cap, 3, 1, 3, shaft)
        plate(-2, cap + 1, 9, 3, 9, 'black',
              south=['343434343', '232323232', '121212121'],
              up=['455544333', '444444333'] + ['443333332'] * 6 + ['332222222'])
    else:
        face = 'south' if front else 'up'
        plate(-2, cap, 5, 2, 5, shaft, **{face: SLOT})
