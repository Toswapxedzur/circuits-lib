"""Forward-looking PIR detectors on upright three-pin circuit boards."""

NAMES = ('Mini dome', 'Full dome', 'Wide sector', 'Tall sector')


def draw(b, v, active):
    # Each tier is the front outline of a moulded, faceted white cover.
    # Cut corners form a dome. Straight sides form a cylindrical lens.
    pcb, height, mask, tiers = (
        (13, 11, 'green', ((9, 9, 1, 2), (7, 7, 1, 2), (3, 3, 0, 1))),
        (17, 15, 'teal', ((13, 13, 2, 2), (11, 11, 2, 2), (7, 7, 1, 2))),
        (17, 11, 'green', ((15, 9, 0, 2), (11, 9, 0, 2), (7, 9, 0, 1))),
        (13, 15, 'teal', ((9, 13, 0, 2), (9, 11, 0, 2), (9, 7, 0, 2))),
    )[v]
    for x in (-3, 0, 3):
        b.box(x, 4, -5, 1, 3, 1, 'steel')
    b.box(0, 7, -5.5, pcb, height, 2, mask)

    def facets(x, y):
        # Each three-pixel lenslet catches light at its upper left.
        row = ('665', '654', '544')
        return row[y % 3][x % 3]

    z = -4.5
    for width, high, corner, depth in tiers:
        bottom = 7+(height-high)//2
        slices = [(0, high-2*corner, corner)]
        for i in range(corner):
            slices.extend(((corner-i, 1, i), (corner-i, 1, high-1-i)))
        for inset, h, offset in slices:
            w = width-2*inset
            face = [''.join(facets(x+inset, high-offset-h+j) for x in range(w))
                    for j in range(h)]
            b.box(0, bottom+offset, z+depth/2, w, h, depth, 'white',
                  south=face, up=['6'*(w//2)+'5'*(w-w//2)]*depth,
                  east=['4'*depth]*h)
        z += depth
