"""Miniature water pumps. Each port has a one-pixel wall around an open bore."""
NAMES = ('Side drive', 'Top motor', 'Tank pump', 'Short barrel')


def port(b, x, y, z, length, axis, colour):
    # (x, y, z) is the centre of the opening on the casting.
    # The same four walls face up, forward or right.
    for side in (-2, 2):
        half = length/2
        if axis == 'up':
            b.box(x+side, y, z, 1, length, 5, colour)
            b.box(x, y, z+side, 3, length, 1, colour)
        elif axis == 'front':
            b.box(x+side, y-2.5, z+half, 1, 5, length, colour)
            b.box(x, y+side-0.5, z+half, 3, 1, length, colour)
        else:
            b.box(x+half, y-2.5, z+side, length, 5, 1, colour)
            b.box(x+half, y+side-0.5, z, length, 1, 3, colour)


def draw(b, v, active):
    # Colour the bottoms of the ports in the casting itself.
    if v in (0, 3):
        sign = 1 if v == 0 else -1
        x = -4 * sign
        colour = 'blue' if v == 0 else 'teal'
        h = 9 if v == 0 else 7
        z = -1 if v == 0 else 0
        inset = ['...'+'000'+'...'] * 3
        end = ['.........'] * ((h-3)//2)
        b.box(x, 4, z, 9, h, 7, colour, south=end+inset+end,
              up=['.........']*2 + inset + ['.........']*2)
        port(b, x, 4+h, z, 5 if v == 0 else 4, 'up', colour)
        port(b, x, 4+h/2, z+3.5, 5 if v == 0 else 4, 'front', colour)
        # The motor can sits on the same horizontal axle as the inlet.
        y = 4 + (h-7)//2
        b.box(4*sign, y, z, 7, 7, 7, 'steel',
              south=['5555544', '4444443', '3333333', '3333333',
                     '3333333', '2222222', '1111111'])
        b.box(8*sign, y+1, z, 1, 5, 5, 'black')
    elif v == 1:
        b.box(-2, 4, -1, 11, 7, 7, 'blue',
              south=['...........']*2 + ['....000....']*3 + ['...........']*2,
              east=['.......']*2 + ['..000..']*3 + ['.......']*2)
        port(b, -2, 7.5, 2.5, 5, 'front', 'blue')
        port(b, 3.5, 7.5, -1, 6, 'right', 'blue')
        b.box(-2, 11, -1, 7, 7, 7, 'steel',
              south=['4554332']*6 + ['2333221'])
        b.box(-2, 18, -1, 7, 1, 7, 'black')
    else:
        b.box(-2, 4, 0, 9, 6, 7, 'black')
        b.box(-2, 10, 0, 9, 7, 7, 'blue',
              up=['.........']*2 + ['...000...']*3 + ['.........']*2,
              east=['.......']*2 + ['..000..']*3 + ['.......']*2)
        port(b, -2, 17, 0, 4, 'up', 'blue')
        port(b, 2.5, 13.5, 0, 6, 'right', 'blue')
