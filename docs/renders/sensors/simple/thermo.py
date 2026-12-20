"""Rectangular thermistor studies on the yellow BC3b board."""

NAMES = [
    "Blue dip", "Black ceramic", "Axial enamel", "Porcelain chip",
    "Slim probe", "Green PTC", "Film sensor", "Copper ends",
]
STOPS = [2, 3, 7, 5, 1, 4, 2, 5]


def _leads(b, pitch, height):
    for x in (-pitch, pitch):
        b.box(x, 4, 0, 1, height, 0, 'steel', south=['2'] + ['5'] * (height - 2) + ['3'])


def draw(b, v):
    p = STOPS[v]
    if v == 0:
        # A single dip of blue enamel, with a white thermometer stamp.
        _leads(b, p, 4)
        b.box(0, 8, 0, 7, 8, 3, 'blue',
              up='5555444 5544444 4444433',
              south=('4444333 44w3ww3 43w3333 33w3w33 33w3332 3www332 3www322 22w2222',
                     {'w': 'e4f7ff'}))
    elif v == 1:
        # Matte inrush thermistor with a simple resistance marking.
        _leads(b, p, 3)
        b.box(0, 7, 0, 9, 7, 3, 'black',
              up='555544444 444444443 444433333',
              south=('444433333 44w33www3 3ww33w3w3 33w33w3w2 33w33w3w2 3www3www2 222222222',
                     {'w': 'ffeac0'}))
    elif v == 2:
        # A tiny axial part. The two enamel seals are flush with the body.
        for s in (-1, 1):
            b.box(s*p, 4, 0, 1, 3, 0, 'steel', south='5 4 3')
            b.box(s*5.5, 6, 0, 2, 1, 0, 'steel', south='54')
            b.box(s*4, 5, 0, 1, 3, 3, 'red', up='5 4 4', south='4 3 2')
        b.box(0, 5, 0, 7, 3, 3, 'amber', up='5555444 5544444 4444433',
              south='4444433 3333333 2222222')
    elif v == 3:
        # Flat thermistor with silver end terminations and a red top print.
        for s in (-1, 1):
            b.box(s*5.5, 4, 0, 2, 3, 5, 'steel', up='56 56 45 44 33', south='44 33 22')
        b.box(0, 4, 0, 9, 3, 5, 'white', south='444444443 333333333 222222222',
              up=('6655k5k55 5rr555554 5rrrrrrr4 5rr444444 444444443', {'r': 'db3229', 'k':'526785'}))
    elif v == 4:
        # Thin upright ceramic probe, printed with two scale ticks.
        _leads(b, p, 3)
        b.box(0, 7, 0, 5, 10, 3, 'white', up='65555 55554 54444',
              south=('55544 44r4k 44r44 44r4k 44r44 44r43 4rrr3 4rrr3 33r33 33322',
                     {'r': 'ea392b', 'k': '4d6074'}))
    elif v == 5:
        # Low rectangular PTC on a wide pair of pins.
        _leads(b, p, 2)
        b.box(0, 6, 0, 13, 7, 3, 'green',
              up='5555544444444 5544444444443 4444444433333',
              south=('4444444333333 4www3www3www3 4w3w33w33w333 3www33w33w332 '
                     '3w3333w33w332 3w3333w33www2 2222222222222', {'w': 'fff4be'}))
    elif v == 6:
        # Exposed pair of copper tracks under the amber film, joined by the sensing chip.
        _leads(b, p, 4)
        b.box(0, 8, 0, 7, 7, 0, 'amber',
              south='5444443 4444433 4333333 4133313 3133313 3133313 2122212')
        b.box(0, 11, .5, 5, 3, 1, 'black', up='55444', south='44433 33332 22222')
    elif v == 7:
        # An upright red ceramic slab between two flat copper electrodes.
        for s in (-1, 1):
            b.box(s*5, 4, 0, 0, 7, 5, 'copper', east=['44332']*7)
            b.box(s*4, 11, 0, 2, 0, 5, 'copper', up='65 55 54 44 33')
        b.box(0, 5, 0, 6, 8, 5, 'red',
              up='555544 554444 444444 444443 444333',
              south=('444433 4w3333 433www 333w33 333w32 333w22 333www 222222',
                     {'w':'FFEBD2'}))
