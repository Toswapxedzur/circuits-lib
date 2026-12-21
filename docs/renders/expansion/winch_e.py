"""Small gearmotor winches with braided rope and a metal end fitting."""
NAMES = ('Tow eye', 'Guide bar', 'Left hoist', 'Right hoist')


def draw(b, v, active):
    motor_side, width, y, size, line, frame, rope = (
        (-1, 7, 7, 7,  1, 'red', 'cream'),
        ( 1, 9, 6, 5, -1, 'black', 'gold'),
        (-1, 7, 10, 5,  3, 'blue', 'gold'),
        ( 1, 7, 10, 7, -3, 'red', 'cream'),
    )[v]
    x = -motor_side * 2
    z = -1
    axle = y + size//2
    # The motor and drum share an axle between two upright bearings.
    for side in (-1, 1):
        b.box(x+side*(width+1)/2, y-1, z, 1, size+2, size+2, frame)
        bearing = x+side*(width+3)/2
        b.box(bearing, 4, z, 1, axle-1, 5, 'iron')
        if side == motor_side:
            length = 5 if width == 7 else 4
            b.box(bearing+side*(length+1)/2, axle-2, z, length, 5, 5, 'steel',
                  south=[c*length for c in '45432'])
            b.box(bearing+side*(length+1), axle-1, z, 1, 3, 3, 'black')
        else:
            b.box(bearing+side, axle-1, z, 1, 3, 3, 'steel')

    def winding(band):
        return [''.join(str(int(c)-2*(i%2)) for i in range(width)) for c in band]

    b.box(x, y, z, width, size, size, rope,
          up=winding('46543' if size == 5 else '4565443'),
          south=winding('45432' if size == 5 else '4554432'))
    # A short stretch pays out over the leading edge of the drum.
    edge = z + size//2
    level = y + size - 1
    b.box(line, level, (edge+1+5)/2, 1, 1, 5-edge, rope)
    if v < 2:
        # Wide square towing eye at the end of the rope.
        b.box(line, 8, 5, 1, level-8, 1, rope)
        b.box(line, 7, 5, 5, 1, 3, 'iron')
        for side in (-1, 1):
            b.box(line+side*2, 5, 5, 1, 2, 3, 'steel')
        b.box(line, 4, 5, 5, 1, 3, 'steel')
        if v == 1:
            # Fairlead under the line between the two bearing plates.
            b.box(x, level-1, 3, width+4, 1, 1, 'steel')
            for side in (-1, 1):
                b.box(x+side*(width+3)/2, level-1, 2, 1, 1, 1, 'iron')
    else:
        b.box(line, 10, 5, 1, level-10, 1, rope)
        b.box(line, 9, 5, 3, 1, 3, 'iron')
        b.box(line, 6, 5, 1, 3, 3, 'steel')
        b.box(line+motor_side*2, 5, 5, 5, 1, 3, 'steel')
        b.box(line+motor_side*4, 6, 5, 1, 2, 3, 'steel')
