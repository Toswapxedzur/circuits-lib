"""Open-frame relays with upright windings and a three-unit contact throw."""

NAMES = ('Straight blade', 'Offset blade', 'Twin bobbin', 'Drop link')


def _spool(b, x, z, w, d, h, tone='copper'):
    """Foot of iron yoke, two insulating cheeks and an exposed pole face."""
    b.box(x, 4, z, w+2, 1, d+2, 'iron')
    b.box(x, 5, z, w+2, 1, d+2, 'black')
    b.coil(x, 6, z, w, h, d, axis='y', tone=tone)
    b.box(x, 6+h, z, w+2, 1, d+2, 'black')
    b.box(x, 7+h, z, 3, 1, 3, 'iron', up='565 443 332')


def _contacts(b, x, z, seat, side):
    """Silver tongue fits under the rear lip so its tip remains visible."""
    b.box(x, 4, z, 3, 1, 3, 'black')
    b.box(x, 5, z, 1, seat-6, 3, 'steel')
    b.box(x, seat-1, z, 3, 1, 3, 'gold', up='665 554 443', south='543')
    # The far terminal bends over the moving contact from the outer side.
    b.box(x+3*side, 4, z-.5, 1, seat+1, 2, 'iron')
    b.box(x+side, seat+5, z-.5, 5, 1, 2, 'steel', up='66544 55433')
    b.box(x, seat+4, z-.5, 3, 1, 2, 'gold', south='654')


def _straight(b, on):
    _spool(b, -3, -3, 7, 7, 6)
    b.box(-8.5, 4, -3, 2, 14, 5, 'iron')
    _contacts(b, 5, -3, 14, 1)
    y = 14 if on else 17
    b.box(-.5, y, -3, 14, 1, 3, 'steel',
          up='45666655444443 44556554444333 34445443333222',
          south='33444333222332')


def _offset(b, on):
    # A wide, low winding behind the switch. The bent blade brings the
    # contacts forward, leaving the front face of the copper uncovered.
    _spool(b, 3, -5, 9, 7, 5, 'amber')
    b.box(9, 4, -5, 1, 13, 3, 'iron')
    _contacts(b, -5, 1, 13, -1)
    y = 13 if on else 16
    b.box(4.5, y, -5, 8, 1, 3, 'steel', up='56665443 45654433 44543332')
    b.box(2, y, -2, 3, 1, 3, 'steel', up='454 543 543')
    b.box(-1.5, y, 1, 10, 1, 3, 'steel', up='5666544543 4555444433 3444333332')


def _twin(b, on):
    y = 14 if on else 17
    for x in (-5, 5):
        _spool(b, x, -5, 5, 5, 6, 'russet')
        b.box(x, 4, -9, 3, 14, 1, 'iron')
        b.box(x, y, -7.5, 3, 1, 2, 'steel')
    b.box(0, 4, -5, 3, 1, 3, 'iron')
    _contacts(b, 0, 2, 14, 1)
    # One armature bridges both poles. Only its centre tongue reaches out.
    b.box(0, y, -5, 13, 1, 3, 'steel',
          up='5666654445543 4555544455443 3444334443332')
    b.box(0, y, 0, 3, 1, 7, 'steel', up='454 454 543 543 443 443 332')


def _drop(b, on):
    # The pale insulating link lets the transfer spring sit low on the board.
    _spool(b, 4, -3, 7, 9, 7)
    b.box(9, 4, -3, 1, 15, 5, 'iron')
    _contacts(b, -6, -3, 8, -1)
    y = 8 if on else 11
    b.box(2.5, y+7, -3, 12, 1, 3, 'steel',
          up='566655444443 455544444433 344433333332')
    b.box(-2, y+1, -3, 3, 6, 3, 'cream', south='332 443 443 443 432 321')
    b.box(-4, y, -3, 7, 1, 3, 'steel', up='6655443 5554433 4433332')


def draw(b, v, on):
    (_straight, _offset, _twin, _drop)[v](b, on)
