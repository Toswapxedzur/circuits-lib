"""Two wheelsets turn below a common body pivot.

H frame, inboard axle boxes, side bearers and centre pivot
https://www.thecontactpatch.com/rail/r1114-railway-suspension
Paired cross beams and axle suspension
https://www.ejrcf.or.jp/jrtr/jrtr18/pdf/f52_technology.pdf#page=4
"""
from materials import BLUE, ALLOY, IRON, ORANGE

BASE = 'loose'
EYE = (46, 77, 103)
NAMES = ('H frame', 'End ties', 'Twin beams', 'Side bearers',
         'Plate frame', 'Low cradle', 'Top rails', 'Centre spine')


def journal(b, x, z):
    # A six-pixel window clears the four-pixel shaft even at 45 degrees.
    for s in (-1, 1):
        b.box(x + s*4, 17, z, 2, 6, 6, ALLOY,
              south='54 43 43 33 32 21')
    b.box(x, 23, z, 10, 2, 6, ALLOY, south='6555544443 4433333332',
          up='6655554444 5555544443 5555444443 5554444443 5544444443 4443333332')
    b.box(x, 15, z, 10, 2, 6, ALLOY, south='4444333332 3222222221')


def bolster(b, y, width, depth, h, mat):
    # Rectangular stock around the vertical kingpin.
    for s in (-1, 1):
        b.box(0, y, s*(depth+6)/4, width, h, (depth-6)//2, mat)
        b.box(s*(width+6)/4, y, 0, (width-6)//2, h, 6, mat)


def draw(b, v):
    # Wheel A centres sit at z = +/-19.5. Its inboard flanges start at
    # +/-15, one pixel beyond the outer faces of these journals.
    axle = 24 if v in (2, 4, 7) else 18
    for x in (-axle, axle):
        for z in (-11, 11):
            journal(b, x, z)

    if v == 7:
        # Portal beams bridge the axles and support a single central beam.
        for x in (-axle, axle):
            b.box(x, 25, 0, 8, 4, 28, BLUE)
        bolster(b, 25, 2*axle-8, 10, 4, BLUE)
        top = 29
    else:
        top = (24, 24, 25, 24, 23, 19, 29)[v]
        for s in (-1, 1):
            z = 11*s
            if v == 6:
                b.box(0, 25, z, 2*axle+10, 4, 6, BLUE)
            elif v == 5:
                b.box(0, 15, z, 2*axle-10, 4, 6, BLUE)
            else:
                b.box(0, 17, z, 2*axle-10, top-17, 6, BLUE)
            if v == 1:
                b.box(s*(axle+7), 19, 0, 4, 5, 28, BLUE)
            if v == 2:
                b.box(7*s, 19, 0, 4, 6, 16, BLUE)
            if v == 3:
                b.box(0, 24, z, 10, 3, 6, IRON)
                b.box(0, 27, z, 10, 1, 6, ALLOY)

        if v == 2:
            bolster(b, 19, 10, 10, 6, BLUE)
        else:
            width = (12, 10, None, 16, 2*axle-10, 14, 12)[v]
            h = (6, 5, None, 7, 3, 4, 4)[v]
            bolster(b, top-h, width, 16, h, BLUE)

    # Lift the pivot clear of the axle boxes on the dropped frame.
    height = 8 if v == 5 else 3
    bolster(b, top, 10, 10, height, ORANGE)
    bolster(b, top+height, 10, 10, 1, ALLOY)

    for e in b.data['elements']:
        x, y, z = e['from']
        r, t, d = e['to']
        assert max(abs(z), abs(d)) < 15
        for a in (-axle, axle):
            assert max(x-a, a-r, y-20, 20-t) >= 3
        assert max(x, -r, z, -d) >= 3
