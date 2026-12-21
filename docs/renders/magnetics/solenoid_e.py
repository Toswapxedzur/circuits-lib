"""Open-frame pull solenoids. Only the shafts and their end fittings travel."""

NAMES = ("Window frame", "Pull eye", "Upright gate", "Twin plunger")


def _shaft(b, x, y, length):
    # A continuous reflection along the polished sliding surface.
    b.box(x, y, 0, length, 3, 3, 'steel',
          up=[t * length for t in '654'],
          south=[t * length for t in '532'])


def _window(b, on):
    # A closed return frame doubles as a guide for the end of the shaft.
    # The brass stop travels inside the window. The pin projects to the right.
    for y in (4, 14):
        b.box(0, y, 0, 19, 1, 7, 'iron')
    for x in (-9, 9):
        b.box(x, 5, 0, 1, 9, 7, 'iron')
    for x in (-8, 0):
        b.box(x, 5, 0, 1, 9, 9, 'black')
    b.coil(-4, 6, 0, 7, 7, 7, tone='russet')
    collar = 2.5 if on else 6.5
    _shaft(b, (collar-.5)/2, 8, int(collar-1.5))
    b.box(collar, 7, 0, 2, 5, 5, 'gold')
    _shaft(b, (collar+9.5)/2, 8, int(7.5-collar))
    extension = 1 if on else 5
    _shaft(b, 9.5 + extension/2, 8, extension)


def _eye(b, on):
    # The return strap crosses the back of the bobbin, leaving its top open.
    b.box(4, 4, 0, 11, 2, 7, 'black')
    b.box(4, 6, -4, 11, 9, 1, 'iron')
    for x in (-1, 9):
        b.box(x, 6, 0, 1, 9, 7, 'iron', south='5 4 4 4 3 3 3 2 2')
    b.coil(4, 7, 0, 9, 7, 7, tone='amber')
    travel = 1 if on else 5
    _shaft(b, -1.5 - travel / 2, 9, travel)
    # Pierced end lug. The pin hole goes all the way through.
    x = -4 - travel
    for y in (8, 12):
        b.box(x, y, 0, 5, 1, 3, 'steel')
    for dx in (-2, 2):
        b.box(x + dx, 9, 0, 1, 3, 3, 'steel')


def _upright(b, on):
    b.box(0, 4, 0, 11, 1, 9, 'iron')
    for x in (-5, 5):
        b.box(x, 5, 0, 1, 8, 7, 'iron', south='3 3 4 4 3 3 2 2')
    b.coil(0, 5, 0, 9, 8, 7, axis='y')
    b.box(0, 13, 0, 11, 1, 7, 'iron', south='44433333322')
    b.box(0, 14, 0, 7, 1, 5, 'black')
    travel = 1 if on else 6
    b.box(0, 15, 0, 5, travel, 3, 'steel',
          south=['46543'] * (travel - 1) + ['35432'],
          up='66554 55443 44433')


def _twin(b, on):
    # Two short bobbins share one folded frame and pull one rigid crosshead.
    b.box(0, 4, 0, 17, 1, 7, 'iron')
    travel = 1 if on else 5
    for side in (-1, 1):
        x = 4 * side
        b.box(8 * side, 5, 0, 1, 7, 7, 'iron')
        b.coil(x, 5, 0, 7, 7, 5, axis='y', tone='russet')
        b.box(4.5 * side, 12, 0, 8, 1, 7, 'iron')
        b.box(x, 13, 0, 3, travel, 3, 'steel', south=['543'] * travel)
    b.box(0, 13 + travel, 0, 11, 2, 3, 'steel',
          up='66665555544 55554444443 44443333333', south='54444444443 33333333322')


def draw(b, v, on):
    (_window, _eye, _upright, _twin)[v](b, on)
