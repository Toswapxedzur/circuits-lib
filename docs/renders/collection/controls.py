"""Controls. A has broad bevels, B recessed centres with bright end stops,
C a diagonal glint, D fluted grips and regular registration marks.
The rotary versions use a plain face, quarter points, a stepped circular
recess and eight small index marks respectively.
"""

STEEL = "495672 627392 7E90AC 95A9C6 AEC3DE CDE3F1 EDF9FF"
CHARCOAL = "1B1C26 242531 303038 404452 52596A 687185"
RED = "941124 B51320 C51A1D D8201D E72D25 F13F30 FF6044"
WHITE = "A9B3C9 C1C6D4 D1D6E2 DFE3ED EAEDF6 F9FBFF FFFFFF"

# Each drawing includes the steel surround and the charcoal well inside it.
# The other two strings wrap around the outside, front then right.
FRAMES = {
    "switch": (
        ("565443 410002 421112 454433", "343332 222211", "3222 2111"),
        ("533335 300003 300003 533335", "422224 211112", "4224 2112"),
        ("356543 310002 211013 234565", "222345 111223", "4322 2211"),
        ("242242 400004 411114 252252", "141141 121121", "2442 1221"),
    ),
    "press": (
        ("56544 41003 42103 41112 45443", "34332 22211", "32222 21111"),
        ("53335 30003 30003 30003 53335", "42224 21112", "42224 21112"),
        ("56532 41002 21003 21114 23465", "12354 11232", "54321 32111"),
        ("24242 40004 20002 40004 25252", "14141 12121", "14141 12121"),
    ),
    "varres_bar": (
        ("565443 410002 421112 454433", "344332 233222", "3322 2211"),
        ("522225 311113 311113 533335", "423324 212212", "4224 2112"),
        ("346543 210002 211013 234465", "123345 112234", "4322 3211"),
        ("253352 400004 411114 253352", "142241 131131", "2332 1221"),
    ),
    "varres_tee": (
        ("455655444333 410000000002 421111111112 455544443333",
         "344433333222 233222222111", "3222 2111"),
        ("533333333335 310000000013 310000000013 544333333445",
         "432222222234 211111111112", "4224 2112"),
        ("235665432344 211000000013 311111111113 222345665432",
         "122234554322 111123344221", "3223 2112"),
        ("252252252252 400000000004 411111111114 252252252252",
         "141141141141 121121121121", "2442 1221"),
    ),
}

# Top, front, right, back, left, underside. Each control is drawn at its
# actual resolution, including the portion hidden by its surround at rest.
SLIDER = (
    ("54 33", "32 11", "22 11", "22 01", "23 11", "11 00"),
    ("33 55", "33 11", "42 21", "22 00", "24 12", "00 11"),
    ("42 35", "24 12", "42 21", "13 01", "32 11", "01 11"),
    ("52 52", "42 21", "22 11", "13 01", "33 22", "21 21"),
)
BUTTON = (
    ("454 433 332", "332 221 110", "322 211 100", "222 111 000", "233 122 011", "111 111 000"),
    ("344 414 344", "343 121 010", "333 121 010", "232 111 000", "333 121 010", "111 101 111"),
    ("532 352 235", "124 113 001", "432 321 110", "123 112 001", "321 211 100", "100 110 011"),
    ("424 525 424", "313 313 212", "323 212 111", "313 212 101", "323 212 111", "101 101 101"),
)
POINTER = (
    ("6 5 3", "2", "234", "3", "321", "2 1 1"),
    ("2 3 6", "4", "421", "1", "113", "1 1 2"),
    ("3 6 3", "2", "352", "1", "132", "1 2 1"),
    ("5 2 5", "3", "313", "2", "212", "2 1 2"),
)

# The 7x7 white dial. Each face uses relief within the white ramp.
DIAL = (
    ("""5655544
        6554443
        5544443
        5444443
        5444433
        4443332
        4333322""", "4444332 2222111", "3333322 2211111"),
    ("""4550554
        5651543
        5544443
        0144410
        5444443
        4541443
        3330333""", "3441443 1220221", "3441443 1220221"),
    ("""4511123
        5123323
        1234445
        1344456
        1344556
        3145553
        2356632""", "2234542 1122321", "2355432 1223211"),
    ("""4550554
        5155515
        5544454
        0544450
        4544454
        4144414
        3440443""", "2423242 1211121", "2423242 1211121"),
)


def _surround(name, v, paint):
    left = {"switch": 6, "press": 6, "varres_bar": 15, "varres_tee": 30}[name]
    right, back, front, floor = range(left + 1, left + 5)
    top, south, east = (s.split() for s in FRAMES[name][v])
    # The button's cross pieces cover the corners too. Sample the very
    # same drawing for both surfaces where they meet.
    span = slice(None) if name == "press" else slice(1, -1)
    paint(left, "up", [row[0] for row in top], STEEL)
    paint(right, "up", [row[-1] for row in top], STEEL)
    paint(back, "up", [top[0][span]], STEEL)
    paint(front, "up", [top[-1][span]], STEEL)
    paint(floor, "up", [row[1:-1] for row in top[1:-1]], CHARCOAL)

    for face, rail, start, end in (("south", front, left, right), ("north", back, right, left)):
        paint(rail, face, [row[span] for row in south], STEEL)
        paint(start, face, [row[0] for row in south], STEEL)
        paint(end, face, [row[-1] for row in south], STEEL)
    for face, rail, start, end in (("east", right, front, back), ("west", left, back, front)):
        paint(rail, face, east, STEEL)
        if name == "press":
            paint(start, face, [row[0] for row in east], STEEL)
            paint(end, face, [row[-1] for row in east], STEEL)

    # Inner walls are one step down in the slot, below the bright rails.
    for rail, face, length in ((left, "east", len(top)), (right, "west", len(top)),
                               (back, "south", len(top[0][span])), (front, "north", len(top[0][span]))):
        paint(rail, face, ["1" * length, "0" * length], STEEL)
    if name == "varres_bar":
        for i in (0, 1):
            paint(i, "quad", [("543", "524", "362", "424")[v]], STEEL)


def draw(name, v, model, paint):
    if name in FRAMES:
        _surround(name, v, paint)
    elif name == "varres_clock":
        top, front, side = DIAL[v]
        paint(15, "up", top.split(), WHITE)
        for face in ("south", "north"):
            paint(15, face, front.split(), WHITE)
        for face in ("west", "east"):
            paint(15, face, side.split(), WHITE)
    else:
        drawings = {"button": BUTTON, "slider": SLIDER, "pointer": POINTER}
        faces = ("up", "south", "east", "north", "west", "down")
        for face, pixels in zip(faces, drawings[name][v]):
            paint(0, face, pixels.split(), RED if name == "pointer" else CHARCOAL)
