"""Through-shaft supports. The sleeve and its seat are open all the way along Z."""
from materials import ALLOY, IRON, ORANGE, RUBBER

NAMES = ('Cast pillow block', 'Nylon bracket', 'Split housing', 'Strap bearing')


def sleeve(b, depth):
    # Bright turned lip, darker inner walls. The 5-square opening clears the
    # diagonal of the 3-square shaft. The outside is a clipped 9-square.
    b.box(0, 19.5, 0, 5, 1, depth, ALLOY, south='66544', north='44566',
          up=['65544'] * 2 + ['55443'] * (depth-2))
    b.box(0, 18.5, 0, 7, 1, depth, ALLOY, south='5544433', north='3344455')
    b.box(0, 12.5, 0, 7, 1, depth, ALLOY, south='3322344', north='4432233',
          up=['2222333'] * depth)
    b.box(0, 11.5, 0, 5, 1, depth, ALLOY, south='23344', north='44332')
    b.box(-3.5, 13.5, 0, 2, 5, depth, ALLOY,
          south='65 54 43 43 33', north='56 45 34 34 33')
    b.box(3.5, 13.5, 0, 2, 5, depth, ALLOY,
          south='33 32 32 43 54', north='33 23 23 34 45')


def seat(b, material, depth, rim=None):
    # Fill the corners around the sleeve. This leaves an 11-wide insert that
    # can be captured between a pair of uprights or under a removable cap.
    for sign in (-1, 1):
        shade = '3' if sign < 0 else '2'
        b.box(5*sign, 13.5, 0, 1, 5, depth, material, south=[shade]*5)
        for y in (12.5, 18.5):
            b.box(4.5*sign, y, 0, 2, 1, depth, material, south=shade*2)
        for y in (11.5, 19.5):
            if rim:
                b.box(3.5*sign, y, 0, 2, 1, depth, material, south=shade*2)
                b.box(5*sign, y, 0, 1, 1, 5, rim)
            else:
                b.box(4*sign, y, 0, 3, 1, depth, material, south=shade*3)
    for y in (10.5, 20.5):
        if rim:
            b.box(0, y, 0, 7, 1, depth, material, south='4443332' if y > 16 else '3322222')
            for side in (-1, 1):
                b.box(4.5*side, y, 0, 2, 1, 5, rim)
        else:
            b.box(0, y, 0, 11, 1, depth, material, south='44443333322' if y > 16 else '33222222222')


def draw(b, v):
    sleeve(b, (9, 7, 9, 9)[v])
    if v == 0:
        # A sealed insert in an arched casting with two short mounting ears.
        seat(b, RUBBER, 7, ORANGE)
        b.box(0, 4, 0, 19, 2, 7, ORANGE)
        for side in (-1, 1):
            b.box(6.5*side, 6, 0, 2, 13, 5, ORANGE,
                  south=['44' if side < 0 else '32']*9 + ['33' if side < 0 else '22']*4)
            b.box(6*side, 19, 0, 1, 3, 5, ORANGE)
            b.box(8.5*side, 6, 0, 2, 1, 3, ALLOY, up='65 41 32')
        b.box(0, 7.5, 0, 11, 3, 5, ORANGE, south='44433333332 43333333322 33332222222')
        b.box(0, 21.5, 0, 11, 1, 5, ORANGE, south='55444444433')
        b.box(0, 22.5, 0, 7, 1, 5, ORANGE, south='5544443')

    elif v == 1:
        # Thin nylon plate and a flanged sleeve on a flared mounting foot.
        seat(b, 'black', 3)
        b.box(0, 4, 0, 17, 2, 7, ORANGE)
        for side in (-1, 1):
            b.box(4.5*side, 6, 0, 2, 3, 3, 'black')
            b.box(6.5*side, 6, 0, 2, 2, 3, 'black')
            b.box(6*side, 8, 0, 1, 1, 3, 'black')
        b.box(0, 8.5, 0, 7, 2, 3, 'black')
        b.box(0, 21.5, 0, 9, 1, 3, 'black')

    elif v == 2:
        # Wide parting flange. Both studs on the snap strip remain exposed.
        seat(b, IRON, 7)
        b.box(0, 4, 0, 15, 2, 7, ORANGE)
        b.box(0, 7.5, 0, 11, 3, 7, IRON)
        for side in (-1, 1):
            b.box(6.5*side, 6, 0, 2, 8, 7, IRON)
            b.box(7.5*side, 14, 0, 4, 2, 7, IRON, south='3333 1111')
            b.box(7.5*side, 16, 0, 4, 2, 7, IRON, south='4444 3333')
            b.box(6*side, 18, 0, 1, 3, 7, IRON)
            b.box(8*side, 18, 0, 3, 2, 3, ALLOY, up='654 513 433')
        b.box(0, 21.5, 0, 11, 2, 7, IRON)

    else:
        # A steel strap over a narrow rubber seat, open between the legs.
        seat(b, RUBBER, 5)
        for side in (-1, 1):
            b.box(6.5*side, 4, 0, 6, 3, 7, ORANGE)
            b.box(6*side, 7, 0, 1, 15, 5, ALLOY,
                  south=['5' if side < 0 else '3']*8 + ['3' if side < 0 else '2']*7)
            b.box(8*side, 7, 0, 3, 1, 5, ALLOY)
            b.box(8*side, 8, 0, 2, 1, 2, IRON, up='54 32')
        b.box(0, 21.5, 0, 11, 1, 5, ALLOY, south='65555444433')
