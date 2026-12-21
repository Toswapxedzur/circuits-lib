"""Electric drum winches. The cable pays out over the front of the drum."""

NAMES = ('Open drum', 'Raised spool', 'Low cradle', 'Twin post')


def draw(b, v, active):
    turns, size, axle, cable_x, frame, hook = (
        (9,  6, 13,  2, 'red',   'amber'),
        (7,  8, 15, -2, 'black', 'red'),
        (11, 6, 11,  3, 'blue',  'red'),
        (9,  8, 14,  0, 'amber', 'red'),
    )[v]
    radius = size//2
    z = -.5
    # Specular bands break at each turn of the steel cable.
    def cable(band):
        return [''.join(str(int(c)-2*(i%2)) for i in range(turns)) for c in band]

    b.box(0, axle-radius, z, turns, size, size, 'steel',
          up=cable('456543' if size == 6 else '44566543'),
          south=cable('455432' if size == 6 else '45554332'))
    for side in (-1, 1):
        b.box(side*(turns/2+.5), axle-radius-1, z, 1, size+2, size+2, 'iron')
        # One cheek carries the drive, the other just a bearing block.
        w = ((3, 2), (4, 2), (2, 2), (2, 2))[v][side == 1]
        x = side*(turns/2+1+w/2)
        d = (6, 6, 8, 4)[v]
        b.box(x, 4, z, w, axle-1, d, frame)
        b.box(side*(turns/2+1.5+w), axle-1, z, 1, 2, 2, 'steel')
        if v == 3:
            for end in (-3, 3):
                b.box(x, 4, z+end, w, 2, 2, frame)

    # Keep a clear gap at the throat of the J hook.
    if v == 2:
        b.box(0, 4, z, 13, 1, 8, frame)

    tip = 5 if v != 1 else 6
    direction = 1 if cable_x < 0 else -1
    b.box(cable_x, tip+5, radius, 1, axle+radius-tip-5, 1, 'steel')
    b.box(cable_x, tip+4, radius+1, 3, 1, 3, 'black')
    b.box(cable_x, tip+1, radius+1, 1, 3, 3, hook)
    b.box(cable_x+2*direction, tip, radius+1, 5, 1, 3, hook)
    b.box(cable_x+4*direction, tip+1, radius+1, 1, 2, 3, hook)
