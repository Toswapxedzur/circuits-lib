"""Matched ultrasonic cans with a dark mesh inside the rolled metal lip."""

NAMES = ('Twin cans', 'Pin mount', 'Deep barrels', 'Upward pair')

# Each row is one horizontal course of a can. The varying widths clip the corners.
FACES = {
    9: ('66655', '65aaa54', '65ababa54', '5abcbcbA4', '5acbcbcA4',
        '4AbcbcbA3', '43AAAAA33', '43AAA32', '43322'),
    7: ('66555', '65aaa54', '5abcbA4', '5acbcA4', '4AbcbA3', '43AAA32', '43322'),
}
MESH = {'a': '172238', 'A': '0B1321', 'b': '465771', 'c': '202D42'}


def _can(b, x, y, back, size, length, up):
    for index, row in enumerate(FACES[size]):
        w = len(row)
        shade = ('565443322' if size == 9 else '5544322')[index]
        rolled = '6' + '5' * (w // 2) + '4' * (w - 2 - w // 2) + '3'
        if up:
            b.box(x, y, back + index, w, length, 1, 'steel',
                  up=([row], MESH), south=[rolled] + ['4' + rolled[1:]] * (length - 2) + ['3' * w],
                  east=[shade] * length, west=[shade] * length)
        else:
            b.box(x, y + size - 1 - index, back + length / 2, w, 1, length, 'steel',
                  south=([row], MESH), up=[rolled] * (length - 1) + ['5' * w],
                  east=[shade * (length - 1) + '4'], west=[shade * (length - 1) + '4'])


def draw(b, v, active):
    if v == 3:
        b.box(0, 4, 0, 19, 1, 11, 'green')
        for x in (-5, 5):
            _can(b, x, 5, -4, 9, 6, True)
        return

    size, length, lift, board = ((9, 6, 0, 'blue'), (7, 5, 3, 'green'), (9, 10, 0, 'black'))[v]
    back = -length // 2 + .5
    if lift:
        for x in (-5, -2, 2, 5):
            b.box(x, 4, back - .5, 1, lift, 1, 'steel')
    b.box(0, 4 + lift, back - .5, 19, size + 2, 1, board)
    for x in (-5, 5):
        _can(b, x, 5 + lift, back, size, length, False)
