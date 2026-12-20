"""Yellow stand kit. All four heads, shafts and feet share the same two joints."""

PARTS = {
    'standtop': ('Stand top', 'loose', 11),
    'standshaft': ('Stand shaft', 'loose', 11),
    'standbase': ('Triangular base', 'loose', 11),
}

YELLOW = '844210 BC6809 E49208 F3AB0D FFC420 FFD64A FFEA89'


def snaps(b, points, bottom, top):
    for x, z in points:
        b.stud(x, top, z)
        for s in (-1, 1):
            b.box(x + 2*s, bottom-1, z, 1, 1, 5, 'steel')
            b.box(x, bottom-1, z + 2*s, 3, 1, 1, 'steel')


def head(b, v):
    # Two cheeks straddle the 3-wide eye. The pin lies along Z at y=7.5.
    for s in (-1, 1):
        width = (5, 7, 5, 7)[v]
        b.box(0, 4, 2*s, width-2, 1, 1, YELLOW)
        b.box(0, 5, 2*s, width, 7, 1, YELLOW)
        b.box(0, 6, 3*s, 3, 3, 1, 'steel', south='566 213 234')
    b.box(0, 6, 0, 3, 3, 3, 'steel')
    # Flat top surfaces keep the snap-on motor clear. A small recessed
    # centre mark corresponds to the moulding dimple in the parts photo.
    def pad(x, z, w, d, y=12, h=2, dimple=False):
        face = {}
        if dimple:
            rows = ['.'*w]*d
            rows[d//2] = '.'*(w//2)+'0'+'.'*(w//2)
            rows[d//2+1] = '.'*(w//2)+'5'+'.'*(w//2)
            face['up'] = rows
        b.box(x, y, z, w, h, d, YELLOW, **face)

    if v == 0:  # Waisted strap, stepped corners
        pad(0, 0, 9, 9, dimple=True)
        for s in (-1, 1):
            pad(s*6.5, 0, 4, 5)
            pad(s*12, 0, 7, 7)
            pad(s*16, 0, 1, 5)
    elif v == 1:  # Open ladder
        pad(0, 0, 7, 11, dimple=True)
        for s in (-1, 1):
            pad(s*12, 0, 9, 9)
            pad(0, s*6, 5, 1)
            for k in (-1, 1):
                pad(s*5.5, k*2.5, 4, 2)
    elif v == 2:  # Ribbed channel with a broad pivot boss
        pad(0, 0, 33, 7, 13, 1, True)
        pad(0, 0, 11, 7, 12, 1)
        for s in (-1, 1):
            pad(0, s*4, 11, 1)
            pad(0, s*5, 7, 1)
            pad(s*13, 0, 7, 7, 12, 1)
            pad(s*7.5, 0, 4, 3, 11, 2)
    else:  # Dropped pivot and raised ears
        pad(0, 0, 7, 7, 12, 3, True)
        for s in (-1, 1):
            pad(5*s, 0, 3, 5, 13, 3)
            pad(7*s, 0, 1, 5, 14, 3)
            pad(12*s, 0, 9, 7, 15, 2)
            for k in (-1, 1):
                pad(12*s, 4*k, 5, 1, 15, 2)
    snaps(b, [(-12, 0), (12, 0)], 15 if v == 3 else 12, 17 if v == 3 else 14)


def shaft(b, v):
    # Laid down like the parts chart: +X becomes up and Y becomes Z.
    # At left, a 6-long peg fits the base up to its stop. At right, the
    # through-eye centred on x=19 wraps the pin in the head.
    def span(first, last, h, d, y=None, z=0, **faces):
        b.box((first+last)/2, 7-h//2 if y is None else y, z,
              last-first+1, h, d, YELLOW, **faces)

    span(-22, -17, 3, 3)
    span(-16, -15, 5, 5)
    if v == 0:  # Smooth rod with a flared neck
        span(-14, 13, 3, 3, up=['5'*13+'4'*15, '4'*28, '3'*28])
        span(14, 15, 3, 5)
    elif v == 1:  # I-section, solid ends
        span(-14, 11, 3, 1)
        for y in (5, 9):
            span(-14, 11, 1, 3, y)
        span(12, 13, 5, 5)
        span(14, 15, 3, 3)
    elif v == 2:  # Twin spars held by a central tie
        for s in (-1, 1):
            span(-14, 14, 3, 1, z=2*s)
        span(-1, 1, 3, 3)
        span(15, 15, 3, 5)
    else:  # Sliding inner rod and ribbed locking ferrule
        span(-14, -3, 5, 5)
        span(-2, 2, 7, 7, up=['54543']*7, south=['43432']*7)
        span(3, 15, 3, 3)
    span(16, 17, 3, 5, east=['21012']*3)
    span(21, 22, 3, 5, west=['11011']*3)
    for s in (-1, 1):
        span(18, 20, 3, 2, z=2.5*s)
        if v in (1, 3):
            span(16, 17, 3, 1, z=s*3)
            span(21, 22, 3, 1, z=s*3)


def foot(b, v):
    # Each course spans a range of Z rows, with the same white skirt and
    # yellow deck. The snap positions use the standard 12-unit tee pitch.
    def course(back, front, width, x=0):
        z, depth = (back+front)/2, front-back+1
        b.box(x, 5, z, width, 2, depth, 'white')
        b.box(x, 7, z, width, 2, depth, YELLOW, up=['4'*width]*depth)

    if v == 0:  # Notched delta
        for back, front, width in [(-16,-16,5), (-15,-12,9), (-11,-9,13),
                                   (-8,-7,15), (-6,-5,23), (-4,-3,29),
                                   (-2,2,33), (3,3,31)]:
            course(back, front, width)
        course(4, 4, 9)
        for s in (-1, 1):
            course(4, 4, 7, 11*s)
    elif v == 1:  # Three separate landing pads and a Y-shaped web
        course(-16, -9, 9)
        course(-8, -6, 7)
        course(-5, -3, 15)
        course(-2, 1, 15)
        for s in (-1, 1):
            course(-4, 4, 9, s*12)
    elif v == 2:  # Punched side windows
        course(-16, -13, 9)
        course(-12, -10, 13)
        course(-9, -8, 19)
        course(-7, -4, 9)
        for s in (-1, 1):
            course(-7, -6, 5, s*10)
            course(-5, -4, 7, s*11)
        course(-3, 3, 33)
        course(4, 4, 29)
    else:  # Wide crossbar with a recessed centre front
        course(-16, -15, 7)
        course(-14, -10, 9)
        course(-9, -7, 15)
        course(-6, -5, 21)
        course(-4, 0, 33)
        for s in (-1, 1):
            course(1, 2, 11, s*11)
            course(3, 4, 9, s*12)
    snaps(b, [(-12, 0), (12, 0), (0, -12)], 5, 9)

    # The mouth is always 3 x 3 with six units of usable depth.
    def collar(y, h, size):
        t = (size-3)//2
        offset = (size+3)/4
        for s in (-1, 1):
            inside = 'east' if s < 0 else 'west'
            b.box(offset*s, y, -4, t, h, size, YELLOW, **{inside: ['1'*size]*h})
            inside = 'south' if s < 0 else 'north'
            b.box(0, y, -4+offset*s, 3, h, t, YELLOW, **{inside: ['000']*h})

    if v == 0:
        collar(9, 6, 5)
        for s in (-1, 1):
            b.box(3*s, 9, -4, 1, 4, 1, YELLOW)
            b.box(0, 9, -4+3*s, 1, 4, 1, YELLOW)
    elif v == 1:
        collar(9, 2, 7)
        collar(11, 3, 5)
        collar(14, 1, 7)
    elif v == 2:
        collar(9, 6, 5)
        for s in (-1, 1):
            b.box(3.5*s, 9, -4, 2, 4, 3, YELLOW)
            b.box(0, 9, -4+3.5*s, 3, 3, 2, YELLOW)
    else:
        collar(9, 2, 9)
        collar(11, 2, 7)
        collar(13, 2, 5)


def draw(b, key, v):
    {'standtop': head, 'standshaft': shaft, 'standbase': foot}[key](b, v)
