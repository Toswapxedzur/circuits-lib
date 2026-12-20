"""Lamp: porcelain, fluted, inset, satin. LED: clear, prismatic, pearl, streaked.
Solar: sweeping reflections, twin contacts, bevels, horizontal collector lines.
"""

# Indices run from the foot shadow to the brightest lip. Only the inner
# faces have a warm bounce from the thin film, two pixels below the lip.
WHITE = "9298aa a8adbc bbbfce caced9 dadde5 ecedf3 fcfbfa"
INSIDE = "918d92 a9a5a7 bfbab8 d0cdc8 e2dfd9 efede9 faf9f8"
FILM = "a3968872 c5b39a72 dcc8a672 eed9b372 f9eac872 fff4da72 fffef472"

# Each wall drawing reads top down. The first panel faces the observer,
# the second turns the corner. The last two drawings are the lining and film.
LAMP = [
    (
        "5666554 5554443 5544333 5544333 5444332 4433322 2222111",
        "5544443 4333332 4333322 4333222 3333221 3222221 2111111",
        "4555554 2333322 1222221 1111111 1100011 1000001 0000000",
        "2333211 3665321 3654332 3544432 2344432 1233321 1122211",
    ),
    (
        "5556554 5353533 5353532 5353532 5353532 4242421 3222221",
        "4545543 4242432 4242432 4242432 3232321 3232321 2111111",
        "5454544 3232322 1212121 1212121 1212121 0101010 0101010",
        "1223221 2454532 2555543 3454543 2454532 2333321 1122211",
    ),
    (
        "5566654 5222223 5244433 5244333 5233333 5455553 3222221",
        "4555543 4111112 4133322 4133222 4122222 4344442 2111110",
        "4455544 1223221 1122211 0111110 0111110 0111110 0000000",
        "0111110 1234321 1355531 1456541 1355531 1234321 0111110",
    ),
    (
        "4456665 3445553 3455433 4554333 5543332 4333222 2221111",
        "5554443 4333332 4333322 3333243 3322443 2224432 1122211",
        "4555444 3333221 2222111 2211110 2111100 1111000 1110000",
        "2334553 2346632 3456432 4564322 5643223 4432233 2322331",
    ),
]


def _lamp(v, paint):
    front, end, lining, film = LAMP[v]
    for i, outer, inner, wall in (
        (15, "west", "east", end), (16, "east", "west", end),
        (17, "north", "south", front), (18, "south", "north", front),
    ):
        paint(i, outer, wall.split(), WHITE)
        paint(i, inner, lining.split(), INSIDE)
    paint(19, "up", film.split(), FILM)
    paint(19, "down", film.split()[::-1], FILM)


# The core and glass are neutral so the same bulb accepts any in-game tint.
STEEL = "4c596e 606e87 798aa4 96a8c3 b3c8e0 d8e5f4"
CORE = "737379 909096 a9a9af c1c1c8 d9d9df eaeaf0 fdfdfd"
GLASS = "87879172 9e9eaa72 b4b4c072 c9c9d472 e1e1eb72 f0f0f872 ffffff72"

# Front, end, crown. The darker bands at the bottom read through the
# translucent shell and separate the bulb from its untinted steel socket.
LED = [
    (
        "35432 13221",
        "45543 56443 55432 44332 33321 22211",
        "43332 43322 43222 33221 32211 22111",
        "45543 56654 55544 45443 34332",
        "4566653 5654432 5643332 5433322 4433221 3322211 2221111",
        "4544443 4333332 4333332 4333322 4333221 3222221 2111111",
        "4566653 5665443 5654443 5544432 4444332 4333322 3332221",
    ),
    (
        "42423 31312",
        "54543 53532 53532 53532 42421 31311",
        "43432 42421 42421 42421 31311 21210",
        "34443 54543 54543 54543 33332",
        "4555554 3535352 3636362 3636362 3535352 2424241 1313131",
        "4444443 2424241 2525251 2525251 2424241 1313131 1212121",
        "3454543 4565654 3454543 3454543 3454543 3454543 2343432",
    ),
    (
        "13431 01210",
        "12321 24642 36663 25652 13431 01110",
        "12321 23532 25552 24542 12321 01110",
        "12321 25652 36663 25652 12321",
        "1234321 2355432 3555443 4544444 3444443 2344432 1233321",
        "1223221 2233322 2333332 3333333 2333332 2233322 1122211",
        "1234321 2355432 3555443 4544444 3444443 2344432 1234321",
    ),
    (
        "33452 12321",
        "33455 34553 45532 55322 43223 21232",
        "43332 33222 32223 22234 22343 12321",
        "33455 34553 45532 55323 43233",
        "3444565 3335663 3356632 3566322 5663224 5532244 3222432",
        "5433332 4333322 3333223 3322234 3222345 2223453 1123321",
        "3344565 3335663 3356632 3566322 5663224 5532244 3322432",
    ),
]


