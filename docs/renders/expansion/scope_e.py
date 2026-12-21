"""Low pocket scopes. Graticule and phosphor share the top sprite of the glass."""

NAMES = ('Mint sweep', 'Side keys', 'Twin trace', 'Pulse knobs')


def screen(b, x, y, z, w, d, traces):
    # One texel per sample. Join steep steps in the column at each transition.
    pixels = [['2' if i == w//2 or j == d//2 else
               '1' if (i-w//2) % 4 == 0 or (j-d//2) % 4 == 0 else '0'
               for i in range(w)] for j in range(d)]
    for ink, samples in traces:
        assert len(samples) == w
        for i, row in enumerate(samples):
            pixels[row][i] = ink
            if i:
                prev = samples[i-1]
                for k in range(min(prev, row)+1, max(prev, row)):
                    pixels[k][i] = ink
    palette = dict(m='6CFFC1', a='FFDA55', c='62E7FF',
                   **{'0': '0C182A', '1': '192F45', '2': '2C475E'})
    b.box(x, y, z, w, 1, d, 'black', up=(pixels, palette))


def draw(b, v, active):
    if v == 0:
        # Wide uninterrupted screen.
        b.box(0, 4, 0, 19, 3, 15, 'black')
        screen(b, 0, 7, 0, 17, 13, [('m', [6, 4, 2, 1, 1, 1, 2, 4, 6,
                                               8, 10, 11, 11, 11, 10, 8, 6])])
    elif v == 1:
        b.box(0, 4, 0, 19, 4, 13, 'gold')
        screen(b, -2, 8, 0, 13, 11, [('c', [5, 2, 2, 5, 8, 8, 5, 2, 2, 5, 8, 8, 5])])
        for z in (-3, 2):
            b.box(7, 8, z, 3, 1, 3, 'black')
    elif v == 2:
        b.box(0, 4, 0, 17, 3, 19, 'white')
        screen(b, 0, 7, -2, 15, 13, [
            ('a', [3, 1, 1, 2, 4, 5, 5, 3, 1, 1, 2, 4, 5, 5, 3]),
            ('c', [11, 11, 10, 8, 7, 7, 9, 11, 11, 10, 8, 7, 7, 9, 11])])
        for x, mat in ((-5, 'blue'), (0, 'black'), (5, 'black')):
            b.box(x, 7, 7, 3, 1, 3, mat)
    else:
        b.box(0, 4, 0, 19, 2, 17, 'iron')
        b.box(0, 6, 0, 19, 2, 17, 'white')
        screen(b, 0, 8, -3, 17, 9, [('a', [7, 7, 1, 1, 1, 1, 7, 7, 7,
                                               7, 1, 1, 1, 1, 7, 7, 7])])
        for x in (-5, 5):
            b.box(x, 8, 5, 5, 2, 5, 'black', up=('55w43 44w43 44443 44443 33332',
                                                    {'w': 'F4F7FF'}))
