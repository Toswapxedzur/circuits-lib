"""Reed switch studies on the common lime base. Front is +Z."""

NAMES = ("Glass capsule", "High bridge", "Upright", "Crossbar",
         "Inset window", "Hairpin", "Porthole", "Twin tubes")

# Deliberately quiet windows. Keep all the white at the rolled edges of the glass.
HONEY = "72341088 9C521561 D37C253F FFAC3A30 FFD05C49 FFE39377 FFF3C4BD"
ICE = "0F477986 15678E64 3198BA41 7BCDE528 A0E8F343 C4F8FF77 ECFFFFBC"


def _axial(b):
    # Stepped glass seals. The two flags overlap by three pixels in X.
    for sign, y in ((-1, 10), (1, 7)):
        b.box(8 * sign, 4, 0, 3, 1, 3, "steel", up="465 554 332")
        b.box(9 * sign, 5, 0, 1, y - 5, 1, "steel")
        b.box(7.5 * sign, y, 0, 4, 1, 1, "steel", up="6554", south="4332")
        b.box(6 * sign, y - 1, 0, 1, 3, 3, ICE,
              up="5 6 4", south="5 3 1")
    b.box(-2, 10, 0, 7, 1, 1, "iron", up="3455564", south="1223331")
    b.box(2, 7, 0, 7, 1, 1, "iron", up="4655433", south="3443221")
    b.box(0, 6, 0, 11, 6, 5, ICE,
          up="45555544443 56664444553 54333333332 43333333332 55544445542",
          south="56554444332 43333333331 33333333331 33333333331 23333333321 12222222110")


def _bridge(b):
    # Two high ceramic saddles carry a thin amber tube above an open span.
    for s in (-1, 1):
        b.box(7*s, 4, 0, 5, 1, 7, "black", up="55544 43332 43332 43332 43332 33332 22221")
        b.box(7*s, 5, 0, 3, 7, 5, "cream",
              south="443 554 443 332 443 332 221", up="665 554 554 443 432")
        b.box(7*s, 12, 0, 5, 1, 5, "copper",
              up="55554 65443 64443 54432 44322", south="45332")
        b.box(7*s, 13, 0, 3, 1, 3, "steel", up="565 111 443", south="432")
        b.box(7*s, 6, 3, 1, 5, 1, "copper", south="5 4 3 3 2")
    b.box(-2, 10, 0, 7, 1, 1, "steel", up="4566655", south="2333322")
    b.box(2, 7, 0, 7, 1, 1, "steel", up="5655443", south="4333222")
    b.box(0, 6, 0, 11, 6, 3, HONEY,
          up="56555444443 43333333332 65544445543",
          south="55444444332 43333333332 43333333332 33333333332 23333333332 12222222110")


def _upright(b):
    # Fold the far lead back down along the outside of the ampoule.
    b.box(0, 4, 0, 13, 1, 5, "black", up="5665544444554 5544333333443 4443333333443 4333333333332 3332222222332")
    b.box(-1, 5, 0, 9, 2, 7, "blue", south="544444333 332222211")
    b.box(-1, 7, 0, 7, 1, 5, "black", up="5444443 4333332 4333332 4333332 3222221")
    b.box(-3, 8, 0, 1, 6, 1, "gold", south="6 5 4 4 3 2")
    b.box(0, 12, 0, 1, 6, 1, "iron", south="2 3 3 4 4 5")
    b.box(-1, 8, 0, 7, 10, 5, ICE,
          up="4555543 5664443 4433332 4333332 5544443",
          south="5555442 4333332 5333332 5333332 4333332 4333332 4333332 4333332 5333332 3222221")
    b.box(-1, 18, 0, 7, 1, 5, "blue",
          up="5655544 5544433 5433333 4433332 4433322", south="4333322")
    b.box(2.5, 19, 0, 6, 1, 1, "steel", up="665544", south="443332")
    b.box(5, 5, 0, 1, 14, 1, "steel", south="4 4 3 3 3 3 4 4 4 3 3 3 2 2")


def _crossbar(b):
    # Rotated across the strip, with a pair of cranked tracks underneath.
    for s in (-1, 1):
        b.box(4*s, 4, 0, 5, 1, 1, "steel", up="65443")
        b.box(2*s, 4, 3*s, 1, 1, 5, "steel", up="5 5 4 4 3")
        b.box(0, 4, 6.5*s, 7, 2, 2, "black", up="5444443 4333332")
        b.box(0, 6, 6.5*s, 7, 4, 2, "copper",
              up="5665543 5444332", south="5544433 4333332 3333222 2222111")
        b.box(0, 10, 6.5*s, 3, 1, 2, "gold", up="565 443")
    b.box(-1.5, 7, -2, 2, 1, 7, "iron", up="53 54 54 43 43 54 65")
    b.box(1.5, 7, 2, 2, 1, 7, "iron", up="65 54 54 43 43 43 32")
    b.box(0, 5, 0, 7, 5, 11, ICE,
          up="5554443 6333332 6333332 5333332 4333332 4333332 4333332 5333332 5333332 4333332 3222221",
          east="44445555554 33333333332 33333333332 23333333332 12222222221")


