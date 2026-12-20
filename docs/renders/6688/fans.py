"""The powered two-wing LED fan and the loose, glow-in-the-dark flying rotor."""
from math import cos, radians, sin

PARTS = {'fan': ('Multicolor fan', 'white', 5),
         'rotor': ('Fluorescent rotor', 'loose', 11)}

FROST = '6787A5CB 8AA4BBCA ACC6DCC4 C4DEEFBA DCF2FBAC F2FCFFE8 FFFFFFEF'
LIME = '436221 628E26 8ABA33 A4D944 C0F45C DBFF89 EEFFBB'
LED = 'F84453 FF8131 FFD844 7EE955 2BE4DB 4189FF B36CFF'


def radial(b, angle, x, y, z, w, h, d, mat, **faces):
    """Place a rectangle in the blade's local radial and tangential axes."""
    a = radians(angle)
    b.blade(x*cos(a)-z*sin(a), y, x*sin(a)+z*cos(a),
            w, h, d, mat, angle, **faces)


def fan(b, v, blades=None, *, plain=False):
    # The motor case sits between the snaps. Keep a narrow bearing seam
    # between the stationary shoulder and the rotating dome.
    if v == 0:
        b.box(0, 4, 0, 11, 2, 9, 'white')
        b.box(0, 6, 0, 9, 9, 9, 'white')
        b.box(0, 15, 0, 7, 2, 7, 'white')
    elif v == 1:
        b.box(0, 4, 0, 11, 3, 9, 'white')
        b.box(0, 7, 0, 7, 10, 7, 'white')
        for sign in (-1, 1):
            b.box(sign*4, 7, 0, 1, 7, 5, 'white')
        b.box(0, 17, 0, 9, 1, 9, 'white')
    elif v == 2:
        b.box(0, 4, 0, 9, 2, 9, 'white')
        b.box(0, 6, 0, 7, 5, 7, 'white')
        b.box(0, 11, 0, 9, 5, 9, 'white',
              south='544444443 443333343 441111143 443333343 333333332')
    else:
        b.box(0, 4, 0, 13, 2, 9, 'white')
        b.box(0, 6, 0, 9, 10, 7, 'white')
        for sign in (-1, 1):
            b.box(0, 6, sign*4, 5, 10, 1, 'white')
        b.box(0, 16, 0, 7, 1, 7, 'white')

    y = (17, 18, 16, 17)[v]
    b.box(0, y, 0, 5, 1, 5, 'iron')
    b.box(0, y+1, 0, 7, 3, 7, 'white')
    b.box(0, y+4, 0, 5, 1, 5, 'white')
    if v != 2:
        b.box(0, y+5, 0, 3, 1, 3, 'white')

    if blades is not None:
        v = blades
    for sign in (-1, 1):
        def wing(x, z, w, d, dy=0, mat=FROST, **faces):
            b.box(sign*x, y+2+dy, sign*z, w, 1, d, mat, **faces)

        if v == 0:
            # The unlit paddle is a single moulding with a soft leading edge.
            if plain:
                wing(5, 0, 3, 3, mat='white', up='555 444 333')
                wing(11.5, 0, 10, 5, mat='white', up='''
                    6666655555 5555544444 4444444444 4444444443 3333333333''')
                wing(17, 0, 1, 3, mat='white', up='5 4 3')
            else:
                wing(5, 0, 3, 3)
                wing(11.5, 0, 10, 5)
                wing(17, 0, 1, 3)
                wing(10, 0, 9, 1, 1, LED, up='001234566')
        elif v == 1:
            # Swept blades, solid leading spars and offset trailing lips.
            wing(10, -1, 13, 1, mat='white')
            wing(7, 1, 7, 3)
            wing(13.5, 2, 6, 5)
            wing(17, 3, 1, 3)
            wing(12, 1, 7, 1, 1, LED, up='0123456')
        elif v == 2:
            # A stepped downturned tip. The underlapping tabs carry each fold.
            wing(7.5, 0, 8, 5)
            wing(13, 0, 5, 7, -1)
            wing(16, 0, 3, 5, -2)
            wing(14, 0, 1, 7, 0, LED, up='0 1 2 3 4 5 6')
        else:
            # Forked frame with a luminous rail and a frosted end vane.
            wing(5, 0, 3, 5, mat='white')
            wing(10, -2, 7, 1, mat=LED, up='0123456')
            wing(10, 2, 7, 1, mat='white')
            wing(15, 0, 3, 7)
            wing(17, 0, 1, 5)


def hoop(b, radius, height):
    # Connected, one-pixel stepped arcs. Each run ends where the next begins.
    arcs = [(5, 8), (8, 10), (10, 11), (11, 12)]
    if radius > 17:
        arcs.append((12, 13))
    q = arcs[-1][1]
    for i in (-1, 1):
        b.box(0, 5, i*radius, 11, height, 1, LIME)
        b.box(i*radius, 5, 0, 1, height, 11, LIME)
        for j in (-1, 1):
            for k, (start, end) in enumerate(arcs, 1):
                inner, outer = (start+end)/2, radius-k
                length = end-start+1
                # Give a shared diagonal pixel to just one of the two runs.
                cut = int(end == outer)
                b.box(i*inner, 5, j*outer, length, height, 1, LIME)
                b.box(i*outer, 5, j*(inner-cut/2), 1, height, length-cut, LIME)
            if radius-len(arcs) > q:
                b.box(i*q, 5, j*q, 1, height, 1, LIME)


def rotor(b, v, ring=True):
    radius = (17, 18, 19, 17)[v]
    thickness = 2 if v == 2 else 1
    if ring:
        hoop(b, radius, thickness)
    # Square drive socket, visible down to the base of the collar.
    s = 3 if v in (0, 2) else 4
    for side in (-1, 1):
        b.box(side*(s+1)/2, 4, 0, s, 4+thickness, 2*s+1, LIME)
        b.box(0, 4, side*(s+1)/2, 1, 4+thickness, s, LIME)
    for a in (44, 164, 284):
        def vane(start, end, back, front, dy=0):
            radial(b, a, (start+end)/2, 5+thickness+dy, (back+front)/2,
                   end-start+1, 1, front-back+1, LIME)
        if v == 0:
            vane(3, 6, -1, 1)
            vane(7, 16, -2, 1)
            vane(17, 17, -1, 0)
        elif v == 1:
            vane(4, 10, -1, 1)
            vane(11, 15, -1, 4)
            vane(16, 17, 0, 4)
            vane(18, 18, 0, 1)
        elif v == 2:
            vane(3, 7, -2, 2)
            vane(8, 15, -2, -2)
            vane(8, 15, 1, 2)
            vane(16, 18, -2, 2)
            vane(19, 19, -1, 1)
        else:
            vane(4, 16, -1, 1)
            vane(17, 17, 0, 0)
            vane(6, 14, 1, 3, 1)


def draw(b, key, v):
    (fan if key == 'fan' else rotor)(b, v)
