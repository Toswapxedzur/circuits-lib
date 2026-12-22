"""Four-pitch square drive shafts. All fittings stay at the negative Z end."""
from materials import ALLOY, ORANGE

NAMES = ('Plain shaft', 'Fixed flange', 'Shaft collar', 'Lock bar')


def draw(b, v):
    # Long glints follow the edges of the square bar. Keep the cut ends distinct.
    b.box(0, 14.5, 0, 3, 3, 48, ALLOY,
          up=['543']*7 + ['654']*3 + ['554']*6 + ['543']*22 + ['544']*9 + ['433'],
          west=['4'*9 + '5'*7 + '4'*32, '3'*48, '2'*48],
          east=['3'*48, '2'*48, '1'*48],
          north='544 432 321', south='443 332 221')

    if v == 1:
        # A thin stepped disc with the square end of the shaft flush in its face.
        for x in (-3, 3):
            b.box(x, 14.5, -23, 3, 3, 2, ORANGE,
                  north='444 433 332' if x < 0 else '433 332 322')
        b.box(0, 17.5, -23, 7, 2, 2, ORANGE, north='5554444 5444433')
        b.box(0, 19.5, -23, 5, 1, 2, ORANGE, north='66554', up='66655 55544')
        b.box(0, 12.5, -23, 7, 2, 2, ORANGE, north='4333322 3322221')
        b.box(0, 11.5, -23, 5, 1, 2, ORANGE, north='22211')
    elif v == 2:
        # Leave one unit of steel proud of the collar. Recessed screw on top.
        for x in (-2, 2):
            b.box(x, 14.5, -21.5, 1, 3, 3, ORANGE, north='4 3 2')
        b.box(0, 17.5, -21.5, 5, 1, 3, ORANGE, north='55443',
              up=('56b54 5cda4 44a43', dict(zip('abcd', ('72879C', 'BCCDD8', 'E4EBF3', '273446')))))
        b.box(0, 13.5, -21.5, 5, 1, 3, ORANGE, north='32221')
    elif v == 3:
        # Two open mounting holes through the ears of the drive plate.
        for x in (-3, 3):
            b.box(x, 16.5, -23, 3, 1, 2, ORANGE, north='544')
            b.box(x, 14.5, -23, 3, 1, 2, ORANGE, north='322')
            for dx in (-1, 1):
                b.box(x+dx, 15.5, -23, 1, 1, 2, ORANGE, north='3')
        b.box(0, 17.5, -23, 5, 1, 2, ORANGE, north='55444')
        b.box(0, 13.5, -23, 5, 1, 2, ORANGE, north='32221')
