"""Top-contact rails alongside the selected concrete ties, viewed from +Z.

Network Rail shows the raised conductor, insulating pots and sliding top shoe.
https://www.networkrail.co.uk/our-work/looking-after-the-railway/track/third-rail/
Tie extensions, insulated brackets and rail sections
https://onlinepubs.trb.org/onlinepubs/tcrp/tcrp_rpt_170_appendices_a-d.pdf#page=252
https://link.springer.com/article/10.1007/s40864-021-00142-x

Copper picks out the power bar. The bright steel cap is the shoe's wear face.
The side board sits outside the sweep of 24B, leaving the top open.
"""
from materials import ALLOY, BLUE, CHALK, IRON
from railway import track

BASE = 'loose'
EYE = (53, 54, 100)
NAMES = ('Pot seats', 'Flat bar', 'Deep web', 'Twin webs',
         'Side clips', 'Insulated bar', 'Side board', 'Feed lug')
CONTACT = 20


def seat(b, x, v, height):
    depth = 12 if v == 6 else 8
    b.box(x, 4, 26+depth/2, 6, 4, depth, BLUE)
    # A broad, ribbed foot carries the narrower neck of the insulator.
    b.box(x, 8, 30, 8, 2, 8, 'red')
    b.box(x, 10, 30, 5, height-12, 5, 'red')
    b.box(x, height-2, 30, 8, 2, 8, 'red')
    if v == 4:
        for side in (-1, 1):
            b.box(x, height, 30+side*4, 6, 3, 2, IRON)
            b.box(x, height+2, 30+side*2.5, 6, 1, 1, ALLOY)
    if v == 6:
        b.box(x, 8, 36, 4, 7, 2, BLUE)


def draw(b, v, sections=1):
    """Repeat complete six-pitch track units with one continuous conductor."""
    assert sections >= 1
    length = 72*sections
    bottom = (14, 16, 13, 14, 14, 14, 14, 14)[v]
    for i in range(sections):
        offset = 72*i - (length-72)//2
        start = len(b.data['elements'])
        track.draw(b, 0, rectangular_concrete=True)
        for e in b.data['elements'][start:]:
            for corner in ('from', 'to'):
                e[corner][0] += offset
        for x in ((-30, -6, 18) if v in (1, 5) else (-30, 30) if v==2 else (-18, 18)):
            seat(b, x+offset, v, bottom)

    def bar(y, z, h, d, mat):
        b.box(0, y, z, length, h, d, mat,
              south=['4'*length]+['3'*length]*(h-1))

    if v in (1, 5):
        bar(bottom, 30, 18-bottom, 4, 'copper')
    else:
        bar(bottom, 30, 1, 6, IRON)
        if v == 3:
            for z in (28.5, 31.5):
                bar(bottom+1, z, 17-bottom, 1, 'copper')
        else:
            bar(bottom+1, 30, 17-bottom, 2 if v == 2 else 4, 'copper')
    if v == 3:
        for x in (-30,-6,6,30):b.box(x,15,33,3,3,2,IRON)
    if v == 5:
        for z in (27, 33):
            bar(bottom, z, 5, 2, 'red')
    if v == 6:
        bar(15, 36, 7, 2, CHALK)
    if v == 7:
        b.box(0, 15, 36, 10, 3, 8, 'copper')
        b.box(0, 18, 37, 4, 2, 4, ALLOY)
        b.box(0, 8, 37, 10, 7, 8, 'red')
        b.box(0, 4, 34, 18, 4, 16, BLUE)
    # 24B spans z=27..33. All exposed sections share its centre and height.
    depth = (4, 6, 6, 6, 4, 4, 4, 4)[v]
    b.box(0, CONTACT-2, 30, length, 2, depth, ALLOY,
          up=[c*length for c in ('6543' if depth == 4 else '655443')],
          south=['4'*length, '2'*length])
