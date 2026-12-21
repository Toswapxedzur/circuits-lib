"""Blade, rewirable, strip and box fuses for the two-post orange strip."""

NAMES = ('Blade fuse', 'Porcelain cradle', 'Bolt-down strip', 'Box fuse')


def _bridge(b, blown, y, z, depth, metal):
    """Five pixels of the narrowest section melt away between the two tips."""
    if blown:
        for side in (-1, 1):
            b.box(3*side, y, z, 1, 1, depth, 'black', up=['1']*depth, south='0')
    else:
        b.box(0, y, z, 7, 1, depth, metal,
              up=['6655544', '5544433', '4443333'][:depth], south='5544443')


def _blade(b, blown):
    # A flat pair of tinned tabs plugs into two ferrules. The moulding has
    # a continuous blue back and two top shoulders with exposed test pads.
    for s in (-1, 1):
        b.box(5*s, 4, 0, 5, 1, 3, 'iron')
        b.box(5*s, 5, 0, 3, 4, 1, 'steel', south='453 553 443 332')
        b.box(6*s, 9, .5, 3, 6, 2, 'blue', south='332 443 443 433 332 221')
        b.box(6.5*s, 15, 0, 4, 1, 5, 'blue')
        b.box(6*s, 16, 0, 1, 1, 3, 'steel')
        b.box(4*s, 9, 0, 1, 5, 1, 'steel', south='5 4 4 3 3')
    b.box(0, 9, -1, 15, 6, 1, 'blue', south=['332221111122233']*6)
    b.box(0, 9, 0, 7, 1, 1, 'blue')
    b.box(0, 9, 1, 9, 1, 1, 'blue')
    b.box(0, 15, -1.5, 9, 1, 2, 'blue')
    b.box(0, 10, 1.5, 9, 6, 0, 'glass', south=['533333334']*6)
    b.box(0, 16, .5, 9, 0, 2, 'glass', up='544333334 433333334')
    _bridge(b, blown, 13, 0, 1, 'steel')


def _porcelain(b, blown):
    # The back wall and low front rim leave the copper wire in plain view.
    b.box(0, 4, 0, 17, 2, 7, 'cream')
    b.box(0, 6, -3, 17, 4, 1, 'cream')
    b.box(0, 6, 3, 17, 1, 1, 'cream')
    for s in (-1, 1):
        b.box(8*s, 6, 0, 1, 4, 5, 'cream')
        b.box(6*s, 6, 0, 3, 3, 5, 'gold')
        b.box(6*s, 9, 0, 3, 1, 3, 'steel', up='655 111 443')
        b.box(4*s, 8, 0, 1, 1, 1, 'copper')
    _bridge(b, blown, 8, 0, 1, '4A201B 642D24 7A3423 91391B AC4924 C95C30 DF7B40')


def _strip(b, blown):
    # Broad tinned lugs neck down to an offset fusible strip. The brass
    # clamps are seated on separate insulating plinths.
    for s in (-1, 1):
        b.box(7*s, 4, 0, 5, 2, 7, 'black')
        b.box(7*s, 6, 0, 5, 1, 5, 'steel')
        b.box(7*s, 7, 0, 3, 1, 3, 'gold', up='665 524 443')
        b.box(4*s, 6, 1, 1, 1, 3, 'steel')
    _bridge(b, blown, 6, 1.5, 2, 'steel')


def _box(b, blown):
    # Low-profile fusible link. A clear hood spans the folded ribbon,
    # with the square contact shoes recessed below the green case.
    for s in (-1, 1):
        b.box(5*s, 4, 0, 3, 2, 5, 'steel')
        b.box(6*s, 8, 0, 3, 4, 9, 'green')
        b.box(4*s, 8, 0, 1, 3, 5, 'steel', south='5 4 3')
    b.box(0, 6, 0, 15, 2, 9, 'green')
    b.box(0, 8, -4, 9, 4, 1, 'green')
    b.box(0, 8, 4.5, 9, 4, 0, 'glass', south=['433333334']*4)
    b.box(0, 12, .5, 9, 0, 8, 'glass', up=['544433334']+['433333333']*7)
    _bridge(b, blown, 10, 0, 3, 'steel')


def draw(b, v, on):
    (_blade, _porcelain, _strip, _box)[v](b, on)
