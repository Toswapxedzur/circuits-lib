"""Three-aspect street signals on straight metal posts."""

NAMES = ('Slim case', 'Small hoods', 'Large lenses', 'Wide hoods')


def draw(b, v, state):
    # Lens size, case width and depth, post width and height, visor width.
    size, width, depth, stem, post, visor = (
        (5, 7, 5, 3, 6, 0),
        (4, 6, 3, 2, 8, 6),
        (6, 10, 5, 4, 4, 0),
        (5, 9, 5, 3, 5, 9),
    )[v]
    x = 0 if width % 2 else 0.5
    stripe = {2: '42', 3: '432', 4: '4532'}[stem]
    b.box(x, 4, 0, stem, post, 3, 'iron',
          south=['2' * stem] + [stripe] * (post - 2) + ['2' * stem])

    bottom = 4 + post
    pitch = size + (2 if visor else 1)
    height = 2 * pitch + size + 2
    # A small highlight runs along the moulded left edge of the case.
    front = ['5' + '4' * (width - 2) + '3']
    for row in range(1, height - 1):
        edge = '4' if row < height // 3 else '3'
        front.append(edge + '2' * (width - 2) + '1')
    front.append('2' * (width - 1) + '1')
    b.box(x, bottom, 0, width, height, depth, 'black', south=front)

    for index in range(3):
        y = bottom + 1 + (2 - index) * pitch
        b.lens(x, y, depth // 2 + 1, size, index, state)
        if visor:
            b.box(x, y + size, depth / 2 + 1, visor, 1, 2, 'black',
                  south=['3' * (visor - 1) + '2'])
