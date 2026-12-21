"""Wall bells with a pressed red gong and a sliding hammer."""
NAMES = ('Right hammer', 'Left hammer', 'Understrike', 'Top hammer')


def gong(b, x, y):
    # A shallow stamped dome. Shade the face continuously across the steps.
    face = (
        '   4555443   ',
        '  455544433  ',
        ' 45665444332 ',
        '4556544433332',
        '4554444333332',
        '4444443333332',
        '4444333333322',
        '3443333333322',
        '3333333333222',
        '3333333332221',
        ' 23333322221 ',
        '  222222211  ',
        '   2111111   ',
    )
    for start, height in ((0,1), (1,1), (2,1), (3,7), (10,1), (11,1), (12,1)):
        rows = [r.strip() for r in face[start:start+height]]
        w = len(rows[0])
        b.box(x, y+13-start-height, 1.5, w, height, 4, 'red', south=rows,
              up=['4'*w, '5'*w, '5'*(w//2)+'4'*(w-w//2), '4'*w],
              east=['1222']*height)
    b.box(x, y+5, 4, 3, 3, 1, 'steel', south='565 313 232')


def draw(b, v, state):
    if v == 0:
        # The upright spring travels across a broad motor case.
        b.box(0, 4, 0, 17, 4, 7, 'black')
        b.box(-3, 8, -2.5, 7, 10, 4, 'iron')
        gong(b, -3, 9)
        x = 8-3*state
        b.box(x, 8, 2, 1, 6, 1, 'steel', south='3 4 4 4 4 3')
        b.box(x, 14, 2, 3, 3, 3, 'steel', south='553 432 321')
    elif v == 1:
        # A short pin slides along the face of the rear case.
        b.box(0, 4, -2.5, 17, 12, 4, 'iron')
        gong(b, 3, 7)
        x = -8+3*state
        b.box(x, 13, 0, 1, 1, 1, 'black')
        b.box(x, 12, 2, 3, 3, 3, 'gold', south='653 432 321')
    elif v == 2:
        b.box(0, 4, -2.5, 9, 15, 4, 'black')
        gong(b, 0, 10)
        b.box(0, 4, 1.5, 9, 1, 4, 'iron')
        b.box(0, 5, 2, 1, 1+2*state, 1, 'steel')
        b.box(0, 6+2*state, 2, 5, 2, 3, 'gold', south='56543 44332')
    else:
        b.box(0, 4, -2.5, 7, 15, 4, 'iron')
        b.box(0, 19, -2.5, 5, 4, 4, 'iron')
        gong(b, 0, 5)
        y = 21-3*state
        b.box(0, y, 0, 1, 1, 1, 'iron')
        b.box(0, y, 2, 3, 2, 3, 'gold', south='654 322')
