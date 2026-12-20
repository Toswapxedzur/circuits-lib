"""Drawings for the two axial parts, the transistor pair and the red IC.

A uses broad matte facets, B models a raised rim, C follows a diagonal pool
of light and D picks out mould seams. Each pair shares a set of steel leads.
"""

CHARCOAL = "1D1D27 24242F 2B2A36 303038 3B3D49 4D5160 686F80"
WHITE = "A4A6BB B8BACC CACCDD DADCE8 E7E9F2 F4F5FC FFFFFF"
STEEL = "48536D 62728E 8396AF A0B3CE C5D6E6 E0F3FF"
TAN = "805337 9E6C43 B98B59 D1AD73 E4C48A F5DBA0 FFEBC0"
BROWN = "331C18 412018 512916 59331A 784526 986235 B58048"
VERMILION = "77122A 8E1122 A4131E B81919 D72B1C EE4927 FF7544"
GOLD = "97511C AE671C C5801A D19E2E EEB735 FAD659 FFF399"
RED = "941124 B51320 C51A1D D8201D E72D25 F13F30 FF6044"


def _flip(rows):
    return [row[::-1] for row in rows]


# Each 11-wide drawing is a continuous wrap. Break it into the original
# individually coloured pieces only at export, so light crosses the bands.
# The two halves of each drawing are the top and the side.
_RESISTOR = (
    # A narrow broken crest over a softly rounded barrel.
    ("33444444333", "45666655543", "34444433333",
     "33344433332", "22233322222", "11122222111"),
    # High shoulders around a darker waist.
    ("45233333254", "56344444365", "45233333254",
     "45233333254", "34122222143", "22011111022"),
    # Two broad swathes of light running across the colour code.
    ("33345654455", "34566543454", "45654334543",
     "55433345433", "43322343222", "22211221111"),
    # Shadow on one side of each raised stripe, amber lip at the foot.
    ("33513513513", "44624624624", "33513513513",
     "33513513513", "22402402402", "33312312313"),
)

_DIODE = (
    # Soft matte cap with a brighter patch just above the anode.
    ("34444433444", "45554443565", "44433333455",
     "33333333444", "32222222333", "21111111222"),
    # Recessed central field. The cathode has its own clean lip.
    ("45555554454", "53111135435", "45444454454",
     "34333343343", "42000024323", "23222232232"),
    # A stepped reflection that continues on the white enamel.
    ("22345644456", "23456433465", "34564334554",
     "45643345443", "34322234332", "22111122221"),
    # End collars and a narrow horizontal mould seam.
    ("35333353454", "46555564565", "45333353454",
     "34333343343", "12111121232", "23222232343"),
)

# End grain around the lead. The lead meets the upper edge of the centre pixel.
_ENDS = (
    ("444", "323", "212"),
    ("454", "414", "232"),
    ("554", "423", "322"),
    ("343", "222", "232"),
)


def _axial(name, v, paint):
    if name == "resistor":
        wrap = _RESISTOR[v]
        rings = [(2, TAN), (1, BROWN), (2, TAN), (1, VERMILION),
                 (2, TAN), (1, GOLD), (2, TAN)]
    else:
        wrap = _DIODE[v]
        rings = [(8, CHARCOAL), (3, WHITE)]
    x = 0
    for index, (width, palette) in enumerate(rings, 15):
        section = [row[x:x + width] for row in wrap]
        paint(index, "up", section[:3], palette)
        paint(index, "south", section[3:], palette)
        paint(index, "north", _flip(section[3:]), palette)
        paint(index, "down", [section[5], "1" * width, section[5]], palette)
        paint(index, "east", list(_ENDS[v]), palette)
        paint(index, "west", _flip(_ENDS[v]), palette)
        x += width
    for lead in (0, 1):
        paint(lead, "quad", [("241", "430", "153", "342")[v]], STEEL)


# 5 × 5. Face drawings span the upper two and lower three pixels.
# NPN and PNP exchange materials, with the same shading across the join.
_TRANSISTOR = (
    # A soft chamfer concentrated at the upper left.
    (("45544", "56544", "55433", "44333", "43332"),
     ("54443", "43332", "44443", "43332", "32221"),
     ("44433", "33322", "34443", "33332", "22211")),
    # A sunken top with a lighter lower lip, raised edging at the corners.
    (("55554", "51124", "52334", "53344", "44444"),
     ("54445", "42224", "54445", "43334", "32223"),
     ("44444", "32223", "43334", "32223", "21112")),
    # Offset planes, the same slant continuing below the split.
    (("33456", "34565", "45654", "56543", "65433"),
     ("54334", "43344", "33455", "34443", "33321"),
     ("45433", "54333", "43334", "33344", "22333")),
    # Raised front and back edges and a thin shadow beneath the cap.
    (("45554", "32333", "34443", "33333", "56555"),
     ("45554", "22222", "54444", "44333", "22222"),
     ("43334", "21212", "44443", "33332", "22111")),
)


