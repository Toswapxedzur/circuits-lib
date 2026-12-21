"""Four-terminal bridges with the pin functions printed directly on the case."""

NAMES = ('Gull wing', 'Dual inline', 'Bolt mount', 'Single inline')

INK = {'x': 'F1F5F7'}


def marked(width, depth, positive):
    # Diagonally opposite DC corners. The other two pins carry AC.
    space = '.'*(width-10)
    if positive:
        symbols = ['.x.'+space+'.....', 'xxx'+space+'.xx.x', '.x.'+space+'x..x.']
    else:
        symbols = ['.....'+space+'...', '.xx.x'+space+'xxx', 'x..x.'+space+'...']
    rows = ['.'+line+'.' for line in symbols]
    gap = ['.'*width]*(depth-4)
    return ['.'*width]+rows+gap if positive else gap+rows+['.'*width]


def draw(b, v, active, solid=False):
    if v == 3:
        for x in (-6, -2, 2, 6):
            b.box(x, 4, 0, 1, 4, 1, 'steel')
        face = ['.'*19]*6 + ['...x...............',
                               '..xxx..x...x..xxx..',
                               '...x..x.x.x.x......', '.'*19]
        b.box(0, 8, 0, 19, 10, 5, 'black', south=(face, INK))
        return

    if v == 2:
        if solid:
            # Same package and terminal printing as C, without a bore or bevel.
            for x in (-6,6):
                for z in (-6,6):
                    b.box(x,4,z,1,2,1,'steel')
            rows = marked(17,7,True) + ['.'*17]*3 + marked(17,7,False)
            b.box(0,6,0,17,6,17,'black',up=(rows,INK))
            return
        # The original option has a mounting bore.
        for x in (-6, 6):
            for z in (-6, 6):
                b.box(x, 4, z, 1, 2, 1, 'steel')
        for side in (-1, 1):
            b.box(side*5, 6, 0, 7, 6, 3, 'black',
                  up=['4444443']*3 if side < 0 else ['3444443']*3)
            rows = marked(17, 7, side < 0)
            # Span the joint with one uninterrupted top surface.
            start = 0 if side < 0 else 10
            rows = [''.join(c if c == 'x' else
                            '5' if z == 0 and x < 9 else
                            '3' if z == 16 or x == 16 or z in (6, 10) and 7 <= x <= 9 else '4'
                            for x, c in enumerate(row)) for z, row in enumerate(rows, start)]
            b.box(0, 6, side*5, 17, 6, 7, 'black', up=(rows, INK))
        return

    width, depth, height, lift = ((11, 13, 3, 1), (13, 15, 5, 3))[v]
    for side in (-1, 1):
        for z in (-4, 4):
            b.box(side*6, 4, z, 1, 3 if v == 0 else lift, 3 if v == 0 else 1, 'steel')
            if v == 0:
                b.box(side*8, 4, z, 3, 1, 3, 'steel')
    top = marked(width, depth//2, True)
    bottom = marked(width, depth//2, False)
    rows = top+['.'*width]+bottom
    b.box(0, 4+lift, 0, width, height, depth, 'black', up=(rows, INK))
