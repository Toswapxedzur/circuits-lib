"""Open hand generator studies E–H. Each suffix turns as a unit about Y."""
NAMES = ('Copper spool', 'Side dynamo', 'Twin coils', 'Flywheel')
STOPS = (5, 6, 7, 5)


def bearing(b, x, y):
    b.box(x, y, 0, 5, 1, 5, 'iron', up='66554 54323 43223 43223 33332')
    b.box(x, y + 1, 0, 3, 1, 3, 'steel', south='542')


def pin(b, x, y):
    b.box(x, y, 0, 3, 1, 3, 'steel', up='654 212 443')


def spool(b):
    # Bakelite cheeks overhang the enamel winding by one pixel on all sides.
    b.box(0, 4, 0, 11, 1, 9, 'black')
    winding = '455443332 233222211 456544332 233322211 345433322'
    b.box(0, 5, 0, 9, 5, 7, 'copper', south=winding, north=winding,
          east='3333322 2222111 4333322 2222111 3332221')
    b.box(0, 10, 0, 11, 1, 9, 'black', south='44443333332')
    bearing(b, 0, 11)
    first = len(b.data['elements'])
    b.box(0, 13, 0, 1, 1, 1, 'iron')
    b.box(-4, 14, 0, 11, 2, 3, 'white',
          up='66666555554 55544444443 44444333333', south='44444333332 33333222222')
    pin(b, 0, 16)
    b.box(-8, 16, 0, 3, 4, 3, 'black', up='554 443 333', south='543 432 432 322')
    return first, 0, 0


def dynamo(b):
    # A horizontal generator held by its nose and rear brush cap.
    b.box(0, 4, 0, 13, 1, 7, 'iron')
    b.box(-4, 5, 0, 7, 5, 9, 'gold',
          south='5444443 4444333 4333333 3333322 3222222')
    b.box(0, 7, 0, 1, 3, 3, 'iron')
    b.box(1, 5, 0, 1, 6, 7, 'black')
    b.box(3.5, 5, 0, 4, 6, 7, 'steel',
          up='5554 4443 3433 4444 5555 6655 4443',
          south='5554 4333 3433 3332 2222 2211')
    b.box(6.5, 5, 0, 2, 6, 7, 'black', up='44 43 22 33 22 43 33')
    bearing(b, -4, 10)
    first = len(b.data['elements'])
    b.box(-4, 12, 0, 3, 1, 3, 'iron')
    b.box(1.5, 13, 0, 14, 1, 3, 'iron',
          up='66655555555544 55444433334443 44443333333332')
    pin(b, -4, 14)
    b.box(7, 14, 0, 1, 1, 1, 'steel')
    b.box(7, 15, 0, 3, 5, 3, 'gold', up='655 554 443',
          south='543 543 432 432 322')
    return first, -4, 0


def twin(b):
    # Two wound field poles flank a short, vertical spindle.
    b.box(0, 4, 0, 15, 1, 5, 'black')
    b.box(0, 5, 0, 5, 5, 7, 'iron', south='54443 43332 43232 43232 32221')
    for side in (-1, 1):
        b.box(side * 7, 5, 0, 1, 5, 7, 'iron')
        b.box(side * 3, 5, 0, 1, 5, 7, 'iron')
        b.box(side * 5, 5, 0, 3, 5, 5, 'copper',
              up='434 545 646 535 424', south='535 424 424 313 212')
    bearing(b, 0, 10)
    first = len(b.data['elements'])
    b.box(0, 12, 0, 1, 1, 1, 'iron')
    # A slotted brass crank, with a full-width boss at each end.
    for x in (0, 8):
        b.box(x, 13, 0, 3, 2, 3, 'gold')
    for z in (-1, 1):
        b.box(4, 13, z, 5, 2, 1, 'gold', up='55544', south='44433 33322')
    pin(b, 0, 15)
    b.box(8, 15, 0, 1, 1, 1, 'steel')
    b.box(8, 16, 0, 3, 4, 3, 'black', south='543 432 432 322', up='654 443 333')
    return first, 0, 0


def wheel(b):
    # The four open quadrants reveal the white generator through the rim.
    b.box(0, 4, 0, 11, 1, 7, 'iron')
    b.box(0, 5, 0, 9, 4, 7, 'white',
          south=('555554444 44v4v4v43 44v4v4v43 333333332', {'v': '526480'}))
    b.box(0, 9, 0, 5, 1, 5, 'iron')
    first = len(b.data['elements'])
    b.box(0, 10, 0, 3, 1, 3, 'steel')
    for sign in (-1, 1):
        b.box(0, 11, sign * 4, 7, 1, 1, 'amber')
        b.box(sign * 4, 11, 0, 1, 1, 7, 'amber')
        b.box(0, 11, sign * 2, 1, 1, 3, 'amber')
        b.box(sign * 2, 11, 0, 3, 1, 1, 'amber')
    b.box(0, 11, 0, 1, 1, 1, 'amber')
    b.box(-4, 12, 0, 11, 2, 3, 'black',
          up='55555554444 44444444333 33333333332', south='44444333333 33333222222')
    pin(b, 0, 14)
    b.box(-8, 14, 0, 1, 1, 1, 'steel')
    b.box(-8, 15, 0, 3, 5, 3, 'amber', south='554 543 443 432 332', up='655 544 443')
    return first, 0, 0


def draw(b, v):
    return (spool, dynamo, twin, wheel)[v](b)
