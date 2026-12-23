"""Pivoting magnetic drawbars. The two poles swap sides at the facing car.

Drawbar reach, close and stepped fittings and compact dual-pole heads
https://www.whww.co.uk/products/hunt-magnetic-couplings-elite-intermediate-coupling-couplings-for-nem-sockets-oo-gauge
Side-by-side magnets with opposing poles
https://oorail.co.uk/trackside3d-hst-mk3-couplings/
"""
from materials import ALLOY, IRON, ORANGE

BASE = 'loose'
EYE = (95, 69, 90)
NAMES = ('Straight bar', 'Close mount', 'Twin arms', 'Drop shank',
         'Wide head', 'Raised shank', 'Slim blade', 'Split head')


def draw(b, v):
    # The pin seat rotates on the same four-pixel post as the bogie.
    for s in (-1, 1):
        b.box(0, 18, 4*s, 10, 4, 2, ORANGE)
        b.box(4*s, 18, 0, 2, 4, 6, ORANGE)
    length = (12, 4, 12, 14, 9, 14, 16, 11)[v]
    end = 5 + length
    y = 20 + (0, 0, 0, -5, 0, 5, 0, 0)[v]
    if v in (3, 5):
        b.box(7.5, 18, 0, 5, 4, 6, IRON)
        b.box(12, min(20, y)-2, 0, 4, 9, 6, IRON)
        b.box(16.5, y-2, 0, 5, 4, 6, IRON)
    elif v in (2, 7):
        for s in (-1, 1):
            b.box(5+length/2, 18, s*3.5, length, 4, 3, IRON)
    elif v == 6:
        b.box(5+length/2, 19, 0, length, 2, 8, IRON)
    else:
        b.box(5+length/2, 18, 0, length, 4, 4 if v != 1 else 8, IRON)

    # Red and blue sleeves mark polarity. Nickel faces project a pixel
    # beyond the sleeves so only metal meets the other coupling.
    pitch = (6, 6, 8, 6, 10, 6, 6, 8)[v]
    height = (6, 8, 6, 6, 4, 6, 4, 6)[v]
    if v != 7:
        b.box(end+1.5, y-height/2-1, 0, 3, height+2, pitch+8, IRON)
    for s, colour in ((-1, 'red'), (1, 'blue')):
        z = s*pitch/2
        if v == 7:
            b.box(end+1.5, y-4, z, 3, 8, 6, IRON)
        b.box(end+4, y-height/2, z, 2, height, 6, colour)
        face = ('6554', '5543', '5443', '4433', '4332', '3332', '3221', '2221')
        b.box(end+5.5, y-height/2+1, z, 1, height-2, 4, ALLOY,
              east=[face[round(i*7/(height-3))] for i in range(height-2)])
