"""Ten-segment displays on the two-post white instrument strip."""

NAMES = ['DIP package', 'Chip LEDs', 'Rising bars', 'Twin columns',
         'Right angle', 'Clear cover', 'Two rows', 'Printed scale']
STOPS = [8, 9, 8, 7, 8, 9, 7, 8]

# Tinted diffuser, with three unlit shades and four illuminated shades.
GREEN = '123F39 236052 387966 12BD75 26F58B 61FFA6 A6FFD1'
AMBER = '59351E 835126 986D37 FF8416 FFC426 FFDF56 FFF7A2'
RED = '4D1E2B 732A38 914653 F72A28 FF4D39 FF735E FFB492'
CYAN = '163553 225379 407494 079BD9 16DDFF 51F6FF B1FFFF'
COVER = '427DA579 4E89AB52 699DC735 89BDDB18 B4E7FF2A D2F2FF67 F2FDFF9C'


def level(i):
    return GREEN if i < 6 else AMBER if i < 8 else RED


def lens(colour, lit):
    # Keep even the default side shading inside the unpowered range.
    return colour if lit else ' '.join(colour.split()[:3] + [colour.split()[1]]*4)


def stripe(length, lit):
    # The pale cap catches the upper light even with the power off.
    return ('6' + '4' * (length - 2) + '3' if lit else
            '2' + '1' * (length - 2) + '0')


def panel(on, heights, colour, gap='1'):
    """Bake the row of flush lenses and intervening plastic into a single face."""
    ink, keys = {}, 'abcdefghijklmnopqrstuvwxyzABCD'
    columns = []
    for i, height in enumerate(heights):
        shades = colour(i).split()
        letters = keys[3*i:3*i+3]
        for k, shade in zip(letters, stripe(3, on and i < 8)):
            ink[k] = shades[int(shade)]
        columns.append(gap * (max(heights) - height) + letters[0] +
                       letters[1] * (height - 2) + letters[2])
    return [gap.join(row) for row in zip(*columns)], ink


def draw(b, v, on):
    if v == 0:
        # Socket and flat stamped legs below a moulded black display.
        b.box(0, 4, 0, 17, 2, 3, 'black')
        for x in range(-9, 10, 2):
            for z in (-3, 3):
                b.box(x, 4, z, 1, 2, 0, 'steel', south='5 3')
        rows, ink = panel(on, [5]*10, level)
        b.box(0, 6, 0, 19, 3, 7, 'black',
              up=(['5555444444444433333'] + rows + ['3'*19], ink),
              south='4444444333333333332 3333333333333222222 2222222222222222221')

    elif v == 1:
        # Individual surface-mount packages with silver lands on either end.
        b.box(0, 4, 0, 19, 1, 5, 'green',
              up=(['s4'*9+'s'] + ['3'*19]*3 + ['t3'*9+'t'],
                  dict(s='DFEFF8', t='A1B6CC')))
        for i, x in enumerate(range(-9, 10, 2)):
            lit = on and i < 8
            b.box(x, 5, 0, 1, 1, 3, lens(RED, lit), up=list(stripe(3, lit)),
                  south='3' if lit else '0', east='433' if lit else '110')

    elif v == 2:
        b.box(0, 4, 0, 17, 1, 7, 'iron')
        rows, ink = panel(on, range(2, 12), level)
        b.box(0, 5, 0, 19, 2, 13, 'black',
              up=(['4444433333333333333'] + rows + ['2'*19], ink),
              south='3333333333333322222 2222222222222222211')

    elif v == 3:
        # Both stacks read from bottom to top, left stack first.
        b.box(0, 4, 0, 15, 1, 7, 'steel')
        for bank, x in enumerate((-4, 4)):
            b.box(x, 5, 0, 7, 2, 11, 'black',
                  up=['5444443'] + ['4111113']*9 + ['3333332'])
            for j in range(5):
                i = 5*bank + j
                lit = on and i < 8
                b.box(x, 7, 4-2*j, 5, 1, 1, lens(level(i), lit),
                      up=stripe(5, lit), south='43333' if lit else '11000',
                      east='3' if lit else '0')

    elif v == 4:
        # Light pipes wrap over the front corner for reading at low angles.
        b.box(0, 4, 0, 17, 1, 5, 'iron')
        rows, ink = panel(on, [8]*10, lambda i: CYAN)
        b.box(0, 5, 0, 19, 6, 5, 'black',
              up=(['5555444444444433333', '3'*19] + rows[:3], ink),
              south=(rows[3:] + ['2'*19], ink))

    elif v == 5:
        # A sheet of tinted acrylic bridges the two long rails.
        rows, ink = panel(on, [5]*10, lambda i: RED)
        b.box(0, 4, 0, 19, 2, 7, 'black',
              up=(['2'*19] + rows + ['2'*19], ink))
        for z in (-3, 3):
            b.box(0, 6, z, 19, 1, 1, 'cream')
        b.box(0, 7, 0, 19, 0, 5, COVER,
              up=['6555544444444444444', '4433333333333333333',
                  '4333333333333333333', '4333333333333333333', '4'*19])

    elif v == 6:
        b.box(0, 4, 0, 15, 1, 9, 'black')
        for bank, z in enumerate((-3, 3)):
            b.box(0, 5, z, 16, 2, 5, 'iron', up=['3222222222222222']*5)
            for j in range(5):
                i = 5*bank + j
                lit = on and i < 8
                b.box(3*j-6, 7, z, 2, 1, 3, lens(CYAN if bank == 0 else AMBER, lit),
                      up='65 54 43' if lit else '22 11 10',
                      south='43' if lit else '10', east='433' if lit else '110')

    else:
        # Two lengths of printed tick mark, with red ink at the high end.
        b.box(0, 4, 0, 17, 1, 7, 'black')
        b.box(0, 5, 0, 19, 1, 11, 'cream',
              up=(['5555555555555444444'] + ['4'*19]*7 +
                  ['k4'*8+'r4r', 'k4444444k444444444r', '4'*19],
                  dict(k='253048', r='D4332F')))
        rows, ink = panel(on, [4]*10, level)
        b.box(0, 6, -1.5, 19, 1, 6, 'black',
              up=(['4444444433333333333'] + rows + ['2'*19], ink))