def _transistor(name, v, paint):
    lid, front, side = _TRANSISTOR[v]
    top, bottom = (CHARCOAL, WHITE) if name == "transistor_npn" else (WHITE, CHARCOAL)
    paint(31, "up", list(lid), top)
    paint(30, "down", ["22222", "12121", "22222", "22122", "22222"], bottom)
    for face, grid in (("south", front), ("east", side),
                       ("north", _flip(front)), ("west", _flip(side))):
        paint(31, face, list(grid[:2]), top)
        paint(30, face, list(grid[2:]), bottom)
    # Two internal mating surfaces.
    for index, face, material in ((31, "down", top), (30, "up", bottom)):
        paint(index, face, ["2" * 5] * 5, material)
    for index in (32, 33, 34):
        for face in ("south", "north"):
            paint(index, face, list(("142", "031", "253", "134")[v]), STEEL)


# Red plastic throughout. Each study gives the top, long wall and end wall.
_IC = (
    # A. Light pools against the upper left corner and falls off in broad steps.
    ((
        "455555444444455544443",
        "556655554444444444443",
        "555554444444444433333",
        "554444444443333333333",
        "444444443333333334443",
        "444333333333344444443",
        "444433333333334443333",
        "455544444333333333332",
        "344444333333333322222",
    ), (
        "455554444433334444433",
        "444444433333333344333",
        "444433333333333333332",
        "443333333334443333322",
        "333333333344433332222",
        "333334433333333322222",
        "233333333333222222332",
        "222233322222222233322",
        "111222222211111222211",
    ), (
        "444444333",
        "444333333",
        "333333332",
        "333334432",
        "333344332",
        "332333322",
        "322222222",
        "222222332",
        "122221221",
    )),
    # B. A lip wraps around a shallow panel. The lower edge catches the light.
    ((
        "455555544444444455554",
        "521111111111111111124",
        "412222222222222223334",
        "412333333333333333334",
        "512333444433333333334",
        "512334444333333344434",
        "423333333333334444434",
        "434455554444444455544",
        "344444444333333344443",
    ), (
        "444455544444444555544",
        "322222222222222222223",
        "421111111111111111124",
        "412222222222222222334",
        "412333333344433333334",
        "312333334443333333333",
        "322333333333333333333",
        "333444443333334444433",
        "222222222222222222222",
    ), (
        "444444444",
        "332222223",
        "321111123",
        "312222233",
        "312333333",
        "312333333",
        "322333333",
        "333444433",
        "222222222",
    )),
    # C. Wide diagonal facets, with a smaller return of light at the far end.
    ((
        "334444555555444333334",
        "334445555554443333344",
        "344455555444433334444",
        "444555544443333344455",
        "445555444333334444554",
        "455554443333344455544",
        "555444433334444555443",
        "554444333344455544433",
        "444433333344554443333",
    ), (
        "444333333444554433333",
        "443333334444444333332",
        "433333444444433333222",
        "333334444433333332222",
        "333344444333333222233",
        "334444333333322223333",
        "344443333322222333332",
        "333333332222223333222",
        "222222222111222222211",
    ), (
        "333444443",
        "334444433",
        "344443333",
        "444333332",
        "443333322",
        "333332222",
        "333222223",
        "322222332",
        "222112222",
    )),
    # D. Shoulder ribs at both ends and a horizontal parting line.
    ((
        "454355554444444553454",
        "564255544444444442564",
        "454244444443334442454",
        "454244443333333342454",
        "444233333333333332444",
        "444233333333334432444",
        "454233344443344432454",
        "454244444433333332454",
        "343233333333333332343",
    ), (
        "454244444444444442454",
        "444233334443333332444",
        "343233333333333332343",
        "232122222222222221232",
        "121011111111111110121",
        "454355555444444553454",
        "343233334444333332343",
        "333222333333332222333",
        "222111112222211111222",
    ), (
        "444444444",
        "433333334",
        "333333333",
        "222222222",
        "111111111",
        "445554444",
        "333333333",
        "322222223",
        "222111222",
    )),
)


def draw(name, v, model, paint):
    if name in ("diode", "resistor"):
        _axial(name, v, paint)
    elif name in ("transistor_npn", "transistor_pnp"):
        _transistor(name, v, paint)
    elif name == "ic":
        lid, wall, end = _IC[v]
        paint(39, "up", list(lid), RED)
        paint(39, "south", list(wall), RED)
        paint(39, "east", list(end), RED)
        paint(39, "north", _flip(wall), RED)
        paint(39, "west", _flip(end), RED)
        # Underside rests flush on the board.
        paint(39, "down", ["2" * 21] + ["2" + "1" * 19 + "2"] * 7 + ["2" * 21], RED)
    else:
        raise ValueError(name)
