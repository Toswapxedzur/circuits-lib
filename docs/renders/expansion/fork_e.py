"""Open-slot optical switches with a pair of projecting optical windows."""

NAMES = ('Square windows', 'Low beam', 'Upright slit', 'Flanged fork')


def draw(b, v, active):
    # Outside width, gap before lenses, depth, tower height, window w/h/d.
    span, slot, depth, height, reach, lens_h, lens_d = (
        (17, 9, 7, 10, 2, 3, 3),
        (19, 11, 11, 7, 2, 2, 5),
        (15, 9, 5, 12, 1, 5, 2),
        (17, 11, 7, 9, 2, 3, 5),
    )[v]
    wall = (span-slot)//2
    foot = 2 if v == 3 else 0
    b.box(0, 4, 0, span+foot, 2, depth+2*foot, 'black')
    for sign, lens in ((-1, 'red'), (1, 'blue')):
        x = sign*(slot+wall)/2
        b.box(x, 6, 0, wall, height, depth, 'black',
              south=['4'+'3'*(wall-2)+'2'] + ['3'*(wall-1)+'2']*(height-2)
                    + ['2'*wall])
        # The lenses share a beam axis. The top and front facets of both
        # remain visible even when the receiver faces away from the viewer.
        z = 0 if lens_d % 2 else .5
        y = 6+height-lens_h-(1 if v != 2 else 2)
        b.box(sign*(slot-reach)/2, y, z, reach, lens_h, lens_d, lens,
              up=['6'*reach] + ['5'*reach]*(lens_d-2) + ['4'*reach],
              south=['5'*reach] + ['4'*reach]*(lens_h-2) + ['2'*reach])
