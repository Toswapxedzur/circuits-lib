"""Thermistor package studies for the yellow BC3b snap board."""

NAMES = (
    "Blue bead", "Black disc", "Glass capsule", "Steel probe",
    "Mint button", "Ring lug", "Ceramic chip", "Finned cradle",
)

COBALT = "102a70 12469d 1260d1 187fe8 33a3ff 78ceff dcfaff"
RUBY = "5b1327 941936 c62836 e7472e fc7337 ffac59 ffe3a4"
JADE = "073743 06535e 00716f 039487 1bb897 54d7b0 adf9d2"
ENAMEL = "122036 1a2a40 273b56 324c68 486583 6583a1 98b6ca"


def _pins(b, pitch, top):
    for x in (-pitch, pitch):
        b.box(x, 4, 0, 3, 1, 3, 'steel', up="565 534 332", south="321")
        b.box(x, 5, 0, 1, top - 5, 1, 'steel', south="2" + " 5" * (top - 7) + " 3")


def _bead(b):
    _pins(b, 2, 10)
    # Two dipped tails, merging into a rounded bead with a single window glint.
    for x in (-2, 2):
        b.box(x, 10, 0, 1, 1, 1, COBALT)
    b.box(0, 11, 0, 5, 1, 3, COBALT, south="22211")
    b.box(0, 12, 0, 7, 5, 3, COBALT, south="5444432 4433332 3333332 3322221 2222111",
          up="5444333 5444333 4433332", east="332 332 222 221 111")
    b.box(0, 12, -2, 5, 5, 1, COBALT, up="54443")
    b.box(0, 12, 2, 5, 5, 1, COBALT, up="55543",
          south="56443 65433 44333 33332 22221")
    b.box(0, 13, 3, 3, 3, 1, COBALT, up="543", south="543 433 322")
    b.box(0, 17, 0, 5, 1, 3, COBALT, up="55544 56544 55443", south="44433")
    b.box(0, 18, 0, 3, 1, 1, COBALT, up="654", south="554")


def _disc(b):
    _pins(b, 3, 9)
    # Wide inrush limiter. The face carries a pale ceramic "10" stamp.
    b.box(0, 9, 0, 7, 1, 3, 'black', south="2222111")
    b.box(0, 10, 0, 11, 2, 3, 'black', south="33333222222 22222222111")
    b.box(0, 12, 0, 13, 5, 3, 'black', up="5444444444433 5444444444433 4444443333333",
          south=("4433x33xxx332 433xx33x3x332 3333x33x3x322 3333x33x3x222 222xxx2xxx222",
                 {'x': 'dedcc6'}))
    b.box(0, 17, 0, 11, 2, 3, 'black', up="55554444444 54444444443 44444444433",
          south="44444444333 44443333333")
    b.box(0, 19, 0, 7, 1, 3, 'black', up="5555444 5544444 4444443", south="4444333")


def _capsule(b):
    # Axial vitreous envelope. The necks pinch down around the electrodes.
    for s in (-1, 1):
        b.box(8*s, 4, 0, 1, 3, 1, 'steel', south="5 4 2")
        b.box(7*s, 7, 0, 3, 1, 1, 'steel', up="665")
        b.box(5*s, 6, 0, 1, 3, 3, RUBY, up="5 5 4", south="4 3 1")
        b.box(4*s, 6, 0, 1, 3, 3, 'gold', up="6 5 5", south="5 3 2")
        b.box(3*s, 6, 0, 1, 3, 3, RUBY, up="5 6 4", south="5 3 2")
    b.box(0, 6, 0, 5, 3, 5, RUBY, up="55544 55544 44444 44444 44433",
          south="53334 32223 21112")
    b.box(0, 9, 0, 5, 1, 3, RUBY, up="55445 66545 54334", south="54334")
    b.box(0, 5, 0, 5, 1, 3, RUBY, south="21111")


def _probe(b):
    # Twin leads and a crimped ferrule at one end of a sealed metal tube.
    for z, sleeve in [(-1, ENAMEL), (1, RUBY)]:
        b.box(-8, 4, z, 1, 3, 1, 'steel')
        b.box(-6.5, 7, z, 4, 1, 1, sleeve, up="5443", south="4332")
    b.box(-3.5, 5, 0, 2, 5, 5, 'black', up="44 55 54 44 33", south="44 33 33 22 11")
    b.box(-2, 4, 0, 1, 7, 5, 'iron', up="4 6 5 4 3", south="4 4 3 3 2 1 1")
    b.box(3, 6, 0, 9, 3, 5, 'steel', up="555555554 " * 4 + "444444433",
          south="444445544 333333333 222222222")
    b.box(3, 9, 0, 9, 1, 3, 'steel', up="455555555 566665566 444444455", south="455554444")
    b.box(3, 5, 0, 9, 1, 3, 'steel', south="222211122")
    b.box(8, 6, 0, 1, 3, 3, 'steel', up="5 5 4", east="443 332 221", south="4 3 2")
    b.box(5, 4, 0, 2, 1, 3, 'black')


