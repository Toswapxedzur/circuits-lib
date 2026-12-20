"""Two exposed contacts per touch switch, on the nine-unit lime board."""

NAMES = ['Wide comb', 'Two metals', 'Four fingers', 'Silver rails',
         'Gold tips', 'Ribbed pads', 'Folded leaves', 'Nested tracks']
STOPS = [6, 5, 6, 6, 7, 5, 6, 5]


def printed(b, body, foil, pattern):
    """Etch two electrodes into one flat tile with a one-pixel bare rim."""
    rows = pattern.split()
    w, d = len(rows[0]) + 2, len(rows) + 2
    palette = dict(zip('abcdefg', foil.split()))
    art = ['5' * (w // 2) + '4' * (w - w // 2)]
    for j, row in enumerate(rows):
        # A soft reflection crosses the entire sheet before etching.
        sheen = 'eefffeeeddddeeeee'
        art.append('4' + ''.join(sheen[i + j // 2] if t != '.' else '2'
                                 for i, t in enumerate(row)) + '3')
    art.append('3' * w)
    if body=='green':
        # The first metal comb is printed directly on the existing board.
        palette.update({'2':'114F43','3':'176351','4':'188958','5':'24A36A'})
        b.print_on_board(0,0,art,palette)
    else:
        b.box(0,4,0,w,1,d,body,up=(art,palette),south='3'*(w//2)+'2'*(w-w//2))


GOLD = '84461B B56E20 D99321 F1B72C FFCE46 FFE578 FFF5BD'
SILVER = '334359 536582 758AA5 9EB1C7 B7CFE0 D6E6F4 F6FDFF'


def draw(b, v):
    if v == 0:
        printed(b, 'green', GOLD, '''
            LLLLLLLLLL.RR
            LLLLLLLLLL.RR
            LL.........RR
            LL.RRRRRRRRRR
            LL.........RR
            LLLLLLLLLL.RR
            LLLLLLLLLL.RR
        ''')
    elif v == 1:
        b.box(0, 4, 0, 11, 1, 5, 'black', south='33333222221')
        for x, metal in ((-3, 'copper'), (3, 'gold')):
            b.box(x, 5, 0, 5, 1, 5, metal, south='34332',
                  up='55654 45554 45543 55443 44333')
    elif v == 2:
        printed(b, 'black', SILVER, '''
            LLLLLLLL...
            LL....LL.RR
            LL.RR.LL.RR
            LL.RR.LL.RR
            LL.RR.LL.RR
            LL.RR....RR
            ...RRRRRRRR
        ''')
    elif v == 3:
        for x in (-6,6):
            b.box(x,4,0,1,1,5,'black',south='3')
        for z in (-1.5,1.5):
            b.box(0,5,z,11,0,2,'steel',up='55665544555 45554433444')
    elif v == 4:
        # Small plated contact areas on the inner ends of two flat strips.
        metal=dict(zip('abcdefg',SILVER.split()))
        metal.update(zip('hijklmn',GOLD.split()))
        b.box(0,4,0,15,1,5,'cream',south='444443333333332',
              up=('665555555555544 5fffmnm5nmmffe4 5feemml4mlleee4 4eddllk4llkedd3 444444444444433',metal))
    elif v == 5:
        for x in (-3, 3):
            b.box(x, 4, 0, 5, 1, 7, 'copper', up=['33333'] * 7, south='33222')
            for dx in (-2, 0, 2):
                b.box(x + dx, 5, 0, 1, 1, 7, 'copper',
                      up=list('5565443'), south='3')
    elif v == 6:
        for s in (-1, 1):
            # The outer edge folds down to the trace, leaving the inner end free.
            b.box(6 * s, 4, 0, 0, 2, 5, 'gold', east='44433 33322')
            b.box(3.5 * s, 6, 0, 5, 0, 5, 'gold', up='55665 45554 45543 55443 44333')
    else:
        printed(b, 'teal', GOLD, '''
            RRRRRRRRR
            ........R
            LLLLLLL.R
            L.......R
            L.RRRRRRR
            L........
            LLLLLLLLL
        ''')
