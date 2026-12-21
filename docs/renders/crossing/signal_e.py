"""Three-aspect signals E–H, with square lenses facing the player."""

NAMES = ('Yellow case', 'Yellow rim', 'Twin feet', 'Crossbar')


def draw(b, v, state):
    if v == 0:
        # Short, deep yellow head. Each lamp has its own black sunshade.
        b.box(0, 4, 0, 5, 4, 5, 'black', south='22221 33332 33332 33332')
        b.box(0, 8, 0, 7, 21, 5, 'gold',
              up='5555444 5544444 4444444 4444443 4444333',
              south='4443332 4333332 4333332 4333332 3333332 3333332 3222222 '*3)
        for i, y in enumerate((23, 16, 9)):
            b.lens(0, y, 3, 5, i, state)
            b.box(0, y+5, 3.5, 7, 1, 2, 'black', up='3333332 4444333')
    elif v == 1:
        # The backing projects by one texel around the entire dark face.
        b.box(0, 4, 0, 7, 1, 7, 'iron')
        b.box(0, 5, 0, 3, 4, 3, 'steel', south='342 453 453 342')
        b.box(0, 9, 0, 9, 21, 3, 'gold',
              up='555554444 544444444 444444433',
              south=['555444443'] + ['4'+'3'*7+'2']*19 + ['333322222'])
        b.box(0, 10, 2, 7, 19, 1, 'black', south=['3222221']*18+['2111111'])
        for i, y in enumerate((23, 17, 11)):
            b.lens(0, y, 3, 5, i, state)
    elif v == 2:
        # Low horizontal housing with a common lip and two steel feet.
        for x in (-6, 6):
            b.box(x, 4, 0, 3, 3, 3, 'steel', south='342 453 342')
        b.box(0, 7, 0, 19, 7, 5, 'black',
              up='5555544444444444444 4444444444444444443 4444444444444444433 4444444444444444333 3333333333333333333',
              south=['3'+'2'*17+'1']*6+['2'+'1'*18])
        b.box(0, 13, 3.5, 19, 1, 2, 'black', up=['3'*19, '4'*8+'3'*11])
        for i, x in enumerate((-6, 0, 6)):
            b.lens(x, 8, 3, 5, i, state)
    else:
        # Centre-mounted yellow horizontal signal with three short hoods.
        b.box(0, 4, 0, 7, 2, 5, 'black')
        b.box(0, 6, 0, 3, 4, 3, 'iron', south='232 342 342 342')
        b.box(0, 10, 0, 19, 7, 3, 'gold',
              up=['5'*8+'4'*11, '5'*4+'4'*14+'3', '4'*16+'3'*3],
              south=['4'*9+'3'*10]+['4'+'3'*17+'2']*5+['3'*7+'2'*12])
        for i, x in enumerate((-6, 0, 6)):
            b.lens(x, 11, 2, 5, i, state)
            b.box(x, 16, 2.5, 5, 1, 2, 'black', up='33332 44433')
