"""6688 white reduction motor and green pivot lamp studies."""

PARTS = {
    'slowmotor': ('Low-speed motor', 'white', 11),
    'spotlight': ('Spotlight', 'green', 5),
}

RED = {'r': 'D34038'}
OPTIC = '26394E 5B7C91 91B8CB C5E4F0 F4F8EF FFE9A3 FFFCF1'


def pin(b, x, y, bearing='iron'):
    b.box(x, y, 0, 3, 1, 3, bearing, up='654 501 321')
    b.box(x, y+1, 0, 1, 5, 1, 'steel', south='6 5 5 4 3', up='6')


def motor(b, v):
    if v == 0:
        # Clipped corners and a rolled lip on the cap.
        b.box(0, 4, 0, 9, 1, 9, 'steel')
        b.box(0, 5, 0, 13, 6, 9, 'white')
        for z in (-5.5, 5.5):
            b.box(0, 5, z, 9, 6, 2, 'white',
                  south='555544443 444444443 444444443 443333333 333333332 332222222')
        b.box(0, 11, 0, 13, 1, 9, 'white', up=(
            '6666666665555 6655555555555 6555555555554 5555555555r54 '
            '555555555rrr4 5555555555r54 5555555555554 5555555555554 5555555555444', RED))
        for z in (-5.5, 5.5):
            b.box(0, 11, z, 9, 1, 2, 'white', up='555555555 555555554')
        pin(b, 0, 12)
    elif v == 1:
        # Horizontal can coupled to a right-angle gearbox.
        b.box(-4, 4, 0, 7, 2, 7, 'white')
        b.box(-4, 6, 0, 7, 7, 7, 'steel',
              up='6555543 5444443 4444443 4444443 4444433 4444333 3333332',
              south='5444443 4444443 3333332 3333332 3333332 3222222 2222221')
        b.box(-8, 6, 0, 1, 7, 7, 'white')
        b.box(-4, 13, 0, 7, 1, 5, 'white', up=(
            '6655555 55r5554 5rrr554 55r5554 5444443', RED))
        b.box(0, 8, 0, 1, 3, 3, 'iron')
        b.box(4.5, 4, 0, 8, 9, 9, 'white', south='55444443 44444443 '
              '44333333 43333333 33333333 33333333 33333332 33333332 22222222')
        b.box(4.5, 13, 0, 8, 1, 9, 'iron')
        b.box(4.5, 14, 0, 8, 1, 9, 'white')
        pin(b, 4, 15, 'gold')
    elif v == 2:
        # Open cage. Four insulating corner stays surround copper windings.
        b.box(0, 4, 0, 11, 2, 9, 'white')
        for x in (-4.5, 4.5):
            for z in (-3.5, 3.5):
                b.box(x, 6, z, 2, 7, 2, 'white')
        b.box(0, 6, 0, 7, 7, 7, 'copper',
              south='3222221 5544332 4333332 5444332 4333332 5444332 3222221')
        b.box(0, 13, 0, 11, 3, 9, 'white',
              south='55554444443 44444444443 33333333332',
              up=('66555555555 55555555554 55555555554 55555555r54 5555555rrr4 '
                  '55555555r54 55555555554 55555555554 54444444443', RED))
        b.box(0, 16, 0, 5, 1, 5, 'steel')
        pin(b, 0, 17)
    else:
        # Broad low case with a visible pair of reduction gears.
        b.box(0, 4, 0, 17, 4, 9, 'white')
        b.box(0, 8, 0, 15, 1, 7, 'iron')
        for x in (-8, 8):
            b.box(x, 8, 0, 1, 3, 9, 'white')
        for z in (-4, 4):
            b.box(0, 8, z, 15, 3, 1, 'white')
        b.box(-4, 9, 0, 5, 2, 5, 'gold',
              up='65554 54334 53234 43333 43332')
        for side in (-1, 1):
            b.box(-4+3*side, 9, 0, 1, 2, 1, 'gold')
            b.box(-4, 9, 3*side, 1, 2, 1, 'gold')
        b.box(3, 9, 0, 7, 2, 5, 'white', up='6555554 5444443 5444443 5444443 4444443')
        for side in (-1, 1):
            for offset in (-2, 0, 2):
                b.box(3+offset, 9, 3*side, 1, 2, 1, 'white')
            for z in (-1, 1):
                b.box(3+4*side, 9, z, 1, 2, 1, 'white')
        pin(b, 3, 11)


