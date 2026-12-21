"""Hobby servos with a nylon horn on an offset output spline."""

NAMES = ('Long arm', 'Twin link', 'Short arm', 'Wide yoke')


def draw(b, v, active):
    width, depth, height, x, z, holes, twin = (
        (13, 7, 12, -3, -2, 3, False),
        (11, 7, 10,  2, -3, 2, True),
        (11, 7, 13,  2, -3, 2, False),
        (13, 9,  9, -3, -3, 2, True),
    )[v]
    lid = 4 + height
    b.box(0, 4, z, width, height, depth, 'blue',
          south=['4'*(width-1)+'3'] + ['3'*(width-1)+'2']*(height-2) + ['2'*width])
    # Mounting tabs sit just below the gearbox lid.
    for sign in (-1, 1):
        b.box(sign*(width/2+1.5), lid-2, z, 3, 1, depth-2, 'blue',
              up=['554']+['443']*((depth-5)//2)+['403']+['443']*((depth-5)//2)+['333'])
    b.box(0, lid, z, width, 2, depth, 'blue', south=['4'*(width-1)+'3','1'*width])
    b.box(x, lid+2, z, 5, 1, 5, 'blue')
    b.box(x, lid+3, z, 3, 1, 3, 'white')
    y = lid+4
    b.box(x, y, z, 3, 1, 3, 'white', up=('565 5s4 444', {'s':'43536A'}))

    # Each pair of rails has real openings for pushrod pins.
    def piece(u, t, w, d):
        if active:
            b.box(x+t, y, z-u, d, 1, w, 'white')
        else:
            b.box(x+u, y, z+t, w, 1, d, 'white')

    for side in ((-1, 1) if twin else ((1,) if x < 0 else (-1,))):
        if v == 3:
            piece(side*2, 0, 1, 5)
        start = 1.5 + (v == 3)
        for t in (-1, 1):
            piece(side*(start+holes), t, 2*holes, 1)
        for k in range(holes):
            piece(side*(start+1.5+2*k), 0, 1, 1)
