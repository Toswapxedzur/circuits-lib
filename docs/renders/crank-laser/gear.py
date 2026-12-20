"""Four top-driven enclosed dynamos. Coordinates are in board pixels."""

NAMES = ('Steel strap', 'Slotted arm', 'Raised crank', 'Clear gearbox')
STOPS = (6, 7, 5, 7)


def strap(b):
    # Ivory reduction housing with the smaller motor tucked against its end.
    b.box(-2, 4, 0, 9, 5, 9, 'white',
          up='555554444 544444443 544444443 444444443 444444443 '
             '444444443 444444443 444433333 433333332',
          south='444444433 433333333 333333332 333333332 322222222')
    b.box(4.5, 4, 0, 4, 4, 7, 'iron', south='4443 3030 3030 2221',
          up='5554 5453 4453 4453 4443 4443 3332')
    b.box(7, 5, 0, 1, 2, 5, 'black')
    b.box(-3, 9, 0, 5, 1, 5, 'iron', up='55544 54333 43332 43332 33222')

    first = len(b.data['elements'])
    b.box(-3, 10, 0, 3, 1, 3, 'steel')
    b.box(2.5, 11, 0, 14, 2, 3, 'steel',
          up='55555566655554 44445555544443 33334444333333',
          south='44445555433333 33334443332222')
    b.box(-3, 13, 0, 3, 1, 3, 'iron', up='565 222 443')
    b.box(8, 13, 0, 1, 1, 1, 'iron')
    b.box(8, 14, 0, 3, 6, 3, 'red', up='554 544 433',
          south='544 443 432 432 332 221', east='332 322 322 222 221 111')
    return first, -3, 0


def slot(b):
    # A low yellow clamshell with charcoal end bumpers and a moulded loop.
    b.box(0, 4, 0, 13, 1, 7, 'black')
    for x in (-7, 7):
        b.box(x, 4, 0, 1, 4, 7, 'black')
    b.box(0, 5, 0, 13, 4, 7, 'gold',
          south='4444444433333 4333333333332 3333333333322 2222222222221',
          up='5555555554444 5444444444443 4444444444443 4444444444443 '
             '4444444444443 4444444443333 4333333333332',
          east='3333322 2333322 2222222 2222221')
    b.box(-2, 9, 0, 5, 1, 5, 'black')
    first = len(b.data['elements'])
    b.box(-2, 10, 0, 3, 1, 3, 'steel')
    b.box(-2, 11, 0, 5, 2, 5, 'black',
          up='55554 54443 44443 44443 43333')
    b.box(-2, 13, 0, 3, 1, 3, 'steel', up='665 222 443')
    for z in (-1, 1):
        b.box(3.5, 11, z, 6, 2, 1, 'black', up='555444' if z < 0 else '444443')
    b.box(8, 11, 0, 3, 2, 3, 'black')
    b.box(8, 13, 0, 1, 2, 1, 'steel')
    b.box(8, 15, 0, 3, 5, 3, 'gold', up='655 554 443',
          south='554 443 443 433 332', east='333 332 332 222 221')
    return first, -2, 0


def raised(b):
    # A broad cast bearing block on a narrower foot. The step in the arm
    # raises the grip above the shaft and leaves a deep recess below the tip.
    b.box(0, 4, 0, 11, 1, 7, 'iron')
    b.box(0, 5, 0, 11, 4, 9, 'blue',
          up='55555444444 54444444443 54444444443 44444444443 44444444443 '
             '44444444443 44444444443 44444443333 43333333332',
          south='44444444333 43333333332 33333333332 32222222221')
    for z in (-5, 5):
        b.box(-2, 5, z, 7, 4, 1, 'blue', south='4444443 4333332 3333332 3222221')
    for x in (-6, 6):
        b.box(x, 5, 0, 1, 3, 7, 'blue', east='3333332 3222222 2222221')
    b.box(-2, 9, 0, 5, 1, 5, 'steel')
    first = len(b.data['elements'])
    b.box(-2, 10, 0, 3, 1, 3, 'iron')
    b.box(0, 11, 0, 7, 2, 3, 'white', up='5555444 5444444 4443333')
    b.box(-2, 13, 0, 3, 1, 3, 'blue', up='554 443 333')
    b.box(4.5, 11, 0, 2, 4, 3, 'white', south='44 43 33 32')
    b.box(7.5, 13, 0, 4, 2, 3, 'white', up='5554 4443 3333')
    b.box(8, 15, 0, 1, 1, 1, 'steel')
    b.box(8, 16, 0, 3, 4, 3, 'black', up='554 543 433',
          south='544 432 432 322', east='332 322 222 211')
    return first, -2, 0


def clear(b):
    # Two small cream gear wheels enclosed by a clear lid and four walls.
    b.box(0, 4, 0, 15, 1, 11, 'iron')
    for x in (-3, 3):
        b.box(x, 5, 0, 3, 1, 3, 'black')
        b.box(x, 6, 0, 5, 2, 5, 'cream',
              up='55554 54443 54443 44443 43333')
        for sign in (-1, 1):
            for offset in ((-1, 1) if x < 0 else (0,)):
                b.box(x + 3 * sign, 6, offset, 1, 2, 1, 'cream')
            for offset in (-1, 1):
                b.box(x + offset, 6, 3 * sign, 1, 2, 1, 'cream')
        b.box(x, 8, 0, 3, 1, 3, 'steel', up='554 423 433')
    for z in (-5, 5):
        b.box(0, 5, z, 15, 4, 1, 'glass',
              south='544433333333334 433333333333333 433333333333332 322222222222222')
    for x in (-7, 7):
        b.box(x, 5, 0, 1, 4, 9, 'glass')
    b.box(0, 9, 0, 15, 1, 11, 'glass',
          up='655555555544444 544333333333334 543333333333334 543333333333334 '
             '433333333333334 433333333333334 433333333333334 433333333333334 '
             '433333333333334 433333333333334 444444444444443')
    b.box(-3, 10, 0, 5, 1, 5, 'white')
    first = len(b.data['elements'])
    b.box(-3, 11, 0, 3, 1, 3, 'iron')
    b.box(-3, 12, 0, 5, 2, 5, 'amber',
          up='55554 54444 54444 44444 43333')
    b.box(-3, 14, 0, 3, 1, 3, 'steel', up='665 222 443')
    b.box(4.5, 12, 0, 10, 2, 3, 'amber',
          up='5555554444 4444444443 4333333333', south='4444433333 3333333222')
    b.box(8, 14, 0, 1, 1, 1, 'steel')
    b.box(8, 15, 0, 3, 5, 3, 'black', up='554 544 433',
          south='543 432 432 432 322', east='332 322 322 222 211')
    return first, -3, 0


def draw(b, v):
    return (strap, slot, raised, clear)[v](b)
