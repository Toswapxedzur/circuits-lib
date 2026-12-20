"""Black capacitor sleeves and red speaker grilles, four finishes.

A soft moulded corners, B crimped can / concentric driver, C swept highlights,
D fluted sleeve / inset basket. Each capacitor drawing fits its own size.
"""

# Top, front, return. The two narrowest cans need quite different shorthand.
CAN = (
    (
        ("4554433 5665433 5544333 5433333 4333332 3333322 3332222",
         "4554432 4533332 4433332 4333322 4333322 3333322 3333221 2222211 1111110",
         "3333221 3322221 3222221 3222221 3222211 2222211 2222111 2111110 1111000"),
        ("45543 56433 54333 43332 33222",
         "45532 44332 43322 33321 22221 11110",
         "33321 32221 32221 22211 21111 11100"),
        ("554 543 332", "543 432 321 211", "332 321 211 110"),
    ),
    (
        ("3455543 4222224 4244424 4245424 4244424 4222224 3455543",
         "5665443 2222111 3443321 3443321 3443321 3443221 2332221 1111000 3443221",
         "4444332 2111110 3322211 3322211 3322211 3322211 2222111 1100000 3332211"),
        ("45554 42224 42424 42224 45554",
         "56543 22111 34421 33421 11000 34321",
         "44433 21110 33211 32211 11000 33221"),
        ("454 424 454", "654 211 342 121", "443 110 322 110"),
    ),
    (
        ("3334455 3344554 3445543 4455433 4554333 5543332 4433322",
         "2332211 3332212 3322123 3221234 2212345 2123455 1234553 2345532 2343321",
         "2222111 2221111 2211112 2111123 1111234 1112344 1123442 1234421 1232210"),
        ("33445 34454 44543 45433 54332",
         "33211 32112 21124 11245 12453 24321",
         "22211 22111 11113 11134 11342 13211"),
        ("345 454 543", "321 214 143 321", "221 113 132 211"),
    ),
    (
        ("3444443 4333334 4322234 4311134 4355534 4333334 3444443",
         "4455443 3333322 2424241 2524241 2524241 2424231 2323231 2222211 1111110",
         "3333322 2222221 2323231 2423231 2423231 2323231 2222221 2111110 1111000"),
        ("34443 43334 41114 45554 34443",
         "44543 24241 25241 24241 23231 11110",
         "33332 23231 24231 23231 22221 11100"),
        ("444 212 353", "444 252 242 121", "333 232 232 111"),
    ),
)
BLACK = "10111B 191B26 232531 30323F 414557 555C70 757F96"
STEEL = "364256 4E5F75 71869F 9EAFC6 CCDFF1"
LEADS = (("21", "231", "2331"), ("31", "312", "3112"),
         ("13", "132", "1431"), ("20", "120", "1220"))


def capacitor(name, v, paint):
    if name.startswith("capacitor_"):
        size = ("big", "medium", "small").index(name[10:])
        for index in (3, 4):
            for face in ("east", "west"):
                paint(index, face, list(LEADS[v][size]), STEEL)
        return

    size = int(name[-1])
    top, front, side = CAN[v][size]
    paint(0, "up", top.split(), BLACK)
    paint(0, "down", ("1111111 1222221 1222221 1122211 1222221 1222221 1111111",
                      "11111 12221 11211 12221 11111", "111 121 111")[size].split(), BLACK)
    for face in ("south", "north"):
        paint(0, face, front.split(), BLACK)
    for face in ("east", "west"):
        paint(0, face, side.split(), BLACK)


# Entire grille drawings. Cropping to the individual strips at the end keeps
# the folds continuous across all 150 pieces per cover, even at the notches.
RED = "941124 B51320 C51A1D D8201D E72D25 F13F30 FF6044"
MOULDED = """
      566665555544443
      655554444444333
      554444444443333
      544444443333332
      544444333333332
      544433333333332
566665544333333333333554443
655544443333333333333333332
554444433333333333333333332
544444333333333333333333332
544433333333333333333333322
443333333333333333333333322
443333333333333333333333322
433333333333333333333333222
433333333333333333333333222
433333333333333333333332222
433333333333333333333222221
433333333333333333332222221
333333333333333333322222211
333333333333333333222221111
222222333333333332222111110
      433333333222221
      433333332222211
      333333322222211
      333332222221111
      322222221111110
      211111111110000
"""

