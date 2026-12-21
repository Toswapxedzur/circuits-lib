"""Four removable and soldered glass cartridge fuses."""

NAMES = ('Spring clips', 'Axial leads', 'Strap clamps', 'Ceramic sockets')


def _tube(b, y, span, h, d, blown):
    """Four open-ended walls meet the ferrules. Keep the centre clear for the link."""
    shine = '6' * (span // 3) + '5' * 2
    top = [shine.ljust(span, '4')] + ['3'*span]*(d-2) + ['4'*span]
    front = ['4'*span] + ['3'*span]*(h-2) + ['2'*span]
    b.box(0, y+h, 0, span, 0, d, 'glass', up=top)
    b.box(0, y, 0, span, 0, d, 'glass', up=['2'*span]*d)
    b.box(0, y, d/2, span, h, 0, 'glass', south=front)
    b.box(0, y, -d/2, span, h, 0, 'glass', south=['1'*span]*h)

    axis = y+h//2
    if blown:
        # Leave two scorched ends anchored in the caps, five pixels apart.
        length = (span-5)//2
        for side in (-1, 1):
            b.box(side*(span-length)/2, axis, 0, length, 1, 1, 'black',
                  up='1'*length, south='0'*length)
    else:
        b.box(0, axis, 0, span, 1, 1, 'steel', up='5'*span, south='4'*span)


def _clip(b, blown):
    _tube(b, 5, 13, 5, 5, blown)
    for side in (-1, 1):
        x = side*8
        b.box(x, 5, 0, 3, 5, 5, 'steel',
              up='665 555 544 444 333', south='444 333 333 222 112')
        b.box(x, 4, 0, 3, 1, 7, 'gold')
        for z in (-3, 3):
            b.box(x, 5, z, 1, 4, 1, 'gold', south='5 4 3 2')


def _axial(b, blown):
    _tube(b, 7, 9, 3, 3, blown)
    for side in (-1, 1):
        b.box(side*5.5, 7, 0, 2, 3, 3, 'steel',
              up='66 54 43', south='44 33 22')
        b.box(side*8, 8, 0, 3, 1, 1, 'steel', up='554')
        b.box(side*9, 4, 0, 1, 4, 1, 'steel')


def _strap(b, blown):
    _tube(b, 7, 11, 5, 5, blown)
    for side in (-1, 1):
        x = side*7.5
        b.box(x, 4, 0, 4, 2, 9, 'black')
        # Stepped shoulders on the large end caps clear the folded strap.
        b.box(x, 6, 0, 4, 1, 5, 'steel')
        b.box(x, 7, 0, 4, 5, 7, 'steel', south='4444 4433 3333 3222 2222')
        b.box(x, 12, 0, 4, 1, 5, 'steel', up='6665 5555 5544 4444 4333')
        for z in (-4, 4):
            b.box(x, 6, z, 2, 7, 1, 'copper', south='55 44 44 43 33 22 21')
        b.box(x, 13, 0, 2, 1, 9, 'copper', up='66 66 55 55 54 44 44 43 33')


def _socket(b, blown):
    _tube(b, 8, 11, 3, 5, blown)
    for side in (-1, 1):
        b.box(side*7.5, 4, 0, 4, 3, 7, 'white')
        b.box(side*8.5, 7, 0, 2, 6, 7, 'white', up='55 55 54 44 44 44 33')
        b.box(side*6.5, 7, 0, 2, 5, 5, 'gold',
              up='66 55 54 44 43', south='54 44 33 32 22')


def draw(b, v, on):
    (_clip, _axial, _strap, _socket)[v](b, on)
