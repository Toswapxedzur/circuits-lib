"""Bench oscilloscopes with phosphor traces on a faint graticule."""

NAMES = ('Side controls', 'Wide CRT', 'Pulse monitor', 'Dial shelf')


def tube(b, x, y, front, trace, half_height):
    # Offset from centre, in pixels. A pair of adjacent marks joins steeper steps.
    rows = ['4' * (len(trace) + 2)]
    for j in range(-half_height, half_height + 1):
        line = []
        for i, value in enumerate(trace):
            mark = 'g' if j == 0 or i == len(trace) // 2 else 's'
            if j == -value or (i and abs(value - trace[i-1]) > 1
                               and min(value, trace[i-1]) < -j < max(value, trace[i-1])):
                mark = 'p'
            line.append(mark)
        rows.append('3' + ''.join(line) + '1')
    rows.append('1' * len(rows[0]))
    b.box(x, y, front + .5, len(rows[0]), len(rows), 1, 'black',
          south=(rows, {'p': '78FF8A', 's': '07292B', 'g': '155044'}))


def dial(b, x, y, front, material):
    b.box(x, y, front + 1, 3, 3, 2, material,
          south=(['4i3', '3i2', '221'], {'i': 'F8F8E6'}))


def draw(b, v, active):
    sine = [0, 1, 2, 2, 1, 0, -1, -2, -2, -1, 0]
    if v == 0:
        b.box(0, 4, -1, 19, 15, 13, 'white')
        tube(b, -2, 6, 5.5, sine, 4)
        for y, colour in ((6, 'blue'), (10, 'black'), (14, 'black')):
            dial(b, 7, y, 5.5, colour)
    elif v == 1:
        b.box(0, 4, -1, 19, 18, 15, 'cream')
        tube(b, 0, 10, 6.5, [0, 2, 3, 2, 0, -2, -3, -2, 0, 2, 3, 2, 0, -2, -3], 4)
        for x in (-6, 6):
            dial(b, x, 6, 6.5, 'black')
        b.box(0, 6, 7, 3, 2, 1, 'red')
    elif v == 2:
        b.box(0, 4, -1, 19, 14, 9, 'iron')
        tube(b, 2, 5, 3.5, [-2, -2, 2, 2, 2, -2, -2, -2, 2, 2, 2], 4)
        for y in (7, 12):
            dial(b, -7, y, 3.5, 'amber')
    else:
        b.box(0, 4, -.5, 17, 4, 16, 'white')
        b.box(0, 8, -3.5, 17, 13, 10, 'teal')
        tube(b, 0, 9, 1.5, sine + [1, 2], 4)
        for x in (-5, 0, 5):
            b.box(x, 8, 5, 3, 2, 3, 'black', up=['363', '362', '221'])