def _window(b):
    b.box(0, 4, 0, 17, 1, 9, "iron", south="43333333222222221")
    b.box(0, 5, 0, 13, 1, 7, "black", up="1111111111111 1222222222221 1233333333332 1233333333332 1233333333332 1233333333332 1233222222221")
    for s in (-1, 1):
        b.box(7.5*s, 5, 0, 2, 3, 9, "white",
              up="65 65 55 44 44 55 54 54 43", south="54 43 32")
        b.box(0, 5, 4*s, 13, 3, 1, "white",
              up="6555554444454", south="5544444444333 4444333333332 3333222222221")
        b.box(7.5*s, 8, 0, 2, 1, 3, "steel", up="56 11 44")
    b.box(-2.5, 6, -1.5, 8, 1, 2, "gold", up="56555566 43333344", south="43333222")
    b.box(2.5, 6, 1.5, 8, 1, 2, "gold", up="66554444 54433333", south="43333222")
    b.box(0, 7, 0, 13, 1, 7, "glass",
          up="4555544444443 5643333333332 5433333333332 4333333333332 4333333333332 4333333333332 3333333444442")


def _hairpin(b):
    # A single-ended package with the return strip visible on the front.
    b.box(0, 4, 0, 15, 1, 9, "black", south="443333332222221")
    b.box(-5, 5, 0, 5, 4, 9, "teal",
          up="55554 65443 54443 54443 43333 54443 55443 54443 44332",
          south="44443 33332 33332 22221")
    for z in (-2, 2):
        b.box(-5, 9, z, 3, 1, 3, "steel", up="565 111 443")
    b.box(-5, 5, 5, 3, 1, 1, "copper", up="555")
    b.box(2.5, 5, 5, 12, 1, 1, "copper", up="555544444444")
    b.box(8, 4, 2, 1, 2, 5, "copper", up="5 5 4 4 4")
    b.box(1, 6, -2, 7, 1, 1, "steel", up="4566655")
    b.box(1.5, 6, 2, 8, 1, 1, "gold", up="56554444")
    b.box(5.5, 6, 0.5, 2, 1, 2, "gold", up="65 54")
    b.box(3, 6, -1, 3, 1, 1, "steel", up="665")
    b.box(3, 6, 1, 3, 1, 1, "gold", up="654")
    b.box(2.5, 5, 0, 10, 4, 7, ICE,
          up="4555554443 5633333332 5333333332 4333333332 4333333332 4333333332 4444444553",
          south="5544444443 4333333332 3333333332 2222222110")


def _porthole(b):
    # Stepped bezel, deep blue floor and opposed paddles under a clear lens.
    b.box(0, 4, 0, 15, 2, 7, "iron", south="544444433333322 332222222211111")
    for s in (-1, 1):
        b.box(6*s, 6, 0, 3, 4, 7, "gold",
              up="554 654 554 443 443 433 332", south="443 332 332 221")
        b.box(0, 6, 6*s, 7, 4, 3, "gold",
              up="5655544 5544433 4333332", south="5444332 4433322 3333221 2222110")
        for t in (-1, 1):
            b.box(4.5*s, 6, 4.5*t, 2, 4, 2, "gold", up="55 43", south="43 33 32 21")
        b.box(0, 6, 4*s, 7, 4, 1, "black", up="4333332")
    b.box(0, 6, 0, 9, 1, 7, "blue")
    b.box(-1.5, 8, -1.5, 6, 1, 2, "steel", up="565566 443344")
    b.box(1.5, 8, 1.5, 6, 1, 2, "steel", up="665544 544333")
    b.box(0, 7, 0, 9, 4, 7, ICE,
          up="455554443 563333332 533333332 433333332 433333332 433333332 444444552",
          south="554444443 433333332 333333332 222222211")


def _twin(b):
    for s in (-1, 1):
        b.box(7*s, 4, 0, 3, 4, 11, "black", south="544 433 333 221",
              up="544 433 433 433 433 433 433 433 433 433 322")
        b.box(7*s, 8, 0, 3, 1, 9, "steel",
              up="565 554 443 443 433 544 554 443 332", south="432")
        b.box(7*s, 9, 0, 1, 1, 3, "red", up="6 5 4")
    for z in (-3, 3):
        b.box(-2, 8, z, 7, 1, 1, "iron", up="4555665", south="3333344")
        b.box(2, 5, z, 7, 1, 1, "iron", up="6655443", south="4433322")
        b.box(0, 4, z, 11, 6, 3, ICE,
              up="56554444443 43333333332 55444445543",
              south="55444444443 43333333332 33333333332 33333333332 33333333332 22222222211")


def draw(b, v):
    (_axial, _bridge, _upright, _crossbar, _window, _hairpin, _porthole, _twin)[v](b)
