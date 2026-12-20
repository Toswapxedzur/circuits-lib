"""Loose leads for 6688. Coordinates in each harness are the snap centres."""
PARTS = {
    'jumper': ('Red and green jumper leads', 'loose', 11),
    'audio': ('Audio cable', 'loose', 11),
    'wire': ('Metal wire', 'loose', 11),
    'fiber': ('Optical fiber', 'loose', 11),
}

# Cool pearly core and the more saturated view through the cut ends.
CORE = '537796 6F91B2 8AAECE A6CBE0 CDE9EF E8FAFF FAFFFF'
END = '215877 3687A1 59ABC1 78D6E8 B2F4FA E0FFFF FFFFFF'


def terminal(b, v, x, z, color, direction=1):
    """Mirror the strain relief towards the cable. Return its exit point."""
    def mold(offset, w, d, y=4, h=2, mat=color, **faces):
        b.box(x, y, z + direction * offset, w, h, d, mat, **faces)

    if v == 0:  # Tapered paddle
        mold(-3, 5, 1)
        mold(.5, 7, 6)
        mold(4.5, 5, 2)
        mold(6, 3, 1)
        top, exit_z = 6, 6
    elif v == 1:  # Short reinforced square socket, separate crimp
        mold(0, 7, 7)
        mold(0, 5, 5, 6, 1)
        mold(4, 3, 1, mat='iron')
        mold(5, 3, 1)
        top, exit_z = 7, 5
    elif v == 2:  # Flat lug with exposed nickel washer and twin grip ribs
        mold(0, 7, 5)
        mold(-3, 5, 1)
        mold(0, 5, 5, 6, 1, 'steel', up='65554 54443 54443 54443 43332')
        mold(4.5, 5, 4)
        for i in (3, 5):
            mold(i, 5, 1, 6, 1)
        top, exit_z = 7, 6
    else:  # Narrow inline housing with a long flexible boot
        mold(0, 5, 7, 4, 3)
        mold(4, 5, 1, mat='iron')
        mold(6, 3, 3)
        top, exit_z = 7, 7
    b.stud(x, top, z)
    return (x, 5, z + direction * exit_z)


def jumper(b, v):
    for side, color in ((-1, 'green'), (1, 'red')):
        def snap(x, z, direction=1):
            return terminal(b, v, side*x, z, color, direction)

        if v == 0:  # Two matching coils side by side
            a, c = snap(15, -9), snap(5, -9)
            route = [(18, 5, 1), (18, 5, 7), (14, 5, 12), (7, 5, 12),
                     (2, 5, 8), (2, 5, 1)]
        elif v == 1:  # Opposed pairs, cables bowing out to either side
            a, c = snap(6, -12), snap(6, 12, -1)
            route = [(12, 5, -6), (16, 6, -3), (16, 6, 3), (12, 5, 6)]
        elif v == 2:  # Alternating ends on a pair of S bends
            a, c = snap(15, -12), snap(5, 12, -1)
            route = [(14, 5, -2), (7, 7, 2)]
        else:  # Nested leads, both sets of snaps accessible from the same end
            r = 6 if side < 0 else 14
            a, c = snap(r, -11), snap(-r, -11)
            route = [(r+2, 5, 0), (r+2, 5, r-3), (r-2, 5, r+1),
                     (2-r, 5, r+1), (-r-2, 5, r-3), (-r-2, 5, 0)]
        b.path([a, *((side*x, y, z) for x, y, z in route), c], color)


def wire(b, v):
    if v == 0:  # Unwound
        ends = [(-11, -9, 1), (11, -9, 1)]
        bend = [(-12, 5, 3), (-9, 5, 9), (-4, 5, 12),
                (4, 5, 12), (9, 5, 9), (12, 5, 3)]
    elif v == 1:  # Return bend, both terminals off to one side
        ends = [(-10, -11, 1), (-10, 11, -1)]
        bend = [(-7, 5, -3), (-1, 5, -3), (4, 5, -8), (10, 5, -8),
                (14, 5, -4), (14, 5, 4), (10, 5, 8), (4, 5, 8),
                (-1, 5, 3), (-7, 5, 3)]
    elif v == 2:  # One turn around the lugs, carried over the outgoing lead
        ends = [(-5, -3, 1), (5, -3, 1)]
        bend = [(-4, 5, 6), (1, 5, 10), (8, 5, 10), (13, 5, 5),
                (13, 5, -5), (8, 5, -11), (-8, 5, -11), (-13, 5, -5),
                (-13, 5, 5), (-8, 6, 10), (-3, 7, 10), (4, 6, 6)]
    else:  # Free-standing bridge between opposed ferrules
        ends = [(-10, 10, -1), (10, -10, 1)]
        bend = [(-10, 7, -1), (-6, 12, -3), (2, 13, -2), (8, 9, 1)]
    a, c = [terminal(b, v, x, z, 'green', d) for x, z, d in ends]
    b.path([a, *bend, c], 'steel')


