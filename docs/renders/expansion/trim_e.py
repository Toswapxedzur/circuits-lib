"""Ceramic trimmers with an exposed half-disc electrode and slotted spindle."""

NAMES = ('Porcelain disc', 'Blue trimmer', 'End adjust', 'Upright plate')


def rotor(b, y, front, side, slot):
    # The three courses form a D. The screw passes through its straight edge.
    def plate(u, v, w, d, thickness, lift, material, **paint):
        if front:
            b.box(u, y+v-d/2, 1.5+lift+thickness/2, w, d, thickness, material, **paint)
        else:
            b.box(u, y+lift, v, w, thickness, d, material, **paint)

    for u, width, height in ((1, 3, 9), (3, 1, 7), (4, 1, 5)):
        plate(side*u, 0, width, height, 1, 0, 'gold')
    screw = (
        '66554 55443 00000 54443 43332',
        '66554 55043 50003 54043 43332',
        '66054 55043 54043 44033 43032',
    )[slot]
    face = 'south' if front else 'up'
    plate(0, 0, 5, 5, 1, 1, 'steel', **{face: screw})


def draw(b, v, active):
    if v < 2:
        # A ceramic disc between the fixed bottom contact and the brass rotor.
        w, height, body = ((11, 3, 'cream'), (13, 5, 'blue'))[v]
        for side in (-1, 1):
            b.box(side*6, 4, 0, 5, 1, 3, 'steel')
        if v == 0:
            b.box(0, 5, 0, 11, height, 7, body)
            for side in (-1, 1):
                b.box(0, 5, side*4, 9, height, 1, body)
                b.box(0, 5, side*5, 7, height, 1, body)
        else:
            b.box(0, 5, 0, w, height, 11, body)
            b.box(0, 5+height, 0, 11, 1, 9, 'white')
        rotor(b, 5+height+v, False, 1 if v == 0 else -1, v)
    else:
        # Turn the adjustment towards the front of the board.
        lift, width, body = ((3, 11, 'white'), (1, 13, 'teal'))[v-2]
        for side in (-1, 1):
            b.box(side*4, 4, 0, 1, lift, 1, 'steel')
        b.box(0, 4+lift, -1, width, 11, 5, body)
        rotor(b, 9.5+lift, True, 1 if v == 2 else -1, 2 if v == 2 else 0)
