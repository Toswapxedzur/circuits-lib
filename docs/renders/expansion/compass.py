"""Pocket compasses. Only the balanced magnet moves on the central pin."""
from math import cos, radians, sin

NAMES = ('Brass case', 'Field compass', 'Steel rim', 'Pocket tile')


def housing(b, radius, cut, height, case, face):
    # Trim the corners in symmetric rows. Keep the rim and scale on the same
    # surface, leaving the full dial clear for the turn of the needle.
    def inside(i, j, inset):
        return (max(abs(i), abs(j)) <= radius-inset and
                abs(i)+abs(j) <= 2*radius-cut-inset)

    def mark(i, j):
        if not inside(i, j, 1):
            return '5' if i+j < 0 else '3'
        if not i or not j:
            if max(abs(i), abs(j)) >= radius-2:
                return 'r' if j < 0 else 'w'
        if abs(i) == abs(j) == radius-3:
            return 't'
        return 's' if i+j < -radius//2 else 'f'

    def strip(z, w, d):
        rows = [''.join(mark(i, j) for i in range(-(w//2), w//2+1))
                for j in range(z-d//2, z+d//2+1)]
        b.box(0, 4, z, w, height, d, case, up=(rows, face))

    strip(0, 2*radius+1, 2*(radius-cut)+1)
    for k in range(cut):
        for sign in (-1, 1):
            strip(sign*(radius-k), 2*(radius-cut+k)+1, 1)


def needle(b, y, reach, angle, cap):
    # A one-pixel bearing lifts the magnet clear of the painted dial.
    b.box(0, y, 0, 1, 1, 1, 'steel')
    tones = {'p': cap, 'r': 'FC3427', 's': 'B62121', 'w': 'F8FCFF', 'g': 'BCCBDF'}
    b.blade(0, y+1, 0, 3, 1, 5, 'white', angle,
            up=(['rrr', 'rrs', 'gpg', 'wwg', 'wwg'], tones),
            east=(['ssggg'], tones), west=(['gggss'], tones), north=(['sss'], tones))
    length = reach-2
    for sign, paint in ((-1, 'red'), (1, 'white')):
        z = sign*(2.5+length/2)
        b.blade(-z*sin(radians(angle)), y+1, z*cos(radians(angle)),
                1, 1, length, paint, angle, up=['4' if sign < 0 else '6']*length)


def draw(b, v, active):
    radius, cut, height, case, sky, ground, cap = (
        (7, 4, 3, 'gold', '223A55', '182F48', 'FFBD32'),
        (7, 0, 2, 'white', '19565C', '10434A', 'FFCD41'),
        (7, 3, 4, 'steel', '364660', '27364E', 'FFBC3B'),
        (6, 1, 2, 'black', '244976', '18385F', 'F1BD41'),
    )[v]
    housing(b, radius, cut, height, case,
            dict(r='FF6A52', w='F8F4D6', t='97B2C5', s=sky, f=ground))
    needle(b, 4+height, radius-2, 58 if active else 0, cap)
