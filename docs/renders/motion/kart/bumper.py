"""Kart bumpers looking toward +Z. The caller supplies the blue strip.

Twin rails and uprights
https://www.motorsportuk.org/wp-content/uploads/2020/07/motorsport-uk-yearbook-2020.pdf#page=382
Wraps and low protective strips
https://www.rimo-germany.com/uploads/2/6/0/8/26082447/rimo_imagebroschuere_2017_web_2.pdf#page=64
Raised ends and broad lower lips
https://www.kgkarting.it/wp-content/uploads/2025/01/CATALOGO-KG-2025-1.pdf#page=10
"""
from materials import ALLOY, CHALK, IRON, RUBBER

NAMES = ('End caps', 'Rubber wrap', 'Twin rails', 'Short hoop',
         'High ends', 'Rub strip', 'Low lip', 'Twin pads')


def draw(b, v, width=80):
    if width not in (68, 80) or v not in range(len(NAMES)):
        raise ValueError((v, width))
    half = width // 2

    # Leave both studs exposed. The two square arms meet the rail at z=10.
    for x in (-7, 7):
        b.box(x, 4, 3.5, 4, 5, 13, IRON, up=['5443'] * 12 + ['4332'])

    def bar(y, w, h, material, x=0, back=10, depth=4):
        # A continuous top edge catches the light, strongest at the left.
        row = '5' * (w // 3) + '4' * (w - w // 3 - 1) + '3'
        face = [row] + ['4' + '3' * (w - 2) + '2'] * (h - 2) + ['2' * w]
        b.box(x, y, back + depth / 2, w, h, depth, material,
              south=face, north=[r[::-1] for r in face])

    def ends(y, w, h, material, back, depth):
        for sign in (-1, 1):
            bar(y, w, h, material, sign * (half - w / 2), back, depth)

    if v == 0:
        bar(6, width - 12, 6, ALLOY)
        ends(5, 6, 8, RUBBER, 8, 8)
    elif v == 1:
        bar(5, width, 9, RUBBER, depth=6)
        ends(5, 6, 9, RUBBER, -4, 14)
    elif v == 2:
        for y in (5, 14):
            bar(y, width, 3, ALLOY)
        ends(8, 3, 6, ALLOY, 10, 4)
        for x in (-7, 7):
            bar(8, 4, 6, IRON, x)
    elif v == 3:
        bar(5, width, 5, RUBBER, depth=6)
        span = width - 32
        for sign in (-1, 1):
            bar(10, 3, 5, ALLOY, sign * (span - 3) / 2)
        bar(15, span, 3, ALLOY)
    elif v == 4:
        bar(5, width - 28, 7, 'red', depth=6)
        ends(5, 14, 12, 'red', 4, 10)
    elif v == 5:
        bar(5, width, 10, CHALK)
        bar(6, width, 4, RUBBER, back=14, depth=2)
        ends(5, 4, 10, CHALK, 1, 9)
    elif v == 6:
        bar(5, width, 3, 'red', depth=6)
        bar(8, width - 10, 7, 'red')
    else:
        bar(6, width, 6, ALLOY)
        for sign in (-1, 1):
            bar(4, 12, 10, RUBBER, sign * (half - 12), back=14, depth=2)