def _button(b):
    # A flat thermally conductive cap in a flanged porcelain socket.
    for s in (-1, 1):
        b.box(6*s, 4, 0, 3, 1, 3, 'steel', up="565 454 333")
    b.box(0, 4, 0, 9, 2, 9, 'cream', south="544444443 333333322")
    for s in (-1, 1):
        b.box(5*s, 5, 0, 1, 1, 5, 'cream')
        b.box(0, 5, 5*s, 5, 1, 1, 'cream')
    b.box(0, 6, 0, 9, 2, 5, JADE, up="554444443 554444443 544444443 444444443 444444433",
          south="433333332 332222221")
    for s in (-1, 1):
        b.box(0, 6, 3*s, 7, 2, 1, JADE, up="4444443", south="3333332 2222221")
        b.box(0, 6, 4*s, 5, 2, 1, JADE, up="44443", south="33332 22221")
    b.box(0, 8, 0, 7, 1, 7, JADE, up=(
        "5555544 55w44w4 54w44w4 5w44w44 5w44w44 44w44w3 4444333", {'w': 'cbffdc'}),
        south="4333332")


def _lug(b):
    # The open eye is built around a five-pixel bore, with a cold silver liner.
    for s in (-1, 1):
        b.box(-8, 4, s, 1, 2, 1, 'steel')
        b.box(-7, 6, s, 3, 1, 1, 'black' if s < 0 else RUBY)
    b.box(-4, 4, 0, 3, 4, 5, 'black', up="444 555 454 444 333", south="444 333 323 212")
    b.box(-2, 4, 0, 1, 3, 5, 'copper', up="5 6 5 5 4")
    for s in (-1, 1):
        b.box(3+4*s, 4, 0, 1, 3, 7, 'copper', up="5 5 6 5 5 4 4")
        b.box(3+3*s, 4, 0, 1, 3, 7, 'steel', up="4 5 5 5 4 4 3")
        b.box(3, 4, 3*s, 5, 3, 1, 'steel', up="55544")
        b.box(3, 4, 4*s, 7, 3, 1, 'copper', up="5555444", south="4444333 3333322 2222221")
        b.box(3, 4, 5*s, 5, 3, 1, 'copper', up="55444", south="44333 33322 22211")
    b.box(8, 4, 0, 1, 3, 5, 'copper', up="5 5 5 4 4")


def _chip(b):
    for x in (-6, 6):
        b.box(x, 4, 0, 3, 1, 7, 'iron', up="455 556 555 454 444 444 333")
        b.box(x, 5, 0, 3, 3, 7, 'steel', up="555 566 565 454 444 444 333", south="443 333 222")
    # Low ceramic chip with a vermilion bulb and three embossed scale ticks.
    b.box(0, 4, 0, 9, 4, 7, 'white',
          up=("555r55554 555r5mm54 555r55554 555r5m554 55rrr5554 55hrr5mm4 444r44444",
              {'r': 'd33228', 'h': 'ff6943', 'm': '52647c'}),
          south="444444443 333333333 333333322 222222221")


def _fins(b):
    # Exposed ember between paired banks of heat-conducting fins.
    b.box(0, 4, 0, 13, 2, 7, ENAMEL, south="4444443333333 3222222222221")
    for s in (-1, 1):
        b.box(s*5, 6, 0, 5, 1, 7, 'copper', up="44443 " * 6 + "33332")
        for x in (3, 5, 7):
            b.box(s*x, 7, 0, 1, 4, 7, 'copper', up="5 6 6 5 5 5 4",
                  south="4 3 3 2", east="4444333 3333332 3222222 2221111")
    b.box(0, 6, 0, 5, 2, 5, 'black')
    b.box(0, 8, 0, 5, 4, 3, RUBY, up="55544 55544 44433", south="44333 43332 33322 22211")
    for z in (-2, 2):
        b.box(0, 8, z, 3, 4, 1, RUBY, up="543", south="543 433 332 222")
    b.box(0, 12, 0, 3, 1, 3, RUBY, up="554 654 544", south="443")


def draw(b, v):
    (_bead, _disc, _capsule, _probe, _button, _lug, _chip, _fins)[v](b)
