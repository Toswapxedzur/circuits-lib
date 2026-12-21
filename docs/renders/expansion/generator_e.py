"""Signal sources with a small waveform window and indexed frequency knob."""

NAMES = ('Sine wheel', 'Pulse wheel', 'Ramp dial', 'Vertical pair')


def dial(b, x, y, z, mat, wide=False):
    # Cut the knob corners by one pixel. The index is part of its top face.
    r = 3 if wide else 2
    size = 2*r+1
    ink = {'i': '182A41' if mat == 'white' else 'FFFAE5'}
    b.box(x, y, z, size, 3, size-2, mat,
          up=(['.'*r+'i'+'.'*r]+['.'*size]*(size-3), ink))
    b.box(x, y, z-r, size-2, 3, 1, mat, up=(['.'*(r-1)+'i'+'.'*(r-1)], ink))
    b.box(x, y, z+r, size-2, 3, 1, mat)


def window(b, x, y, z, trace, colour):
    rows = trace.split()
    b.box(x, y, z, len(rows[0]), 1, len(rows), 'black',
          up=(rows, {'o': colour, '-': '111E30'}))


def draw(b, v, active):
    if v == 0:
        b.box(0, 4, 0, 19, 3, 11, 'white')
        window(b, -4, 7, 0, '''
            ---------
            --oo-----
            -o--o----
            -o--o--o-
            ----o--o-
            -----oo--
            ---------''', '62FAAE')
        dial(b, 5, 7, 0, 'blue', True)
    elif v == 1:
        b.box(0, 4, 0, 19, 4, 9, 'black')
        window(b, 3, 8, 0, '''
            -----------
            --ooo---oo-
            --o-o---o--
            --o-o---o--
            --o-o---o--
            -oo-ooooo--
            -----------''', 'FFCF49')
        dial(b, -6, 8, 0, 'white')
    elif v == 2:
        b.box(0, 4, 0, 17, 2, 11, 'black')
        b.box(0, 6, 0, 17, 2, 11, 'teal')
        window(b, -3, 8, 0, '''
            ---------
            ------o--
            -----oo--
            ----o-o--
            ---o--o--
            --o---o--
            -o----oo-
            ---------
            ---------''', '75EBFF')
        dial(b, 5, 8, 0, 'black')
    else:
        b.box(0, 4, 0, 13, 3, 15, 'iron')
        window(b, 0, 7, 3.5, '''
            -----------
            ---o-----o-
            --o-o---o--
            -o---o-o---
            ------o----
            -----------''', '7CFFBD')
        dial(b, 0, 7, -3, 'amber', True)