def plug(b, v, x, z):
    """Stereo plug pointing right. Two black separators on the metal shaft."""
    def section(i, width, height, depth, material):
        b.box(x+i+(width-1)/2, 5-(height-1)//2, z, width, height, depth, material)

    if v == 0:
        section(-2, 2, 2, 3, 'white')
        section(0, 6, 3, 5, 'white')
    elif v == 1:  # Right angle elbow
        section(0, 6, 3, 5, 'white')
        b.box(x+1, 4, z+4, 3, 3, 3, 'white')
    elif v == 2:
        section(-2, 2, 2, 3, 'white')
        for i in range(6):
            section(i, 1, 3, 5 if i%2 else 3, 'white')
    else:
        section(-3, 3, 2, 1, 'iron')
        section(0, 2, 3, 3, 'white')
        section(2, 3, 3, 5, 'white')
        section(5, 1, 3, 5, 'steel')
    for i, w, mat in ((6, 2, 'steel'), (8, 1, 'black'), (9, 2, 'steel'),
                      (11, 1, 'black'), (12, 2, 'steel')):
        section(i, w, 1, 1, mat)
    return (x+1, 5, z+5) if v == 1 else (x-(3 if v == 3 else 2), 5, z)


def audio(b, v, clear=False):
    # Plug position, split, and the folded white cord between them.
    x, z, split, cord = [
        (2, -10, (-2, 5, 0), [(-9, 5, -10), (-14, 5, -6), (-14, 5, -2), (-10, 5, 0)]),
        (3, -11, (0, 5, 0), [(4, 5, -3)]),
        (2, -11, (0, 5, -1), [(-12, 5, -11), (-16, 5, -7), (-16, 5, 0),
                                (-12, 5, 4), (-8, 5, 4), (-4, 5, -1)]),
        (4, -12, (-1, 5, -2), [(-12, 5, -12), (-16, 5, -8), (-16, 5, 5),
                                 (-13, 5, 8), (-10, 5, 8), (-10, 5, 1), (-7, 5, -2)]),
    ][v]
    b.path([plug(b, v, x, z), *cord, split], 'white')
    if clear:
        # The three white conductors meet inside the transparent Y sleeve.
        b.box(split[0], 4, split[2], 3, 2, 3, 'glass',
              up='655 534 442', south='544 222')
    else:
        b.box(split[0], 4, split[2], 3, 2, 3, 'cream' if v == 0 else 'white')
    for s, color in ((-1, 'green'), (1, 'red')):
        snap = terminal(b, v, s*(5, 11, 5, 5)[v], 12, color, -1)
        b.path([split, (snap[0], 5, split[2]+3), snap], 'white')


def fiber(b, v):
    # Separate heights at every crossover. The chart shows bare ends.
    points = [
        [(-18, 5, 10), (-5, 5, 10), (5, 5, 8), (11, 5, 3), (11, 5, -5),
         (6, 5, -11), (-6, 5, -11), (-11, 5, -5), (-11, 5, 3),
         (-5, 6, 8), (5, 8, 10), (18, 5, 10)],
        [(-18, 5, -10), (-10, 5, -10), (-4, 5, -6), (4, 5, 6),
         (10, 5, 10), (15, 5, 8), (18, 5, 3), (18, 5, -3), (15, 5, -8),
         (10, 5, -10), (4, 6, -6), (-4, 8, 6), (-10, 5, 10), (-18, 5, 10)],
        [(-16, 5, 12), (-8, 5, 12), (-2, 5, 7), (2, 5, -7), (7, 5, -12),
         (13, 5, -12), (17, 5, -8), (17, 5, 8), (13, 5, 12), (7, 5, 12),
         (2, 6, 7), (-2, 8, -7), (-8, 5, -12), (-16, 5, -12)],
        [(-15, 5, 13), (-15, 5, -6), (-10, 5, -11), (10, 5, -11),
         (15, 5, -6), (15, 5, 5), (10, 5, 10), (-6, 5, 10),
         (-10, 5, 6), (-10, 5, -3), (-7, 5, -6), (7, 5, -6),
         (10, 5, -3), (10, 5, 2), (6, 5, 6), (0, 5, 6), (0, 5, 0)],
    ][v]
    if v < 2:
        for i in (0, -1):
            x, y, z = points[i]
            points[i] = (x + (.5 if x > 0 else -.5), y, z)
    b.path(points, CORE)
    for x, y, z in (points[0], points[-1]):
        if v == 3:
            b.box(x, 4, z + (.5 if z else -.5), 3, 2, 2, END)
        elif v == 2:
            b.box(x-1, 4, z, 3, 2, 3, 'white')
            b.box(x-3, 5, z, 1, 1, 1, END)
        else:
            b.box(x + (.5 if x > 0 else -.5), 4, z, 1, 2, 1, END)


def draw(b, key, v):
    {'jumper': jumper, 'wire': wire, 'audio': audio, 'fiber': fiber}[key](b, v)
