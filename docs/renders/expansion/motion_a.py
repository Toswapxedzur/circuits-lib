"""Passive infrared detectors with segmented milk-white lens covers."""

NAMES = ('Smoked bezel', 'Wide field', 'Flush dome', 'Forward lens')


def _facets(width, height, level):
    # Repeated shallow ridges on each molded lenslet catch the light.
    rows = []
    for j in range(height):
        shade = level - (j % 3 == 2)
        rows.append(''.join(str(shade - ((i + 1) % 3 == 0) - (i > 2 * width // 3))
                            for i in range(width)))
    return rows


def _cap(b, y, width, depth, height, cut):
    # Central pane and narrower front and back facets form a clipped rectangle.
    b.box(0, y, -3, width, height, depth - 2 * cut, 'white',
          up=_facets(width, depth - 2 * cut, 6), south=_facets(width, height, 5),
          east=_facets(depth - 2 * cut, height, 4))
    if cut:
        for side in (-1, 1):
            b.box(0, y, -3 + side * (depth - cut) / 2, width - 2 * cut, height, cut, 'white',
                  up=_facets(width - 2 * cut, cut, 5), south=_facets(width - 2 * cut, height, 5),
                  east=_facets(cut, height, 4))


def draw(b, v, active):
    if v == 0:
        b.box(0, 4, -3, 13, 2, 13, 'black')
        _cap(b, 6, 11, 11, 3, 2)
        _cap(b, 9, 9, 9, 2, 2)
        _cap(b, 11, 5, 5, 1, 1)
    elif v == 1:
        b.box(0, 4, -3, 17, 2, 9, 'black')
        _cap(b, 6, 15, 7, 4, 1)
        _cap(b, 10, 11, 5, 2, 1)
    elif v == 2:
        b.box(0, 4, -3, 15, 3, 13, 'white')
        b.box(0, 7, -3, 11, 1, 11, 'iron')
        _cap(b, 8, 9, 9, 2, 2)
        _cap(b, 10, 7, 7, 1, 1)
    elif v == 3:
        # Wall-style Fresnel window. The narrower final pane faces the snaps.
        b.box(0, 4, -5, 15, 7, 5, 'black')
        b.box(0, 5, -1, 13, 5, 3, 'white', south=_facets(13, 5, 5),
              up=_facets(13, 3, 6), east=_facets(3, 5, 4))
        b.box(0, 5, 2, 9, 5, 3, 'white', south=_facets(9, 5, 5),
              up=_facets(9, 3, 6), east=_facets(3, 5, 4))
