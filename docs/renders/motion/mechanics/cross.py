"""Four coplanar sockets, following the KIPP K0618 and K0473 cross clamp.
https://www.kippusa.com/en-us/products/METRIC/Tube-connectors-profile-connectors/Connector/Square-tube-connectors-four-way-flat/p/agid.2060
https://www.kippusa.com/en-us/products/METRIC/Tube-connectors-profile-connectors/Tube-clamps/Cross-tube-clamps-plastic-multi-part-for-square-tubes/Tube-clamp-4-way-connector-thermoplastic/p/K0473.3030
"""
from frame.joints import block, pin, socket
from materials import IRON, ALLOY, BLUE

NAMES = ('Plain cross', 'Cast block', 'Four braces', 'Split clamp',
         'Splice plates', 'Open centre', 'Short necks', 'Box ribs')
BASE = 'loose'
EYE = (60, 56, 100)


class LeftSocket:
    """Reflect frame.joints' right socket and its inward-facing depth ramps."""
    def __init__(self, part):
        self.part = part

    def box(self, x, y, z, w, h, d, mat, east, **faces):
        for key, value in faces.items():
            if isinstance(value, tuple):
                rows, palette = value
                faces[key] = ([row[::-1] for row in rows], palette)
        self.part.box(-x, y, z, w, h, d, mat, west=east, **faces)


def draw(b, v):
    size = (8, 10, 8, 10, 8, 10, 10, 8)[v]
    lip = (None, None, None, ALLOY, None, BLUE, BLUE, None)[v]
    for end in ('x', 'up', 'down'):
        socket(b, end, size, lip)
    socket(LeftSocket(b), 'x', size, lip)

    if v in (0, 2, 4, 7):
        # A flush cruciform core, shared by the braced and plated versions.
        block(b, 0, 0, 0, 8, 12, 8, BLUE)
        for s in (-1, 1):
            block(b, s*5, 0, 0, 2, 8, 8, BLUE)
    if v == 1:
        block(b, 0, 0, 0, 12, 12, 12, IRON)
        pin(b, 0, 0, 6, 4)
    elif v == 2:
        for sx in (-1, 1):
            for sy in (-1, 1):
                for row in range(5):
                    block(b, sx*(6.5-row/2), sy*(4.5+row), 0, 5-row, 1, 2, ALLOY)
    elif v == 3:
        # The same pair of jaws and tie screws as fixed T D.
        for s in (-1, 1):
            block(b, 0, 3*s, 0, 12, 6, 10, IRON if s < 0 else ALLOY)
            pin(b, 0, 3*s, 5, 2, IRON if s > 0 else ALLOY)
    elif v == 4:
        for s in (-1, 1):
            block(b, 0, 0, 4.5*s, 6, 16, 1, ALLOY)
            for t in (-1, 1):
                block(b, t*5.5, 0, 4.5*s, 5, 6, 1, ALLOY)
            for x, y in ((6*s, 0), (0, 6*s)):
                pin(b, x, y, 5, 2, IRON)
    elif v == 5:
        for s in (-1, 1):
            block(b, 0, 4*s, 0, 12, 4, 8, BLUE)
            block(b, 4*s, 0, 0, 4, 4, 8, BLUE)
    elif v == 6:
        block(b, 0, 0, 0, 8, 8, 8, IRON)
        for s in (-1, 1):
            block(b, 5*s, 0, 0, 2, 6, 8, ALLOY)
            block(b, 0, 5*s, 0, 6, 2, 8, ALLOY)
    elif v == 7:
        for s in (-1, 1):
            for t in (-1, 1):
                block(b, t*2.5, 0, s*4.5, 1, 16, 1, BLUE)
                block(b, 0, t*2.5, s*4.5, 4, 1, 1, BLUE)
                for u in (-1, 1):
                    block(b, u*5.5, t*2.5, s*4.5, 5, 1, 1, BLUE)
