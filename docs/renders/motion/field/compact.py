"""Blue micro servos with a nylon horn on an offset shaft.

SG90 case, mounting ears and output shaft
https://ozeki.hu/attachments/589/SG90MicroServo_datasheet.pdf
Single, double and cross horns
https://www.himodel.com/radios/Servo_Horn_Set_for_Towerpro_SG90.html
Hitec elongated and pierced horns, p. 147
https://www.multiplex-rc.de/userdata/files/MPX-Industriekatalog-2025--V03-Seiten-150-WEB72-EN.pdf#page=147
"""

NAMES = ('Single arm', 'Twin link', 'Cross', 'Long slot',
         'Bell crank', 'Tapered arm', 'T horn', 'Oval horn')


def draw(b, v, active):
    # B retains the Twin link from expansion/servo_a.py, including its paint.
    width, depth, height, x, z = (
        (13, 7, 11, -3, -3),
        (11, 7, 10,  2, -3),
        (13, 7, 12, -3, -3),
        (15, 9, 10,  3, -4),
        (11, 7, 12,  2, -4),
        (15, 7, 13, -4, -3),
        (13, 9, 10,  2, -4),
        (13, 7, 11,  3, -4),
    )[v]
    lid = 4 + height
    b.box(0, 4, z, width, height, depth, 'blue',
          south=['4'*(width-1)+'3'] + ['3'*(width-1)+'2']*(height-2) + ['2'*width])
    for sign in (-1, 1):
        mid = ['443']*((depth-5)//2)
        b.box(sign*(width/2+1.5), lid-2, z, 3, 1, depth-2, 'blue',
              up=['554'] + mid + ['403'] + mid + ['333'])
    b.box(0, lid, z, width, 2, depth, 'blue', south=['4'*(width-1)+'3', '1'*width])
    b.box(x, lid+2, z, 5, 1, 5, 'blue')
    b.box(x, lid+3, z, 3, 1, 3, 'white')

    y = lid + 4
    b.box(x, y, z, 3, 1, 3, 'white', up=('565 5s4 444', {'s':'43536A'}))

    def piece(u, t, w, d):
        if active:
            u, t, w, d = t, -u, d, w
        # One light field across the horn, including the webs between holes.
        paint = {} if v == 1 else dict(up=[
            ''.join('5' if u+i-w//2 + t+j-d//2 < 0 else '4' for i in range(w))
            for j in range(d)])
        b.box(x+u, y, z+t, w, 1, d, 'white', **paint)

    def arm(dx, dz, holes, slot=False):
        # The rails run from radius two through the last pin's retaining web.
        n = 2 * holes
        for side in (-1, 1):
            piece(dx*(1.5+holes) + abs(dz)*side, dz*(1.5+holes) + abs(dx)*side,
                  n if dx else 1, n if dz else 1)
        for r in range(n+1 if slot else 3, n+2, 2):
            piece(dx*r, dz*r, 1, 1)

    if v == 0:
        arm(1, 0, 3)
    elif v == 1:
        for side in (-1, 1):
            arm(side, 0, 2)
    elif v == 2:
        # Unequal spans make the quarter turn visible.
        for side in (-1, 1):
            arm(side, 0, 3)
            arm(0, side, 1)
    elif v == 3:
        arm(-1, 0, 3, slot=True)
    elif v == 4:
        arm(-1, 0, 2)
        arm(0, -1, 2)
    elif v == 5:
        arm(1, 0, 3)
        for side in (-1, 1):
            piece(1.5, 2*side, 6, 1)
    elif v == 6:
        arm(-1, 0, 3)
        for side in (-1, 1):
            arm(0, side, 2)
    else:
        for side in (-1, 1):
            arm(side, 0, 2)
            piece(0, 2*side, 9, 1)
            piece(0, 3*side, 5, 1)
    return x, y-1, z
