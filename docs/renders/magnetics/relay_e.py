"""Four exposed changeover relays. The gold stops delimit the silver blade's travel."""

NAMES = ('Side pull', 'Twin poles', 'Tower relay', 'Front lever')


def side_pull(b, on):
    # A long horizontal spool in a folded iron shoe. Its sliding armature
    # projects past the front edge of the spool to the pair of contact posts.
    b.box(-3, 4, -5, 13, 1, 7, 'iron')
    b.box(-9, 5, -5, 1, 8, 7, 'iron')
    for x in (-8, 2):
        b.box(x, 5, -5, 1, 8, 9, 'black')
    b.coil(-3, 6, -5, 9, 6, 7)
    b.box(3, 7, -5, 1, 4, 5, 'iron')

    b.box(6, 4, 0, 7, 2, 3, 'black')
    b.box(6, 6, 0, 7, 1, 1, 'steel')
    for x in (3, 9):
        b.box(x, 4, 2.5, 1, 4, 2, 'iron')
        b.box(x, 8, 2.5, 1, 3, 2, 'gold')
    slide = 4.5 if on else 7.5
    b.box(slide, 7, -4.5, 2, 5, 8, 'steel', up='66 55 54 44 44 43 43 33')
    b.box(slide, 7, 1.5, 2, 4, 4, 'steel')


def twin_poles(b, on):
    # Parallel bobbins on the two limbs of one U-shaped return path.
    b.box(0, 4, -9, 15, 10, 1, 'iron')
    for x in (-4.5, 4.5):
        for z in (-8, -3):
            b.box(x, 4, z, 8, 10, 1, 'black')
        b.coil(x, 5, -5.5, 6, 8, 4, axis='z', tone='amber')
        b.box(x, 6, -2, 4, 6, 1, 'iron')
        b.box(x, 4, 0, 4, 1, 5, 'iron')
        b.box(x, 5, 0, 2, 1, 5, 'steel')
    # The center blade rides between the bobbin flanges.
    for z in (-3, 3):
        b.box(0, 4, z, 1, 4, 1, 'steel')
        b.box(0, 8, z, 1, 3, 1, 'gold')
    z = -1 if on else 2
    b.box(0, 6, z, 15, 4, 1, 'steel', up='665555444444333')
    b.box(0, 10, z, 3, 1, 1, 'steel')
    b.box(0, 8, z - 1, 1, 3, 1, 'steel')


def tower(b, on):
    # A tall clapper with its tail captured in the left return leg.
    b.box(-4, 4, -3, 11, 1, 9, 'iron')
    b.box(-9, 5, -3, 1, 14, 5, 'iron')
    for y in (5, 13):
        b.box(-4, y, -3, 9, 1, 9, 'black')
    b.coil(-4, 6, -3, 7, 7, 7, axis='y', tone='russet')
    b.box(-4, 14, -3, 5, 1, 5, 'iron')
    y = 15 if on else 17
    b.box(-3.5, y, -3, 10, 1, 3, 'steel', up='6655544443 5554444433 4443333332')
    b.box(2, y, -3, 1, 1, 3, 'cream')
    b.box(5, y, -3, 5, 1, 3, 'steel')

    # The upper fixed contact cantilevers from the back so the front is open.
    b.box(6, 4, -3, 3, 2, 5, 'black')
    b.box(6, 6, -3, 3, 8, 1, 'steel')
    b.box(6, 14, -3, 3, 1, 1, 'gold')
    b.box(6, 4, -6, 3, 15, 1, 'iron')
    b.box(6, 18, -4, 3, 1, 3, 'gold')


def front_lever(b, on):
    # Rear spool and raised pole. A right-angle lever carries motion around
    # the front, leaving the whole length of the winding visible from above.
    b.box(1, 4, -6, 17, 1, 7, 'iron')
    for x in (-7, 5):
        b.box(x, 5, -6, 1, 7, 7, 'black')
    b.coil(-1, 6, -6, 11, 5, 5, axis='x', tone='amber')
    b.box(7.5, 5, -6, 4, 7, 5, 'iron')
    b.box(-8.5, 4, -6, 2, 7, 5, 'iron')
    b.box(-8.5, 4, -1, 2, 7, 5, 'iron')
    b.box(-8.5, 11, 1, 2, 5, 3, 'iron')
    y = 12 if on else 14
    b.box(7.5, y, -4.5, 4, 2, 8, 'steel')
    b.box(1, y, 1, 17, 1, 3, 'steel',
          up='66665555444444443 55554444444444333 33333333333333332')
    # Two opposed brass fingers, offset from the pole shoe.
    b.box(3, 4, 1, 3, 2, 3, 'black')
    b.box(3, 6, 1, 3, 5, 1, 'iron')
    b.box(3, 11, 1, 3, 1, 1, 'gold')
    b.box(3, 4, -2, 3, 12, 1, 'iron')
    b.box(3, 15, 0, 3, 1, 3, 'gold')


def draw(b, v, on):
    (side_pull, twin_poles, tower, front_lever)[v](b, on)
