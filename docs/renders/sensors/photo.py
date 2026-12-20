"""Photoresistors for the yellow two-snap board. All drawings are one pixel per unit."""

from itertools import groupby

NAMES = (
    "Ceramic disc", "Film chip", "Upright eye", "Recessed cup",
    "Diamond tile", "Metal can", "Axial capsule", "Glass window",
)

# Fired red tracks, tin pads and their cool glints.
RUST = dict(r="9B3926", d="742435", h="C65C31", s="A6A9B7", w="F2F5FD", t="727991")
# Gold over a smoked substrate.
FOIL = dict(a="E88C3F", b="F8B54C", c="FFE3A0", p="FFF3DD", d="BB5B32")
OXIDE = "4F1922 70242A 942E24 B44127 CE5632 E87542 FB9C60"


def _wafer(b, y, thickness, material, art, inks, *, front=False, z=0):
    """Centred scanlines. Trim the physical silhouette to the artwork."""
    rows = art.split()
    start = 0
    for width, band in groupby(rows, key=len):
        pixels = list(band)
        depth = len(pixels)
        if front:
            b.box(0, y + len(rows) - start - depth, z, width, depth, thickness,
                  material, south=(pixels, inks))
        else:
            shade = "544432" if start <= len(rows) // 2 else "443322"
            face = [shade[min(i * 6 // width, 5)] for i in range(width)]
            side = ["".join(str(max(1, int(s) - j)) for s in face) for j in range(thickness)]
            b.box(0, y, z + start + (depth - len(rows)) / 2, width, thickness, depth,
                  material, up=(pixels, inks), south=side)
        start += depth


def _pins(b, span, top):
    for x in (-span, span):
        b.box(x, 4, 0, 3, 1, 3, "steel", up="456 553 332", south="342")
        b.box(x, 5, 0, 1, top - 5, 1, "steel",
              south=["2"] + ["5"] * (top - 7) + ["3"])


def _disc(b):
    _pins(b, 4, 8)
    _wafer(b, 8, 3, "cream", """
           66655
         665555544
        65hhr555544
       665h5r5555544
       5w5h5r5rrr5w4
       5shh5r5r5rds4
       4t555r5r554t3
       44555r5r54443
        4444rdd4433
         444444433
           43333
    """, RUST)


def _chip(b):
    # Wide wraparound terminations, a single thin film between the two.
    for x in (-7, 7):
        b.box(x, 4, 0, 3, 3, 7, "steel",
              up="556 566 456 345 234 345 233", south="454 343 122")
    b.box(0, 4, 0, 11, 1, 7, "white", south="44443333332")
    b.box(0, 5, 0, 11, 2, 7, "black", south="44333322222 22222111111",
          up=("""
                55444333332
                4ccc3bbb332
                4c3c3b2b222
                cc3b2b2aaaa
                322b2a22222
                322baa22222
                22222211111
          """, FOIL))


def _upright(b):
    _pins(b, 2, 8)
    # The grey backing extends one step past the front-facing ceramic.
    _wafer(b, 8, 2, "iron", """
           55555
         555544444
        55444443333
       5544443333332
       5444433333322
       5444333333222
       4443333332222
       4433333322222
       4333333222221
        33333222211
         333222211
           22211
    """, {}, front=True, z=-0.5)
    _wafer(b, 9, 2, "cream", """
          66655
        655555544
       65hhh5rrr54
       55h5h5r5r54
       55h5r5r5r54
       55h5r5r5r54
       45r5r5r5d54
       44r5rrr5d44
        4w44444t4
          44333
    """, RUST, front=True, z=1.5)


def _cup(b):
    # Broad octagonal skirt with a bright inner lip and an open well.
    b.box(0, 4, 0, 11, 2, 7, "black", south="44433333322 22221111111")
    _wafer(b, 6, 2, "blue", """
           666655555
          66555555554
         6655555555544
        655555555555444
        655555555555444
        555555555555444
        555555555554444
        555555555544444
        555555555444443
        555555554444433
        555555544444333
        555555444443333
         5444444443333
          44444443333
           444443333
    """, {})
    for sign in (-1, 1):
        b.box(0, 8, sign * 6, 9, 3, 3, "blue",
              up="665555544 555544443 555444433", south="544444333 443333222 333222222")
        b.box(sign * 6, 8, 0, 3, 3, 9, "blue",
              up="665 655 554 554 544 444 444 443 433")
        b.box(0, 8, sign * 4, 7, 2, 1, "gold", up="6655443")
        b.box(sign * 4, 8, 0, 1, 2, 7, "gold", up="6 5 5 4 4 3 3")
        for end in (-1, 1):
            b.box(5 * sign, 8, 5 * end, 1, 3, 1, "blue")
            b.box(4 * sign, 8, 4 * end, 1, 2, 1, "gold")
    b.box(0, 8, 0, 7, 1, 7, "cream", up=("""
        5555544
        5hrr554
        5h5r554
        wh5r5rs
        455r5d4
        444rdd4
        4444433
    """, RUST))


def _diamond(b):
    b.box(0, 4, 0, 9, 2, 5, "iron", south="455443332 233222211")
    _wafer(b, 6, 2, "black", """
               6
              655
             65554
            6555544
           655554443
          65555444433
         6555544443333
        555554444333332
         5444444333322
          44444333322
           443333322
            3333222
             33222
              222
               2
    """, {})
    _wafer(b, 8, 1, "cream", """
              6
             665
            66555
           65hhh54
          655h5r554
         6555h5r5544
        5wshhh5r5rsw3
         555555r5d44
          54444rdd3
           4444443
            44333
             333
              3
    """, RUST)


def _can(b):
    _pins(b, 2, 10)
    _wafer(b, 10, 1, "gold", """
           66655
         665555544
        65555554444
        55555544443
        55555444433
        55554444333
        55544444333
         444444333
           44333
    """, {})
    b.box(0, 11, 0, 9, 5, 5, "iron")
    for sign in (-1, 1):
        b.box(0, 11, 3 * sign, 7, 5, 1, "iron",
              south="5665443 4564322 3454322 3454322 2343211")
        b.box(0, 11, 4 * sign, 5, 5, 1, "iron",
              south="56543 45322 35322 34222 23211")
    _wafer(b, 16, 1, OXIDE, """
          65554
         6wwww54
        65w55w544
        5ww44w4ww
        54444w4s3
        44444sss3
        443333332
         3333322
          33222
    """, RUST)


def _capsule(b):
    for sign in (-1, 1):
        b.box(sign * 8, 4, 0, 3, 2, 3, "steel", up="566 455 334", south="453 232")
        b.box(sign * 7, 6, 0, 1, 2, 3, "steel", south="5 3")
        b.box(sign * 6, 5, 0, 1, 4, 5, "white", up="6 5 5 4 4")
    b.box(0, 5, 0, 11, 4, 7, OXIDE, south="""
        55444444333
        44443333332
        33333222222
        22222111111
    """, up=("""
        66555544443
        5ccccccbb43
        5c544444b43
        cc4bbbbba43
        444b44444aa
        444aaaaaaa3
        43333333332
    """, FOIL))


def _window(b):
    b.box(0, 4, 0, 13, 2, 9, "iron", south="4555444433332 2333332222211")
    b.box(0, 6, 0, 11, 2, 11, "black", up=("""
        44333332221
        35544433221
        35pcc332221
        34c3c333221
        34c3b2bba21
        ppc3b2a2aaa
        2333b2a2221
        2222b2a2221
        2222aaa2221
        22222222211
        21111111111
    """, FOIL))
    b.box(0, 8, 0, 11, 2, 11, "glass", up="""
        55544444433
        46664433332
        46443333332
        46333333332
        44333333332
        33333333332
        33333333332
        33333333342
        33333333442
        33333334432
        32222222222
    """)
    for s in (-1, 1):
        b.box(s * 6, 6, 0, 1, 5, 11, "white", up="6 6 6 5 5 5 5 4 4 4 3")
        b.box(0, 6, s * 6, 11, 5, 1, "white", up="66655554444", south="""
            55554444443
            44444444333
            44444443333
            43333333322
            33333222222
        """)
        for t in (-1, 1):
            b.box(6 * s, 6, 6 * t, 1, 4, 1, "iron")
            b.box(6 * s, 10, 6 * t, 1, 1, 1, "steel", up="5")


def draw(b, v):
    (_disc, _chip, _upright, _cup, _diamond, _can, _capsule, _window)[v](b)
