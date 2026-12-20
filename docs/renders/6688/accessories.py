"""Loose accessories from the 6688 parts chart. Coordinates in board pixels."""

PARTS = {
    'probe': ('Maze probe', 'loose', 11),
    'hooks': ('Metal hooks', 'loose', 11),
    'magnet': ('Magnet', 'loose', 11),
}


def _probe(b, v):
    # The metal contact is at the left. The opposite end receives a snap lead.
    if v == 0:  # Slim wand, with a pencil taper
        b.box(-17, 5, 0, 3, 1, 1, 'steel', up='655')
        b.box(-14, 4, 0, 3, 3, 3, 'white')
        b.box(-9, 4, 0, 7, 4, 5, 'white')
        b.box(-5, 4, 0, 1, 4, 5, 'red')
        b.box(6, 4, 0, 21, 4, 5, 'white')
        b.box(17, 4, 0, 1, 4, 3, 'white')
        b.stud(13, 8, 0)
    elif v == 1:  # Test pen, ribbed grip and guard
        b.box(-18, 6, 0, 5, 1, 1, 'steel', up='65544')
        b.box(-14, 5, 0, 3, 3, 3, 'iron')
        b.box(-11, 4, 0, 3, 5, 5, 'white')
        b.box(-8.5, 4, 0, 2, 6, 9, 'red')
        b.box(5, 4, 0, 25, 5, 5, 'white')
        for x in (-6, -3, 0, 3):
            b.box(x, 9, 0, 1, 1, 5, 'white', up='6 5 4 4 3')
        b.stud(14, 9, 0)
    elif v == 2:  # Flat paddle with a through-slot behind the socket
        b.box(-17, 4, 0, 5, 2, 1, 'steel')
        b.box(-12.5, 4, 0, 4, 3, 3, 'white')
        b.box(-6.5, 4, 0, 8, 3, 5, 'white')
        b.box(4.5, 4, 0, 14, 3, 7, 'white')
        b.box(7, 7, 0, 5, 1, 5, 'red')
        b.stud(7, 8, 0)
        for z in (-2.5, 2.5):
            b.box(14, 4, z, 5, 3, 2, 'white')
        b.box(17.5, 4, 0, 2, 3, 7, 'white')
    else:  # Chunky bevelled barrel and downturned writing tip
        b.box(-18, 4, 0, 1, 4, 1, 'steel')
        b.box(-15.5, 7, 0, 4, 1, 1, 'steel')
        b.box(-12, 6, 0, 3, 3, 3, 'iron')
        b.box(-9, 5, 0, 3, 5, 5, 'white')
        b.box(2, 4, 0, 19, 7, 5, 'white')
        for z in (-3, 3):
            b.box(2, 5, z, 19, 5, 1, 'white')
        b.box(12, 5, 0, 1, 5, 5, 'red')
        b.box(15, 5, 0, 5, 5, 5, 'white')
        b.stud(15, 10, 0)


# Warm nickel against the cooler snap hardware.
NICKEL = '403940 635D5F 867E7A ABA29A D1C7BB EFE4D8 FFFBF3'


def _hooks(b, v):
    # Two different throat sizes. Each hook runs from the shank to its open tip.
    for x, r in ((-9, 5), (7, 7)):
        if v == 0:  # Plain round wire with a diagonal tail
            a = r - 2
            b.path([(x + i, 5, j - 3) for i, j in (
                (-r-3, r+8), (-2, r), (2, r), (a, r-1), (r, 2),
                (r, -2), (a, 1-r), (2, -r), (-2, -r),
                (-a, 1-r), (-r, -2), (-r, 2))], NICKEL)
        elif v == 1:  # Square bent strap with a return lip
            b.box(x, 4, -r-2.5, 2*r+1, 2, 2, 'steel')
            b.box(x+r-0.5, 4, 2.5, 2, 2, 2*r+8, 'steel')
            b.box(x-r+0.5, 4, -3.5, 2, 2, 2*r-4, 'steel')
            b.box(x-r+2, 4, r-4.5, 5, 2, 2, 'steel')
        elif v == 2:  # Raised crook with a crimp sleeve at the heel
            b.box(x-2, 4, 10, 3, 2, 5, 'iron', up='554 443 333 554 443')
            b.path([(x+i, y, j-3) for i,y,j in (
                (-2,5,11), (-2,5,r+1), (r-2,7,r), (r,9,2),
                (r,11,-2), (r-2,12,-r), (2-r,12,-r), (-r,10,-2),
                (-r,9,1), (1-r,8,2))], NICKEL)
        else:  # Forged dogleg with a small open eye at the opposite end
            b.path([(x+i, 5, j-2) for i, j in (
                (2, r+4), (2, r+6), (1, r+7), (-1, r+7), (-2, r+6), (-2, r+3),
                (r, 0), (r, -r+3), (r-3, -r), (3-r, -r),
                (-r, 3-r), (-r, 0), (-r+3, 3))], 'steel')


FERRITE = '13121B 201F29 2A2832 37353D 514F59 716D7C 9997A9'


def _disc(b, y, h, profile, bore=(), material=FERRITE):
    """Half-widths from the centre outward. Merge runs for clean side faces."""
    r = len(profile)-1
    start = -r
    while start <= r:
        def span(z):
            return profile[abs(z)], bore[abs(z)] if abs(z) < len(bore) else -1
        outer, inner = span(start)
        stop = start + 1
        while stop <= r and span(stop) == (outer, inner):
            stop += 1
        spans = [(-outer, outer)] if inner < 0 else [(-outer, -inner-1), (inner+1, outer)]
        for left, right in spans:
            def shade(x, z):
                if x == -outer or z == -r or x == inner+1 and inner >= 0:
                    return '6' if z <= 0 else '5'
                if x == outer or z == r or x == -inner-1 and inner >= 0:
                    return '3'
                return '5' if x+z <= -r+2 else '4'
            top = [''.join(shade(x,z) for x in range(left,right+1))
                   for z in range(start,stop)]
            b.box((left+right)/2, y, (start+stop-1)/2,
                  right-left+1, h, stop-start, material, up=top)
        start = stop


def _magnet(b, v):
    puck = (10,10,10,10,9,9,8,7,6,5,3)
    if v == 0:  # Plain ferrite button
        _disc(b, 4, 6, puck)
    elif v == 1:  # Ring with a true through-bore
        _disc(b, 4, 5, puck, (4,4,4,3,2))
    elif v == 2:  # Stepped pot with a nickel keeper under the ferrite
        _disc(b, 4, 2, puck, material='iron')
        _disc(b, 6, 5, (8,8,8,7,7,6,5,4,2))
    else:  # Two opposed flats and a recessed centre
        profile = (10,10,10,10,9,9,8,7,6)
        _disc(b, 4, 4, profile)
        _disc(b, 8, 2, profile, (6,6,6,5,4,3,2))


def draw(b, key, v):
    {'probe': _probe, 'hooks': _hooks, 'magnet': _magnet}[key](b, v)
