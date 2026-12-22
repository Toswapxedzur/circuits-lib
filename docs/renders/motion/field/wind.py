"""Wind speed sensors on the three-contact teal board.

The four tangential cups follow the Robinson instrument. The classroom rotor
has one contrasting cup for counting turns. The other heads use pitched blades
on a single shaft, with a stationary rim on the last vane.
https://collections.whipplemuseum.cam.ac.uk/objects/12294/
https://www.haines.com.au/anemometer.html
https://www.youngusa.com/product/gill-propeller-anemometer/
https://www.testo.com/en-UK/products/flow-measurement/vane-anemometers/testo-417-0563-0417/p/0563-0417
"""

NAMES = ('Four cups', 'Counting cup', 'Copper bowls', 'Short scoops',
         'Long blades', 'Broad blades', 'Updraft', 'Guarded vane')


def radial(b, y, z, turn, upright=False):
    """Place boxes in radial, tangential and shaft coordinates, in whole texels."""
    def place(r, t, a, w, d, h, material, **faces):
        for _ in range(turn):
            r, t, w, d = -t, r, d, w
        if upright:
            b.box(r, int(y + .5 + t - d/2), z+a, w, d, h, material, **faces)
        else:
            b.box(r, int(y + .5 + a - h/2), z+t, w, h, d, material, **faces)
    return place


def mast(b, y, width, body):
    b.box(0, 4, -4, 9, 2, 7, 'teal')
    b.box(0, 6, -4, width, y-9, width, body)
    b.box(0, y-3, -4, 3, 2, 3, 'steel')


def cups(b, v):
    # Height, reach, bowl half-width and depth of the open rim.
    y, reach, radius, depth, surface, post = (
        (17, 9, 3, 3, 'black', 'white'),
        (20, 9, 2, 2, 'white', 'iron'),
        (21, 10, 3, 3, 'copper', 'iron'),
        (14, 7, 2, 4, 'black', 'steel'),
    )[v]
    mast(b, y, 3 if v == 2 else 5, post)
    first = len(b.data['elements'])
    b.box(0, y-1, -4, 3, 3, 3, 'iron' if v == 2 else 'black')
    b.box(0, y+2, -4, 1, 1, 1, 'steel')
    for i in range(4):
        place = radial(b, y, -4, i)
        colour = 'red' if v == 1 and i == 0 else surface
        arm = reach-radius-2
        place(1.5+arm/2, 0, 0, arm, 1, 1, 'steel')
        # Recess the shaded inside face behind a hollow, clipped-corner lip.
        inner = radius-1
        span = 2*inner+1
        shade = ['1'*span]*inner + ['2'*span]*(inner+1)
        opening = ('south', 'west', 'north', 'east')[i]
        place(reach, -2, 0, span, 1, span, colour, **{opening: shade})
        t = (depth-3)/2
        for side in (-1, 1):
            place(reach+side*radius, t, 0, 1, depth, span, colour)
            place(reach, t, side*radius, span, depth, 1, colour)
            # The step down into the bowl joins the back to all four walls.
            place(reach+side*inner, -1, 0, 1, 1, span-2, colour)
            place(reach, -1, side*inner, span-2, 1, 1, colour)
            for top in (-inner, inner):
                place(reach+side*inner, t, top, 1, depth, 1, colour)
    return first, (0, y+.5, -4), 'Y'


def guard(b, y, z):
    # Four arcs with shared corners. The fixed rim clears the swept blade tips.
    for i in range(4):
        place = radial(b, y, z, i, True)
        place(10, 0, 0, 1, 9, 5, 'iron')
        for side in (-1, 1):
            place(9, side*5, 0, 1, 3, 5, 'iron')
            place(8, side*6.5, 0, 1, 2, 5, 'iron')
        place(7, 7, 0, 1, 1, 5, 'iron')


def propeller(b, v):
    y, z, length, colour = (
        (17, -1, 8, 'white'),
        (16, -1, 7, 'black'),
        (15, -4, 9, 'white'),
        (16, -1, 6, 'white'),
    )[v-4]
    upright = v != 6
    if upright:
        b.box(0, 4, -4, 9, 2, 9, 'teal')
        b.box(0, 6, -7, 3, y-8, 3, 'steel')
        b.box(0, y-2, -6.5, 5, 5, 6, 'white' if v == 5 else 'iron')
        b.box(0, y-1, -3, 3, 3, 1, 'steel')
        if v == 7:
            guard(b, y, z)
    else:
        mast(b, y, 5, 'iron')
    first = len(b.data['elements'])
    head = radial(b, y, z, 0, upright)
    head(0, 0, 0, 5, 5, 3, 'black' if colour == 'white' else 'iron')
    head(0, 0, 2, 3, 3, 1, 'steel')
    # Adjacent strips step aft across the chord to show the blade pitch.
    for i in range(4):
        blade = radial(b, y, z, i, upright)

        def strip(start, size, offset, width, height, thickness):
            blade(start+(size-1)/2, offset, height, size, width, thickness, colour)

        strip(3, length, 0, 1, 0, 3)
        width = 2 if v in (5, 7) else 1
        for sign in (-1, 1):
            strip(3, length-1, sign*(width+1)/2, width, sign*.5, 2)
        if v in (5, 6):
            strip(5, length-2, width+1, 1, 1, 1)
    return first, (0, y+.5, z), 'Z' if upright else 'Y'


def draw(b, v):
    return cups(b, v) if v < 4 else propeller(b, v)