def yoke(b, half, y, sides=(-1, 1)):
    b.box(0, 4, 0, 2*half+7, 2, 5, 'green')
    for side in sides:
        b.box((half+2.5)*side, 6, 0, 2, y-4, 5, 'green', up='55 54 44 44 33')
        b.box((half+1)*side, y-1, 0, 1, 3, 3, 'iron')
        b.box((half+4)*side, y-1, 0, 1, 3, 3, 'steel', east='554 211 332')


def lamp(b, v):
    if v == 0:
        # Short drum with a projecting polished bezel.
        yoke(b, 3, 11)
        b.box(0, 8, 0, 7, 7, 7, 'green', up='5555444 5444444 5444443 4444443 4444443 4444443 4333333')
        b.box(0, 8, 4, 7, 7, 1, 'iron')
        b.box(0, 9, 5, 5, 5, 1, 'steel')
        b.box(0, 9, 6, 5, 5, 1, OPTIC, south='13431 36452 34552 25542 12221')
    elif v == 1:
        # Four barn doors on a deep, vented theatre lamp.
        yoke(b, 4, 13)
        b.box(0, 9, -1, 9, 9, 9, 'green',
              up='555554444 544444443 541111143 544444443 541111143 444444443 444444443 444444443 444433333')
        b.box(0, 9, 4, 9, 9, 1, 'black')
        b.box(0, 10, 5, 7, 7, 1, OPTIC, south='1233321 2366432 3644453 3456553 3455542 2344432 1222221')
        for y in (9, 17):
            b.box(0, y, 6, 9, 1, 3, 'green')
        for x in (-4, 4):
            b.box(x, 10, 6.5, 1, 7, 4, 'green')
    elif v == 2:
        # Wide worklight on a centre swivel. Three recessed LED cups.
        b.box(0, 4, 0, 11, 1, 7, 'green')
        b.box(0, 5, 0, 5, 2, 5, 'iron')
        b.box(0, 7, 0, 7, 2, 5, 'green')
        b.box(0, 9, -1, 15, 7, 5, 'green')
        b.box(0, 9, 2, 15, 7, 1, 'iron')
        b.box(0, 10, 3, 13, 5, 1, 'steel')
        for x in (-4, 0, 4):
            b.box(x, 11, 4, 3, 3, 1, OPTIC, south='643 455 352')
        b.box(0, 16, 1, 15, 1, 7, 'green',
              up='555555544444444 544444444444443 544444444444443 444444444444443 444444444444443 444444444444443 444444444333333')
    else:
        # Up-facing searchlight, cantilevered from one side of the hinge.
        yoke(b, 5, 11, (1,))
        b.box(0, 7, 0, 7, 2, 7, 'green')
        b.box(0, 9, 0, 11, 5, 9, 'green')
        b.box(0, 14, 0, 11, 1, 11, 'iron')
        b.box(0, 15, 0, 11, 1, 11, 'green')
        b.box(0, 16, 0, 9, 1, 9, 'steel', up='666655544 655554443 554444443 554444443 544444443 544444443 444444433 444444333 433333332')
        b.box(0, 17, 0, 7, 1, 7, OPTIC, up='1233321 2664432 3644453 3446553 3455542 2344432 1222221')


def draw(b, key, v):
    if key == 'slowmotor':
        motor(b, v)
    else:
        lamp(b, v)
