"""Fixed iron cores, E–H. The copper turns enclose the hidden parts of each core."""

NAMES = ('Twin bobbins', 'E-core', 'Wound bridge', 'Side-facing fork')


def twin(b):
    # The narrow common yoke is visible in the gap between the two reels.
    b.box(0, 4, 0, 15, 3, 5, 'iron', south='444443333333332 333333333333322 222222222222211')
    for x in (-5, 5):
        for y in (7, 15):
            b.box(x, y, 0, 9, 1, 9, 'black')
        b.coil(x, 8, 0, 7, 7, 7, axis='y')
        b.box(x, 16, 0, 5, 2, 5, 'steel', up='56654 45554 45544 55443 44433',
              south='44332 33322')


def three_poles(b):
    # A wide centre pole flanked by two slim return limbs.
    b.box(0, 4, 0, 19, 2, 5, 'iron')
    for x in (-8, 8):
        b.box(x, 6, 0, 3, 10, 5, 'iron', up='665 554 554 543 443',
              south='543 443 443 343 333 333 332 332 332 222')
    for y in (6, 13):
        b.box(0, y, 0, 11, 1, 9, 'black')
    b.coil(0, 7, 0, 11, 6, 9, axis='y', tone='amber')
    b.box(0, 14, 0, 7, 2, 5, 'iron', up='5666544 4555444 4555443 5544443 4444333')


def bridge(b):
    # A spool across the bottom of a U. The opposing shoes bend over the spool.
    b.coil(0, 5, 0, 11, 7, 7)
    for sign in (-1, 1):
        b.box(sign * 6, 4, 0, 1, 9, 9, 'black')
        b.box(sign * 8, 6, 0, 3, 10, 5, 'iron',
              south='444 443 443 343 333 333 332 332 332 222')
        b.box(sign * 6, 16, 0, 7, 2, 5, 'steel',
              up='5666544 4555444 4555443 5554443 4444333', south='4443332 3333322')


def fork(b):
    # A flat U pointed towards the viewer. Only the left limb carries a winding.
    b.box(0, 4, -3.5, 15, 7, 2, 'iron')
    b.coil(-5, 5, 0.5, 7, 7, 6, axis='z', tone='russet')
    b.box(-5, 4, 4, 9, 9, 1, 'black')
    b.box(5, 6, 1, 5, 5, 7, 'iron', up='44433 54443 55443 55443 54433 44433 43332')
    for x in (-5, 5):
        b.box(x, 6, 5.5, 5, 5, 2, 'steel', up='56654 45543',
              south='55544 45543 45443 44433 33332')


def draw(b, v, on):
    # Short traces from each snap. The flat fork seats on its rear crossbar.
    stop = (7, 9, 6, 7)[v]
    for sign in (-1, 1):
        b.print_on_board(sign * (10 + stop) / 2, 0, ['w' * (11 - stop)], {'w': 'F8FAEF'})
        if v == 3:
            b.print_on_board(sign * stop, -2, ['w'] * 3, {'w': 'F8FAEF'})
    (twin, three_poles, bridge, fork)[v](b)
