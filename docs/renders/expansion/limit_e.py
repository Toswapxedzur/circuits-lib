"""Forked spring levers with captive rollers and a sprung plunger."""
from math import atan, cos, sin

NAMES = ('Long reach', 'Left roller', 'Broad roller', 'Short stroke')


def draw(b, v, active):
    # Coordinates below measure from the hinge side towards the wheel.
    sign = -1 if v == 1 else 1
    top, span, depth, hinge, wheel, shell, tread, button = (
        (10, 12, 5, -6, 6, 'black', 'steel', 'red'),
        (11, 14, 7, -6, 6, 'black', 'amber', 'red'),
        (9, 13, 7, -6, 6, 'red', 'black', 'black'),
        (11, 13, 5, -5, 4, 'blue', 'cream', 'black'),
    )[v]
    # Two recessed mounting eyes through the side of the case.
    face = [list('.' * span) for _ in range(top - 4)]
    for x in (2, span - 3):
        for j, row in enumerate(('bbb', 'bab', 'ccc')):
            face[j + 1][x - 1:x + 2] = row
    eyes = ([''.join(row) for row in face],
            {'a': '101928', 'b': '76889C', 'c': 'B9CBDA'})
    b.box(sign * (hinge - 2.5 + span / 2), 4, 0, span, top - 4, depth,
          shell, south=eyes, north=eyes)

    level = top + 2
    rise = 0 if active else (1 if v == 3 else 2)
    run = 5 if v == 3 else 6
    b.box(sign * (hinge + run + .5), top, 0, 2, 2 + rise, 3, button)
    for z in (-2, 2):
        b.box(sign * hinge, top, z, 3, 3, 1, 'iron',
              south='464 333 232', north='464 333 232')

    # Rotate the whole moving assembly about the lower edge of the strip.
    start = len(b.data['quads'])
    wide = v == 2
    small = v == 3
    radius = 1.5 if small else 2.5
    axle = level + 1
    rear = wheel - radius
    left = hinge - 1.5
    b.blade(sign * (left + rear) / 2, level, 0, int(rear - left), 1, 3, 'steel', 0)
    width = 5 if wide else 3
    # The fork starts alongside the spring, then extends around the tread.
    for side in (-1, 1):
        z = side * (width + 1) / 2
        if wide:
            b.blade(sign * (rear - .5), level, side * 2, 1, 1, 1, 'steel', 0)
        length = int(radius + 2.5)
        ear = ['5' * length, '3' * length]
        b.blade(sign * (rear - 1 + length / 2), level, z, length, 2, 1,
                'steel', 0, south=ear, north=ear)
        b.blade(sign * wheel, level, z + side, 1, 2, 1, 'iron', 0)
    diameter = int(2 * radius)
    b.blade(sign * wheel, axle - radius, 0, diameter - 2, diameter, width, tread, 0)
    for edge in (-1, 1):
        b.blade(sign * wheel + edge * (radius - .5), axle - radius + 1, 0,
                1, diameter - 2, width, tread, 0)

    # The near edge of the plunger stays against the underside in both poses.
    pivot = sign * (hinge - .5)
    angle = sign * atan(rise / run)
    for q in b.data['quads'][start:]:
        q['corners'] = [
            [pivot + (x - pivot) * cos(angle) - (y - level) * sin(angle),
             level + (x - pivot) * sin(angle) + (y - level) * cos(angle), z]
            for x, y, z in q['corners']]
