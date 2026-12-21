"""Miniature breakers. The red indicators belong to the moving mechanisms."""

NAMES = ('Single toggle', 'Handle tie', 'Side throw', 'Overhead paddle')


def _terminal(b, x, y, z, metal='steel'):
    b.box(x, y, z, 3, 1, 3, metal, up='654 001 443', south='332')


def _single(b, trip):
    # Narrow DIN module with a recessed saddle between the two terminals.
    b.box(0, 4, -2, 7, 14, 5, 'white',
          east='33332 33332 22222 11111 33222 33222 33222 33222 33222 33222 11111 22222 22222 11111')
    _terminal(b, 0, 18, -2)
    b.box(0, 4, 1.5, 7, 3, 2, 'white', south='4444333 3333332 2222221')
    b.box(0, 15, 1, 7, 3, 1, 'white')
    for x in (-3, 3):
        b.box(x, 7, 1.5, 1, 8, 2, 'white')
    b.box(0, 7, 1, 5, 5, 1, 'black', south='00000 22221 33332 22221 11110')
    b.box(0, 12, 1, 5, 3, 1, 'red' if trip else 'black',
          south='55443 44443 33332' if trip else '00000 11111 11111')
    # A square hinge turns the short neck upward or downward.
    b.box(0, 10, 2, 5, 2, 1, 'iron', south='45543 23332')
    b.box(0, 8 if trip else 11, 3, 3, 3, 1, 'black')
    b.box(0, 7 if trip else 13, 4, 7, 2, 1, 'black',
          up='5655443', south='4444333 2222221')


def _tied(b, trip):
    # Two mouldings share a reset bar but have independent fault windows.
    b.box(0, 4, -2, 1, 11, 5, 'steel')
    for x in (-3, 3):
        b.box(x, 4, -2, 5, 12, 5, 'white')
        _terminal(b, x, 16, -2)
        b.box(x, 4, 1.5, 5, 3, 2, 'white')
        b.box(x, 13, 1, 5, 3, 1, 'white', south='54443 33332 22221')
        for dx in (-2, 2):
            b.box(x+dx, 7, 1.5, 1, 6, 2, 'white')
        b.box(x, 7, 1, 3, 4, 1, 'black')
        b.box(x, 11, 1, 3, 2, 1, 'red' if trip else 'black',
              south='554 443' if trip else '111 222')
        b.box(x, 9, 2, 3, 2, 1, 'blue')
        b.box(x, 8 if trip else 10, 3, 3, 2, 1, 'blue')
    b.box(0, 7 if trip else 11, 4, 11, 2, 1, 'blue',
          up='56655554443', south='44444433332 33222222221')


def _side(b, trip):
    # Dark plug-in breaker. A brass clamp sits on the lower shoulder.
    b.box(0, 4, 0, 17, 6, 7, 'black',
          south='44444443333333332 33333333333333332 33333333333333332 33333333333333332 22222222222222221 11111111111111110')
    _terminal(b, 6, 10, 0, 'gold')
    b.box(-2, 10, 0, 11, 3, 7, 'black')
    for z in (-3, 3):
        b.box(-2, 13, z, 11, 1, 1, 'black')
    for x in (-7, 3):
        b.box(x, 13, 0, 1, 1, 5, 'black')
    b.box(-5, 13, 0, 3, 1, 5, 'red' if trip else 'black',
          up='332 444 544 444 332' if trip else '111 111 111 111 111')
    b.box(1, 13, 0, 3, 1, 5, 'black', up='111 111 111 111 111')
    b.box(-2, 13, 0, 3, 2, 5, 'iron', up='343 454 454 443 332')
    direction = 1 if trip else -1
    b.box(-2+direction, 15, 0, 3, 2, 3, 'cream')
    b.box(-2+3*direction, 16, 0, 1, 1, 3, 'cream')
    b.box(-2+3*direction, 17, 0, 3, 2, 5, 'cream',
          up='654 554 554 543 443', south='443 332')


def _paddle(b, trip):
    # End shoulders carry the terminal screws. The red paddle rolls over
    # the axle, dropping against the front of the enclosure on release.
    b.box(0, 4, 0, 17, 5, 7, 'white')
    for x in (-6, 6):
        _terminal(b, x, 9, 0)
    b.box(0, 9, -1, 9, 5, 7, 'white', south='333333332 333333332 333333332 333333332 222222221')
    for x in (-4, 4):
        b.box(x, 14, -1, 1, 2, 7, 'white')
    b.box(0, 14, -3.5, 7, 1, 2, 'black')
    b.box(0, 14, -.5, 7, 2, 4, 'black', up='2233322 3444433 3444433 2222221')
    if trip:
        b.box(0, 14, 2, 5, 2, 1, 'red')
        b.box(0, 12, 3.5, 7, 3, 2, 'red', up='6555443 5444433', south='5444443 4333332 3222221')
    else:
        b.box(0, 16, -1, 5, 1, 3, 'red')
        b.box(0, 17, -2, 7, 2, 3, 'red', up='6555443 5444443 4444333', south='5444443 3222221')


def draw(b, v, on):
    (_single, _tied, _side, _paddle)[v](b, on)
