"""AA wraps: rolled edge, polarity print, lightning, diagonal stripe.
Motor and rotor: satin, slotted, swept, raised perimeter.
All drawings read in local coordinates so each blade keeps the same leading edge.
"""

ORANGE = 'A8450C C8530C E26A13 F27B1B FF942B FFB94E FFE18D 87360B'
BLACK = '141520 21222F 2E303F 3C4050 4C5365 646C80 ECEEF9'
STEEL = '64728D 8191AE A1B4D5 C2D6F6 E9F6FF'
TRAY = '941124 B51320 C51A1D D8201D E72D25 F13F30 FF6044'
WHITE = '8590AA A5AEC4 BDC5D9 D5DBE9 E7EBF5 F5F7FF FFFFFF'
FROST = '8897B47F A0AFC97F B5C3DB7F CDD9EC7F E4EBFA7F F4F9FF7F FFFFFF7F'
SIDES = ('south', 'east', 'north', 'west')

# Each pair of drawings gives the top and the long side of one wrapper.
# Orange film and black cap meet at the space. Their palettes are independent.
WRAPS = [
    ("""344444433332 344432
        455555444443 455443
        444444433333 344333
        333333333343 233332
        333222223333 222332
        222222233332 122221""",
     """344444333332 344433
        233333333343 233332
        233322233333 222232
        222222222332 122222
        222211112222 111221
        111111111111 011110"""),
    ("""344444443332 333342
        333333333332 236232
        337773333332 266632
        333333332232 226222
        333322222222 222221
        222222222221 111111""",
     """344444333332 333332
        333333333332 233322
        333333322232 222222
        333322222222 222221
        222222222221 111111
        111111111110 011110"""),
    ("""233333663334 233343
        344446633334 233343
        344466663334 222342
        333336633324 222231
        333363322224 122231
        222222222213 111121""",
     """344443333335 233343
        333333333334 222342
        333332222234 222232
        222222222224 122231
        222211112213 111121
        111111111112 011110"""),
    ("""344433155433 443332
        443331554333 344432
        333315543333 233343
        333155433332 222333
        331554333322 222233
        215543332222 112222""",
     """315543333333 333432
        331554333333 233342
        333155433332 222333
        233315543322 222223
        222331554222 122222
        111222144211 011111"""),
]

# Recessed folds around the ends of the film.
END = [
    """344443 344443
       433333 411112
       433332 312312
       333222 312212
       332222 211112
       222221 222221""",
    """344443 333333
       433332 322222
       377772 321122
       333332 321122
       333322 222222
       222221 211111""",
    """455554 344443
       533334 432232
       533324 421122
       533324 321122
       432224 332232
       444443 222221""",
    """344443 333433
       443333 344332
       433332 431122
       333322 331122
       333222 233322
       222221 122221""",
]

# Thin plastic tray. The 14-pixel end plates and the 17-pixel side plates
# have different lip, moulding and shadow shapes.
WALLS = [
    ('45555433333444 33333333333332 22222111222221',
     '44555543333334443 33333333333333332 22222222111222221'),
    ('45544333445543 32222333222232 21111222111121',
     '45544333333344554 32222333333322223 21111222222211112'),
    ('45433334455432 34333223344322 22221112222211',
     '44554333334455543 33443332233443333 22222211122222221'),
    ('45334533345333 34223422234222 23112311123111',
     '45334533333453345 34223422222342234 23112311111231123'),
]


