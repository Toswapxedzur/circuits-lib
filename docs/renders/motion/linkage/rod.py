"""Two bushed eyes on a connecting rod. Length measures pin centre to centre."""
from materials import ALLOY, IRON, ORANGE
import rims

NAMES = ('Flat bar', 'I-beam', 'Tapered', 'End relief',
         'Slim bar', 'H-beam', 'Drilled', 'Sleeve')


def eye(b, x, radius, metal):
    start = len(b.data['quads'])
    rims.ring(b, 4, 3, -2, 2, ORANGE, skin=False)
    rims.ring(b, radius, 4, -2, 2, metal, lining=False)
    for face in b.data['quads'][start:]:
        for p in face['corners']:
            p[0] += x


def draw(b, v, length=36):
    assert 0 <= v < len(NAMES) and length >= 24 and length % 2 == 0
    metal = IRON if v in (1, 3, 4, 7) else ALLOY
    left = 6 if v in (1, 2, 3, 5) else 5
    right = length - 5
    eye(b, 0, left, metal)
    eye(b, length, 5, metal)

    def bar(a, end, shades, depth=2, bottom=None, z=0, mat=metal):
        # The same quiet highlight crosses all adjacent sections of the beam.
        h = len(shades)
        if bottom is None:
            bottom = -h // 2
        art = [''.join(str(int(c) + (length//3 <= x < length//3+3))
                       for x in range(a, end)) for c in shades]
        b.box((a+end)/2, 20+bottom, z, end-a, h, depth, mat,
              south=art, north=[row[::-1] for row in art])

    if v == 0:
        bar(left, right, '5432')
    elif v == 4:
        bar(left, left+3, '5442', 4)
        bar(left+3, right-3, '53')
        bar(right-3, right, '5442', 4)
    elif v == 7:
        # Opposed rod ends and the wider flats of the adjustment sleeve.
        bar(left, left+5, '53', mat=ALLOY)
        bar(left+5, right-5, '544332', 4)
        bar(right-5, right, '53', mat=ALLOY)
    else:
        # A four-pixel neck sits entirely on the flat of either octagon.
        a, end = left+1, right-1
        bar(left, a, '5432', 4)
        bar(end, right, '5432', 4)
        if v == 1:
            bar(a, end, '54', 4, 2)
            bar(a, end, '3221')
            bar(a, end, '32', 4, -4)
        elif v == 2:
            first = a + (end-a)//4
            last = a + (end-a)//2
            bar(a, first, '54443332', 3)
            bar(first, last, '544332', 3)
            bar(last, end, '5432', 3)
        elif v == 5:
            # Turn the section through 90 degrees, leaving both edges grooved.
            for z in (-1.5, 1.5):
                bar(a, end, '544332', 1, z=z)
            bar(a, end, '32')
        else:
            # Leave real openings through the web, with continuous edge rails.
            if v == 3:
                holes = [(a+2, a+6)]
                bar(a, end, '54', 3, 2)
                bar(a, end, '32', 3, -4)
                web = '4433'
            else:
                count = (end-a)//6
                first = (a+end)//2 - 3*count + 2
                holes = [(x, x+2) for x in range(first, first+6*count, 6)]
                bar(a, end, '54', 3, 1)
                bar(a, end, '32', 3, -3)
                web = '43'
            for low, high in holes:
                bar(a, low, web, 3)
                a = high
            bar(a, end, web, 3)