# Radial shading on the perforated plastic around the driver. Left half
# including the centre column, from the top to the equator.
CONE = """
      33344444
      34455555
      45554444
      55443333
      54332222
      43222111
33445432211333
34554322133444
34543221344555
45543213445544
45432213454433
45432134554333
45432134543344
45432134543344
"""

SWEPT = """
      444444444433333
      444444443333333
      444444333333333
      444433333333333
      443333333333334
      333333333333344
444443333333333333344555544
444433333333333334455555443
443333333333333344555544333
433333333333334455554433333
333333333333344555443333333
333333333334455544333333333
333333333445555443333333322
333333334455544333333332222
333333445555433333333222222
333344555543333333332222222
333445554433333333222222222
344555443333333332222222222
445554433333333222222222222
455443333333322222222222222
544333333333222222222222221
      333322222222221
      332222222222211
      222222222222111
      222222222211111
      222222222111111
      222222211111111
"""

BASKET = """
      56655444
      54333333
      43111111
      43122222
      43123333
      43123333
56555543123333
54333332123333
43111111123333
43222222233333
43333333333333
43333333333333
43333333333333
43333333333333
"""

# Rim unwrapped along the length of each panel. Hands of the notches
# share the near and far ends of the long panel.
RIMS = (
    """
    444444444444333
    444444444433333
    444444433333333
    444433333333333
    443333333333333
    433333333333334
    544433333333344
    555544444444444
    566655555544443
    """,
    """
    555544444444444
    333333333333333
    443333333333332
    544444444444433
    554444444444443
    544444444444433
    443333333333332
    222222222222222
    555544444444444
    """,
    """
    443333333334455
    444333333344555
    444333333344555
    444433333334455
    444433333333455
    444433333333445
    444443333333344
    444443333333334
    444444333333334
    """,
    """
    544444444444443
    433333333333332
    432222222222232
    431414141414132
    431515151515132
    431414141414132
    434444444444432
    433333333333332
    555444444444443
    """,
)

SHADE = str.maketrans("0123456", "0012345")


def grille(v):
    rows = (MOULDED, CONE, SWEPT, BASKET)[v].split()
    if v in (1, 3):
        # Fold out the quarter-drawing. Drop the light on the far lip,
        # keeping a continuous field across both centre lines.
        rows = [line + line[-2::-1] for line in rows]
        rows += rows[-2::-1]
        edge = 3 if v == 1 else 2
        for y, line in enumerate(rows):
            if y >= 27 - edge:
                rows[y] = line.translate(SHADE)
            elif 21 - edge <= y < 21:
                rows[y] = line[:6].translate(SHADE) + line[6:-6] + line[-6:].translate(SHADE)
            else:
                rows[y] = line[:-edge] + line[-edge:].translate(SHADE)
    return [line.center(27, ".") for line in rows]


def speaker(v, model, paint):
    mesh = grille(v)
    rim = RIMS[v].split()
    for i, element in enumerate(model["elements"]):
        if i < 15:
            continue  # Standard board, terminals and sockets
        x, y, z = element["from"]
        X, Y, Z = element["to"]
        w, h, d = int(X - x), int(Y - y), int(Z - z)
        for face in element["faces"]:
            if not d:
                u = int(13.5 + (x if face == "south" else -X))
                t = int(31 - Y)
                rows = [line[u:u + w] for line in mesh[t:t + h]]
            elif not w or not h:
                offset = 9 if (w == 6 and x > 0) or (h == 6 and y < 10) else 0
                rows = [line[offset:offset + (w or h)] for line in rim]
                if not w:
                    rows = ["".join(strip) for strip in zip(*rows[::-1])]
                if face in ("east", "west", "down"):
                    rows = [line.translate(SHADE) for line in rows]
            else:
                # The inset, solid black diaphragm. A continuous dark field
                # behind all openings avoids adding texture to the holes.
                paint(i, face, ["1" * (d if face in ("east", "west") else w)]
                      * (d if face in ("up", "down") else h), BLACK)
                continue
            paint(i, face, rows, RED)


def draw(name, v, model, paint):
    if name == "speaker":
        speaker(v, model, paint)
    else:
        capacitor(name, v, paint)
