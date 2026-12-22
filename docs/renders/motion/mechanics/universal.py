"""Universal joints, shown straight so both square shaft seats are on Z.

Cross pins, bearing cups and paired joints
https://beldenuniversal.com/products/product-overview
Offset pins in a low-speed hand drive
https://www.lovejoy-inc.com/wp-content/uploads/2018/01/universal-joints-catalog.pdf#page=11
"""
from materials import IRON, ALLOY, ORANGE

BASE = 'loose'
EYE = (100, 68, 64)
NAMES = ('Open fork', 'Pin and block', 'Bearing cups', 'Sheet yokes',
         'Windowed cross', 'Flange yokes', 'Offset pins', 'Double joint')


def sleeve(b, z, depth, radius, mat):
    """Square sleeve around one end of a 4 px shaft."""
    wall = radius - 2
    for s in (-1, 1):
        edge = '655443' if s > 0 else '433221'
        faces = dict(south=edge, north=edge) if radius == 3 else {}
        b.box(0, 22 if s > 0 else 20-radius, z, 2*radius, wall, depth, mat, **faces)
        b.box(s*(2+wall/2), 18, z, wall, 4, depth, mat)


def socket(b, start, side, length, mat=IRON):
    sleeve(b, start+side*length/2, length, 4, mat)
    sleeve(b, start+side*(length+1), 2, 3, ORANGE)


def fork(b, v, z, side, horizontal, inner, thick, width, reach, end=True):
    """Place one yoke, its radial trunnions and their outer caps."""
    def bar(r, offset, span, wide, depth, mat):
        w, h = (span, wide) if horizontal else (wide, span)
        x, y = (r, 0) if horizontal else (0, r)
        b.box(x, 20+y-h/2, z+side*offset, w, h, depth, mat)

    outer = inner + thick
    body = IRON if v in (1, 2, 4) else ALLOY
    hub = {1: 3, 4: 5}.get(v, 2)
    for s in (-1, 1):
        bar(s*(inner+hub)/2, 0, inner-hub, 2, 2, ALLOY if v in (1, 4) else IRON)
        tip = width // 2
        arm = s*(inner+thick/2)
        if v == 2:
            bar(arm, 0, thick, width, 2*tip, body)
            bar(arm, (tip+reach)/2, thick, width-2, reach-tip, body)
            bar(s*(outer+1), 0, 2, 4, 4, ALLOY)
            bar(s*(outer+2.5), 0, 1, 2, 2, IRON)
        else:
            bar(arm, (reach-tip)/2, thick, width, reach+tip, body)
            cap = 4 if v in (3, 5) else 2
            bar(s*(outer+.5), 0, 1, cap, cap, ALLOY if body == IRON else IRON)
    if end:
        span = 2*outer
        bar(0, reach+1, span, span if v == 5 else width, 2, body)
        socket(b, z+side*(reach+2), side, 3 if v == 7 else 4,
               ALLOY if body == IRON else IRON)


def draw(b, v):
    if v == 7:
        # Both inner forks are phased together on one central bridge.
        b.box(0, 15, 0, 4, 10, 2, IRON)
        for s in (-1, 1):
            b.box(0, 18, s*6, 4, 4, 4, IRON)
            fork(b, v, s*6, s, True, 3, 2, 4, 5)
            fork(b, v, s*6, -s, False, 3, 2, 4, 5, end=False)
        return
    # Inner radius, ear thickness, ear width, distance to each shoulder.
    profile = ((4, 2, 4, 7), (4, 3, 6, 6), (4, 2, 6, 7),
               (5, 1, 6, 8), (6, 2, 4, 7), (4, 2, 4, 6),
               (3, 2, 4, 5))[v]
    if v == 4:
        # A through window in the spider leaves all four trunnions visible.
        for s in (-1, 1):
            b.box(s*4, 15, 0, 2, 10, 2, ALLOY)
            b.box(0, 23 if s > 0 else 15, 0, 6, 2, 2, ALLOY)
    else:
        width = 6 if v == 1 else 4
        b.box(0, 20-width//2, 0, width, width, 8 if v == 6 else width,
              ALLOY if v in (1, 2) else IRON)
    for s in (-1, 1):
        fork(b, v, s*2 if v == 6 else 0, s, s < 0, *profile)