def _led(v, paint):
    metal, core, core_end, core_top, glass, glass_end, glass_top = LED[v]
    for face in ("south", "north", "east", "west"):
        end = face in ("east", "west")
        paint(15, face, metal.split(), STEEL)
        paint(16, face, (core_end if end else core).split(), CORE)
        paint(17, face, (glass_end if end else glass).split(), GLASS)
    paint(15, "up", ["23332", "32223", "32223", "32223", "23332"], STEEL)
    paint(15, "down", ["11111"] * 5, STEEL)
    paint(16, "up", core_top.split(), CORE)
    paint(16, "down", ["11111"] * 5, CORE)
    paint(17, "up", glass_top.split(), GLASS)
    paint(17, "down", ["1222221"] + ["2333332"] * 5 + ["1222221"], GLASS)


# Two darker blues for the separating strips. The same gold ramp is used
# on all four rails so a highlight can catch a corner and continue down it.
NAVY = "081536 11234a 192f59 213969 2c487b 39578d 4d70a6 7199c8"
GOLD = "8f784f b09967 cbb580 e2ce94 f0e1ad fff2c5 fffae4"

# Top, bottom, left and right rails, then the vertical face of the near rail.
RIM = [
    ("344443333444555666654443333", "233444445555443332223334455",
     "3344445555544444333344455566554", "3433322223344444555544443322234",
     "112233344443332221112222334"),
    ("354333454433354443334544335", "243333454333344443334543334",
     "4555554443333344444455555544443", "3333344444444333333322223333444",
     "132222343222233332223432223"),
    ("654444433334444555444433456", "544333322223333444333322345",
     "5544444333444444333333444455554", "4433333222333333222222333344443",
     "432222211112222333222211234"),
    ("345555666555444333322233344", "234444555444333222211122233",
     "4554443444344434443455545554554", "3443332333233323332344434443443",
     "123333444333222111100011122"),
]

# A. One window reflected over all nine cells. Each entry gives the
# left edge of its stepped reflection on a full-width scanline.
SWEEP = [
    11, 10, 10, 9, 8, 8, 7, 6, 5, 5, 4,
    3, 3, 2, 1, 1, 0, -1, -2, -2, -3,
    -4, -4, -5, -6, -7, -7, -8, -9, -10, -10,
]
WINDOW = "3" * 13 + "444556665544433333444" + "3" * 15

# B–D. Shorter middle cells omit the last repeated row or column.
# B has two contacts per wafer. C picks out the cut edges. D carries
# fine collector lines through the softer vertical reflection.
WAFERS = (
    None,
    (
        "33433433 44544543 44644643 44644643 44544543 "
        "34544543 33533533 33533533 33533533 33433433",
        "3343433 4454543 4464643 4464643 4454543 "
        "3454543 3353533 3353533 3353533 3343433",
    ),
    (
        "24555542 45644443 56444433 54444333 54443333 "
        "54433333 54333332 43333332 33333322 23222222",
        "2455542 4564443 5644433 5444333 5443333 "
        "5433333 5333332 4333332 3333322 2322222",
    ),
    (
        "34444333 34444333 56665544 34443333 34443333 "
        "45555444 33444333 33444333 45555444 33344333",
        "3444333 3444333 5665544 3444333 3444333 "
        "4555444 3344333 3344333 4555444 3334333",
    ),
)


def _cell(v, x, y, w, h):
    if v == 0:
        rows = []
        for line in SWEEP[y:y+h]:
            start = x + 13 - line
            rows.append(WINDOW[start:start+w])
        return rows
    rows = WAFERS[v][8-w].split()
    if h == 9:
        del rows[4]
    # Continue the highlight to the right across the panel. The contact
    # locations stay fixed while the level of reflected light varies.
    if v == 1 and x == 17:
        rows = [r[::-1] for r in rows]
    if v == 3 and x == 17:
        rows = [r.translate(str.maketrans("3456", "2345")) for r in rows]
    return rows


def _solar(v, model, paint):
    back, front, left, right, lip = RIM[v]
    edges = {50: [front], 51: [back], 52: list(right), 53: list(left)}
    for i in range(25, 54):
        piece = model["elements"][i]
        x, _, y = piece["from"]
        w = int(piece["to"][0] - x)
        h = int(piece["to"][2] - y)
        if i in edges:
            top = edges[i]
            palette = GOLD
            side = "2"
        else:
            palette = NAVY
            if w == 1 or h == 1:
                top = ["0" if w == h else "1" * w] * h
                side = "0"
            else:
                top = _cell(v, int(x + 12.5), int(y + 18.5), w, h)
                side = "2"
        paint(i, "up", top, palette)
        paint(i, "down", [side * w] * h, palette)
        for face in ("south", "north", "east", "west"):
            line = side * (w if face in ("south", "north") else h)
            if i == 50 and face == "south":
                line = lip
            elif i == 51 and face == "north":
                line = lip[::-1]
            elif (i, face) in ((52, "east"), (53, "west")):
                line = (right[::-1] if i == 52 else left).translate(
                    str.maketrans("23456", "12345"))
            paint(i, face, [line], palette)


def draw(name, v, model, paint):
    if name == "lamp":
        _lamp(v, paint)
    elif name == "led":
        _led(v, paint)
    elif name == "solar_panel":
        _solar(v, model, paint)
