"""Knife switches with a captive flat blade and an insulated grip."""
from math import cos, radians, sin

NAMES = ('Black T grip', 'Sleeve grip', 'Reverse pull', 'Porcelain feet')


def draw(b, v, active):
    hinge, clip, axis, metal, angle = (
        (-6, 5, 8, 'copper', 46),
        (-6, 2, 8, 'gold', 42),
        (5, -5, 8, 'steel', -53),
        (-5, 5, 9, 'copper', 39),
    )[v]
    # The blade runs between the two cheeks of each contact.
    for x in (hinge, clip):
        foot = 4
        if v == 3:
            b.box(x, 4, 0, 7, 1, 7, 'white')
            foot += 1
        b.box(x, foot, 0, 5, 1, 5, metal)
        for z in (-1, 1):
            b.box(x, foot + 1, z, 3, axis - foot, 1, metal)
    for z in (-2, 2):
        b.box(hinge, axis - 1, z, 1, 2, 1, 'iron' if v == 2 else 'steel')

    # Paint the complete moving assembly flat before tipping it about the rivet.
    start = len(b.data['quads'])
    left, right = sorted((hinge, clip))
    if v == 1:
        right += 1  # Clear the jaw before the sleeve starts.
    width = right - left + 3
    b.blade((left + right) / 2, axis - 1, 0, width, 2, 1, metal, 0,
            south=['5' * (width // 2) + '4' * (width - width // 2), '3' * width])
    if v == 1:
        b.blade(7, axis - 2, 0, 5, 4, 3, 'black', 0)
    elif v == 2:
        b.blade(-5, axis + 1, 0, 3, 3, 3, 'black', 0)
    else:
        b.blade(5, axis + 1, 0, 1, 2, 1, metal, 0)
        w, d = (3, 7) if v == 0 else (5, 3)
        b.blade(5, axis + 3, 0, w, 2, d, 'black', 0)
    if not active:
        a = radians(angle)
        for quad in b.data['quads'][start:]:
            quad['corners'] = [
                [hinge + (x - hinge) * cos(a) - (y - axis) * sin(a),
                 axis + (x - hinge) * sin(a) + (y - axis) * cos(a), z]
                for x, y, z in quad['corners']]
