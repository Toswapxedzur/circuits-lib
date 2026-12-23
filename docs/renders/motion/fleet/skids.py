"""Helicopter skids. Two transverse struts, parallel pipes and capped toes.
https://rc-today.ru/UserFiles/Image/Instructions/T-Rex_250_manual.pdf#page=12
The Raptor also uses short non-slip sleeves near the strut feet.
https://www.vrhc.co.uk/images/RC_Helicopters/Taiwan/Thunder_Tiger/Raptor60/R60V2manualV3.pdf#page=28
"""
from math import isqrt

from materials import ALLOY, BLUE, CHALK, IRON, RUBBER
from undercarriage import leg

BASE = 'loose'
EYE = (100, 54, 63)
NAMES = ('Pipe skids', 'Low arch', 'High arch', 'Turned heels',
         'Rubber shoes', 'Wide skis', 'Square bridge', 'Long toes')


def tip(b, x, y, z, sign, run, lift, width, height, material):
    # Bend the pipe upwards, keeping both end faces vertical for flush joints.
    length = isqrt(run**2 + lift**2)
    assert length**2 == run**2 + lift**2
    first = len(b.data['quads'])
    b.blade(x, y, z+sign*length/2, width, height, length, material, 0,
            east=['3'*length]*height, west=['4'*length]*height)
    for face in b.data['quads'][first:]:
        for p in face['corners']:
            if p[2] == z+sign*length:
                p[2] = z+sign*run
                p[1] += lift
    b.box(x, y+lift, z+sign*(run+1), width, height, 2, RUBBER)


def draw(b, v, pitch=24):
    """Distance between the two mounting studs, in model pixels."""
    assert pitch >= 12 and pitch % 12 == 0
    reach, rise = ((9,12), (12,5), (8,15), (8,6), (9,12), (12,9), (0,9), (6,8))[v]
    span = 13 if v == 6 else 4+reach
    width, height = (8, 2) if v == 5 else (3, 3)
    bottom = 1 if v == 4 else 0
    pipe = IRON if v in (1, 2, 5) else ALLOY
    strut = IRON if v in (3, 6) else CHALK
    end = pitch//2+9
    foot = bottom+height
    top = foot+rise

    for s in (-1, 1):
        x = s*span
        b.box(x, bottom, 0, width, height, 2*end, pipe)
        run, lift = (12, 5) if v in (5, 7) else (4, 3)
        tip(b, x, bottom, -end, -1, run, lift, width, height, pipe)
        if v == 3:
            tip(b, x, bottom, end, 1, 4, 3, width, height, pipe)
        else:
            b.box(x, bottom, end+1, width, height, 2, RUBBER)
        for z in (-pitch//2, pitch//2):
            if v == 4:
                # Flush underside and two cheeks form the rubber slipper.
                b.box(x, 0, z, 5, 1, 7, RUBBER)
                for side in (-2, 2):
                    b.box(x+side, 1, z, 1, height, 7, RUBBER)
            if v == 6:
                b.box(x, foot, z, 3, rise-2, 5, strut)
            else:
                leg(b, x, foot, z, -s*reach, rise, 3, 6 if v in (1, 5) else 4, strut)

    for z in (-pitch//2, pitch//2):
        if v == 6:
            b.box(0, top-2, z, 2*span+3, 2, 5, strut)
        b.box(0, top, z, 12, 2, 7, BLUE)
        b.stud(0, top+2, z)
