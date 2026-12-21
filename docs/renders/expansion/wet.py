"""Flat water probes. Both electrodes are printed into the same PCB face."""

NAMES = ('Gold fingers', 'Tinned rails', 'Broad contacts', 'Short rails')


def draw(b, v, active):
    width, depth, mask, along, pitch = (
        (17, 9, 'teal', False, 2),
        (19, 9, 'red', True, 2),
        (19, 8, 'green', False, 3),
        (15, 9, 'blue', True, 2),
    )[v]
    metal = (dict(a='879EB6', b='C5D6E4', c='F3FBFF') if v == 1 else
             dict(a='D99321', b='FFCE46', c='FFF5BD'))
    # Keep the two bus bars isolated. Every finger stops one cell short
    # of the opposite bus. A drop bridges the bare metal across this gap.
    def pixel(x, z):
        i, j, span, length = (z, x, depth, width) if along else (x, z, width, depth)
        if i in (0, span-1) or j in (0, length-1):
            return '.'
        bar = j in (1, length-2)
        start = 2 if v in (0, 3) else 1
        tooth, offset = divmod(i-start, pitch)
        connected = j > 2 if tooth % 2 else j < length-3
        if bar or (i >= start and offset < pitch-1 and connected):
            if x == 1 or 4 <= x + z//2 <= 6:
                return 'c'
            return 'a' if x == width-2 or z == depth-2 else 'b'
        return '2' if x > width//2 else '3'

    art = [''.join(pixel(x, z) for x in range(width)) for z in range(depth)]
    b.box(0, 4, 0 if depth % 2 else -.5, width, 1, depth, mask, up=(art, metal))