def cell(v, paint, nub, orange, black, seated=False, reverse=False):
    """Lay a 12+6 wrap on the loose cell, trimming plain film for the 10+5 pair."""
    for side, index, palette in ((0, orange, ORANGE), (1, black, BLACK)):
        def strip(art):
            rows = [r.split()[side] for r in art.splitlines()]
            if seated:
                rows = [r[:4] + r[5:] if side else r[0] + r[2:10] + r[-1] for r in rows]
            return rows

        top, front = map(strip, WRAPS[v])
        end = [r.split()[side] for r in END[v].splitlines()]
        bottom = [line.translate(str.maketrans('2345', '1234')) for line in front[::-1]]
        if reverse:
            top = [r[::-1] for r in top[::-1]]
            bottom = [r[::-1] for r in bottom[::-1]]
        upper = index + int(seated)
        paint(upper, 'up', top, palette)
        paint(index, 'down', bottom, palette)
        for face in SIDES:
            if face in ('south', 'north'):
                rows = [r[::-1] for r in front] if (face == 'north') != reverse else front
            else:
                rows = end
            if seated:
                paint(upper, face, rows[:4], palette)
                paint(index, face, rows[4:], palette)
            else:
                paint(index, face, rows, palette)
        if seated:
            # Buried faces at the horizontal split of each wrapper box.
            paint(index, 'up', top, palette)
            paint(upper, 'down', bottom, palette)
    for face, field in zip(('east', 'west', 'south', 'north', 'up', 'down'),
                           ('433 322 211', '433 322 211', '3 2 1', '3 2 1', '3 4 3', '1 1 0')
                           if seated else ('43 21', '43 21', '3 1', '3 1', '4 3', '1 0')):
        paint(nub, face, field.split(), STEEL)


def battery(v, model, paint):
    end, side = WALLS[v]
    for i in range(25, 31):
        rows = (end if i < 27 else side).split()
        for face in model['elements'][i]['faces']:
            paint(i, face, rows[-2:] if i >= 29 else rows, TRAY)
    cell(v, paint, 31, 34, 32, seated=True)
    cell(v, paint, 36, 39, 37, seated=True, reverse=True)


# Seven-pixel cap, two pixels of rim, six pixels of housing.
MOTOR = [
    ('4555554 5666554 5665554 5555544 4555444 4444443 4333333',
     '4555544 3444433',
     '2333332 4555543 4555443 4544443 3444433 3333322'),
    ('4555554 5522254 5245423 5253523 5244423 4522243 4433333',
     '4555554 3333332',
     '2333332 4555554 4040403 4040403 4555553 3333332'),
    ('4555255 5662554 5525544 5255524 4555244 4442443 4323333',
     '4554455 3443344',
     '2333332 4555424 4552244 4522443 4224433 3233332'),
    ('4555554 5123214 5255523 5356523 5255423 4122213 4333333',
     '4555554 2333332',
     '2333332 4555554 4233324 4244434 4555554 2333332'),
]


def motor(v, paint):
    cap, lip, shell = [s.split() for s in MOTOR[v]]
    paint(16, 'up', cap, WHITE)
    seat = '3333333 3222223 3222223 3222223 3222223 3222223 3333333'.split()
    for i, edge in [(16, lip), (15, shell)]:
        for face in SIDES:
            paint(i, face, edge, WHITE)
        paint(i, 'down', seat, WHITE)
    paint(15, 'up', seat, WHITE)


# Blade from the core to the rightmost tip. Both long edges follow the
# drawing around the fold, so the stepped details meet across all four arms.
ROTOR = [
    ('234445555 344556665 344455555 233344444 112222333',
     '34443 45543 45433 33322 22221'),
    ('344440662 455550662 455550662 344440662 233330552',
     '33433 41013 40403 31013 33332'),
    ('223345566 223456644 234564433 345643332 456433222',
     '23345 23453 34532 45322 53221'),
    ('345566654 412222214 423344324 411222214 344444443',
     '34443 41013 40203 31013 23332'),
]


def rotate(rows, turns):
    for _ in range(turns):
        rows = [''.join(col) for col in zip(*rows[::-1])]
    return rows


def fan(v, paint):
    blade, hub = [s.split() for s in ROTOR[v]]
    paint(0, 'up', hub, BLACK)
    paint(0, 'down', hub, BLACK)
    for face in SIDES:
        paint(0, face, ['23221'], BLACK)
    for i, turns in ((1, 1), (2, 3), (3, 0), (4, 2)):
        surface = rotate(blade, turns)
        paint(i, 'up', surface, FROST)
        paint(i, 'down', surface, FROST)
        for j, face in enumerate(SIDES):
            edge = rotate(surface, j)[-1]
            paint(i, face, [edge.translate(str.maketrans('123456', '012345'))], FROST)


def draw(name, v, model, paint):
    if name == 'battery_cell':
        cell(v, paint, 2, 0, 1)
    elif name == 'battery':
        battery(v, model, paint)
    elif name == 'motor':
        motor(v, paint)
    elif name == 'fan':
        fan(v, paint)
    else:
        raise ValueError(name)
