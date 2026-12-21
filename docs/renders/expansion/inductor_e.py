"""Fixed chokes with a dark ferrite core exposed between the windings."""

NAMES = ('Standing ring', 'Flat ring', 'Ferrite spool', 'Window core')


def standing(b):
    # One upright ring. The straight sections are wound and the bends are bare.
    for y in (4, 14):
        b.coil(0, y, 0, 7, 5, 7)
    for sign in (-1, 1):
        for y in (5, 15):
            b.box(sign*5.5, y, 0, 4, 3, 5, 'black')
        b.coil(sign*6, 8, 0, 5, 7, 7, axis='y')
        b.box(sign*6.5, 4, 0, 4, 1, 1, 'steel')


def flat(b):
    # A pair of long winding sections on opposite limbs of a flat loop.
    for sign in (-1, 1):
        b.coil(0, 4, sign*3.5, 11, 6, 4, tone='russet')
        b.box(sign*7, 5, 0, 3, 4, 9, 'black',
              up='554 444 444 444 444 444 443 433 333')
        b.box(sign*6.5, 4, 0, 4, 1, 3, 'steel')


def spool(b):
    # The cheeks and spindle are one ferrite piece with tinned feet.
    for sign in (-1, 1):
        b.box(sign*6, 4, 0, 3, 1, 5, 'steel')
        b.box(sign*5.5, 5, 0, 2, 10, 9, 'black',
              up='54 44 44 44 43 43 43 43 33')
        b.box(sign*7, 8, 0, 1, 4, 5, 'black',
              east='43332 33332 33332 22221')
    b.coil(0, 6, 0, 9, 8, 7)


def window(b):
    # A winding around the centre leg, framed by two narrow return legs.
    for y in (4, 14):
        b.box(0, y, 0, 17, 2, 5, 'black',
              south='44444433333333332 33333333333333222')
    for x in (-7.5, 7.5):
        b.box(x, 6, 0, 2, 8, 5, 'black', south=['33']*6+['32']*2)
    b.coil(0, 6, 0, 11, 8, 9, axis='y')


def draw(b, v, active):
    (standing, flat, spool, window)[v](b)
