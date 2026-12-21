"""Two-position panel rockers in inset rectangular bezels."""
from knife_a import tilt

NAMES = ('Red paddle', 'Mini rocker', 'Wide paddle', 'Tall bezel')


def draw(b, v, active):
    # The pivot is captured by the two long lips. Leave a deep recess
    # so that either pressed end can travel beneath the rim.
    length, depth, angle, floor, frame, paddle = (
        (11, 5, 20, 6, 'black', 'red'),
        ( 9, 5, 24, 5, 'white', 'black'),
        (13, 7, 17, 6, 'black', 'green'),
        (11, 7, 23, 8, 'iron',  'black'),
    )[v]
    w, d = length+4, depth+2
    b.box(0, 4, 0, w, floor-4, d, frame, up=['0'*w]*d)
    for side in (-1, 1):
        b.box(0, floor, side*(d-1)/2, w, 4, 1, frame)
        b.box(side*(w-1)/2, floor, 0, 1, 4, depth, frame)

    # The I/O marks are part of the moving face.
    rows = [list('.'*length) for _ in range(depth)]
    for j, ring in enumerate(('***','*.*','***')):
        row = rows[depth//2-1+j]
        row[2] = '*'
        row[-4:-1] = ring
    tilt(b, (0, floor+4), angle if active else -angle,
         0, floor+2, 0, length, 4, depth, paddle,
         up=([''.join(row) for row in rows], {'*':'F6FBFF'}))
