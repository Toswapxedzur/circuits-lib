"""Laser E–H. The centre texel of each front optic is the beam origin."""

NAMES = ['Green hood', 'Slit window', 'Gimbal', 'Cooling fins']
STOPS = [4, 6, 6, 3]

# Lens reflections, edge, interior and one central point.
RUBY = dict(g='FF9E85', r='D52332', e='891329', d='4B1021', x='B30B22')
LIT = dict(g='FFDED1', r='FF6C55', e='FF2931', d='B81930', x='FFFDF4')


def hood(b,lens,base):
    b.box(0, base, -1, 7, 7, 7, 'green',
          up=('5555444 5444444 54w4w44 444w443 4444443 4444433 4433333', {'w':'F1FFF5'}),
          east='3333333 3333322 3333222 3322222 2222222 2222222 2221111')
    b.box(0, base, 3, 7, 7, 1, 'black',
          south=('4444333 3211112 31gre12 31rxd12 21ede12 2111112 2222221', lens),
          up='5444433')
    for y in (base, base+6):
        b.box(0, y, 4, 7, 1, 1, 'green', up='4444333', south='4333332')
    for x in (-3, 3):
        b.box(x, base+1, 4, 1, 5, 1, 'green', south='4 3 3 3 2')


def fork(b,colour,lift):
    b.box(0, 4, 0, 13, 1, 5, colour, south='4333333333322')
    for side in (-1, 1):
        b.box(5.5*side, 5, 0, 2, 9+lift, 5, colour, up='55 54 44 44 33',
              south='44 43 43 '+'33 '*(3+lift)+'32 32 22',
              east='33333 33332 32222 32222 '+'22222 '*(3+lift)+'22221 21111')
        b.box(4*side, 9+lift, 0, 1, 3, 3, 'iron')
        b.box(7*side, 9+lift, 0, 1, 3, 3, 'steel', east='544 212 332')


def draw(b, v, on):
    lens = LIT if on else RUBY
    if v == 0:
        # A one-pixel lip protects the recessed glass. White aiming chevron.
        b.box(0, 4, 0, 9, 1, 7, 'green',
              up='555544443 544444443 444444443 444444443 444444443 444444443 333333332',
              south='333333322')
        hood(b,lens,5)
        return 8.5, 3.5

    if v == 1:
        # Flat, wide package. The top and bottom of the shell project
        # over a single strip of dark ruby glass.
        for x in (-5.5, 5.5):
            b.box(x, 4, 0, 2, 1, 5, 'steel', up='66 55 54 44 33')
        b.box(0, 5, -1, 11, 5, 7, 'red',
              up='55555444444 55444444444 54444444443 54444444443 44444444333 44444433333 44443333333',
              east='3333333 3333222 2222222 2222222 2222111')
        b.box(0, 6, 3.5, 11, 3, 2, 'black',
              up='33222222222 33333332222', east='33 22 11',
              south=('32222222221 21dgrxreed1 21111111111', lens))
        for y in (5, 9):
            b.box(0, y, 4, 11, 1, 3, 'red', up='44444444333 44444443333 43333333333',
                  south='44333333332')
        return 7.5, 4.5

    if v == 2:
        # The square head is supported by two cheek plates and an axle.
        fork(b,'teal',0)
        b.box(0, 7, 0, 7, 7, 9, 'white',
              up=('6666555 55aaa55 5555555 55aaa54 5555554 5555554 5544444 5444444 4444443',
                  {'a':'7E91AD'}),
              east='444443333 443333333 433333332 333333332 333332222 332222222 222222222',
              south='5444443 4444433 4433333 4333333 4333333 3333332 3333222')
        b.box(0, 8, 5, 5, 5, 1, 'black', south='43332 32221 22221 22221 21111')
        b.box(0, 9, 6, 3, 3, 1, 'red', south=('gre rxd ede', lens),
              up=('rre', lens), east=('e d d', lens))
        return 10.5, 6.5

    # Three transverse fins conduct heat away from the brass lens carrier.
    for x in (-3, 3):
        b.box(x, 4, 0, 1, 2, 5, 'copper', south='4 3', east='33322 22211')
    b.box(0, 6, -1, 7, 7, 9, 'black',
          up='4444333 4333333 4333333 3333333 3333333 3333333 3333332 3333222 3322222',
          east='333333332 333333322 332222222 222222222 222222222 222222211 211111111',
          south='4444333 3333332 3333332 3333222 3322222 3222222 2222211')
    for z in (-4, -1, 2):
        b.box(0, 13, z, 9, 2, 1, 'iron', up='655554443', south='443333332 332222221')
        for x in (-4, 4):
            b.box(x, 7, z, 1, 6, 1, 'iron', south='3 3 3 3 2 2')
    b.box(0, 7, 5, 5, 5, 3, 'gold', up='66544 55443 54433', east='333 333 222 222 211',
          south=('55443 4ged3 3exd2 3dde2 32221', lens))
    return 9.5, 6.5
