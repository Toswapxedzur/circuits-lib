"""Two wheel pickups in travel order, clamped to the gauge side of one rail.
https://www.frauscher.com/en/products/wheel-sensors/rsr180
https://ecr.indianrailways.gov.in/cris/uploads/files/1593768595178-20200311PdM100041%20-%20Technical%20Manual%20for%20FAdC%20R2.pdf#page=17

The 36 px rail insert uses the selected track profile. Its centre at Z -7.5
puts the opposite rail at +31.5. Both pickups sit below the swept flange.
The three snaps represent the board connection, not the field cable.
"""
from materials import ALLOY, IRON, RUBBER

BASE = 'radio:teal'
EYE = (58, 75, 117)
NAMES = ('Twin pads', 'Split heads', 'Centre clamp', 'Wide spacing',
         'Open coils', 'End clips', 'Twin fins', 'Low bridge')


def rail(b):
    for x in (-12, 0, 12):
        b.box(x, 4, -7.5, 6, 4, 5, IRON)
    b.box(0, 8, -7.5, 36, 1, 5, IRON, up=[c*36 for c in '43323'])
    b.box(0, 9, -7.5, 36, 3, 1, IRON, south=[c*36 for c in '232'])
    b.box(0, 12, -7.5, 36, 2, 3, ALLOY, east='543 322',
          south=['4'*36, '2'*36],
          up=[a*8+c*10+a*18 for a,c in ('56','45','34')])


def draw(b, v):
    rail(b)
    # A pair of sensing faces along X lets the counter distinguish direction.
    pitch = (5, 6, 6, 12, 5, 4, 4, 8)[v]
    if v == 0:
        b.box(0, 4, -2, 20, 5, 6, 'teal')
    elif v == 2:
        b.box(0, 4, -2, 18, 2, 6, RUBBER)
        b.box(0, 6, -2, 4, 4, 6, ALLOY)
    elif v == 3:
        b.box(0, 4, -2, 24, 2, 3, RUBBER)
    elif v == 4:
        b.box(0, 4, -2, 18, 2, 6, IRON)
    elif v == 5:
        b.box(0, 4, -2, 14, 5, 6, 'teal')
    elif v == 6:
        b.box(0, 4, -2, 13, 2, 5, IRON)
    elif v == 7:
        b.box(0, 7, -2, 22, 2, 6, 'teal')
    for side in (-1, 1):
        x = side*pitch
        if v == 1:
            b.box(x, 4, -2, 8, 5, 6, 'teal')
        elif v == 2:
            b.box(x, 6, -2, 7, 3, 5, 'teal')
        elif v == 3:
            b.box(x, 6, -2, 7, 3, 6, 'teal')
        elif v == 4:
            b.coil(x, 6, -2, 6, 3, 6, axis='y')
        elif v == 5:
            b.box(side*8, 4, -2, 2, 6, 6, ALLOY)
        elif v == 6:
            b.box(x, 6, -2, 3, 3, 6, 'teal')
        elif v == 7:
            b.box(x, 4, -2, 4, 3, 6, IRON)
        width = (7, 6, 5, 5, 4, 4, 3, 5)[v]
        b.box(x, 9, -2, width, 1, 4, RUBBER,
              up=['5'*(width-1)+'3']+['4'+'2'*(width-2)+'1']*2+['1'*width])
