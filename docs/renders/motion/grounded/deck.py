"""Rail turntables with a centre bearing and no peripheral running rail.

Handling Specialty shows centre-supported rail tables for cantilever loads.
https://handling.com/products/rail-maintenance-equipment/turn-tables/
Mills, Railway Construction, pp. 289–292, shows twin steel girders, hand
levers at the ends and timber decking. The angular curbs are study choices.
https://www.gutenberg.org/files/50696/50696-h/50696-h.htm#Page_290

Model pixels. A 168 px bridge carries fourteen 6 × 4 × 52 rectangular
concrete ties on 12 px centres. Rail centres are 39 apart, tops at Y = 14.
The 156 px wagon has 6 px spare at each end. Both framed designs have
178 px between inside flats and 194 outside at this length.
"""
from math import ceil, cos, hypot, isqrt, pi, sin
import rims
from concrete import stone, CAST
from materials import ALLOY, IRON, ORANGE
from railbridge import straight
from railway import track

BASE = 'loose'
EYE = (24, 100, 100)
NAMES = ('Open pivot', 'Push bars', 'Open guards', 'Square frame',
         'Square pit', 'Octagon frame', 'Plank walks', 'Octagon guards')


def octagon(b, inside):
    # Paint a single flat on its own square grid. Rotate after cutting the
    # mitres so long diagonals keep their full precision until assembly.
    class Flat:
        def quad(self, corners, sprite):
            b.quad([[round(x*c-(y-20)*s, 6), z, round(-x*s-(y-20)*c, 6)]
                    for x, y, z in corners], sprite)

    outside = inside+8
    for i in range(8):
        c, s = cos(i*pi/4), sin(i*pi/4)
        flat = Flat()
        # Carry the same joint from the coping down both wall faces.
        # At each end only the last texel is clipped by the mitre.
        for radius,lo,hi in ((outside,-22,-9),(inside,-9,-22)):
            reach=radius*rims.K
            n=int(reach)
            for left,right,first in ((-n,n,-n),(-reach,-n,-n-1),(n,reach,n)):
                width=2*n if left==-n else 1
                points=[rims.pt(0,u,radius,y) for u,y in
                        ((left,lo),(right,lo),(right,hi),(left,hi))]
                rows=[[stone(u+12,12-j if lo<hi else j,13,i,True)
                       for u in range(first,first+width)] for j in range(13)]
                rims.panel(flat,points,CAST,rows,width==1)
        for r in range(inside+1, outside+1):
            rims.band(flat,0,r,-9,True,CAST,lambda u:stone(u+12,outside-r,8,i))
            rims.band(flat,0,r,-22,False,CAST,lambda _:1)


def foundation(b, v, inside):
    if v < 3:
        b.box(0, -22, 0, 34, 5, 80, IRON)
    elif v == 4:
        size = 2*inside
        b.box(0, -22, 0, size, 5, size, IRON, up=['3'*size]*size)
    else:
        # The cross ties the bearing to the middle of each straight flat.
        b.box(0, -22, 0, 2*inside, 5, 14, IRON)
        for s in (-1, 1):
            b.box(0, -22, s*(inside+7)/2, 14, 5, inside-7, IRON)

    if v in (3, 4):
        top = 2 if v == 4 else -9
        for s in (-1, 1):
            b.box(s*(inside+4), -22, 0, 8, top+22, 2*inside, track.CAST)
            b.box(0, -22, s*(inside+4), 2*inside+16, top+22, 8, track.CAST)
    elif v >= 5:
        octagon(b, inside)

    # Fixed bearing with a 6 × 6 through opening for the moving 4 × 4 pin.
    for s in (-1, 1):
        b.box(0, -17, 19*s, 24, 9, 32, ORANGE)
        b.box(7.5*s, -17, 0, 9, 9, 6, ORANGE)


def bridge(b, v, length, inside):
    b.box(0, -16, 0, 4, 8, 4, IRON)
    b.box(0, -8, 0, 24, 4, 52, ALLOY)
    for s in (-1, 1):
        b.box(0, -4, s*track.HEAD, length-6, 8, 9, IRON)
    straight(b, length)

    # Shorten the side furniture to keep its corners inside the closest
    # flat throughout the turn. The track itself keeps its full length.
    reach = isqrt((inside-1)**2 - 38**2)
    for s in (-1, 1):
        if v == 1:
            x = s*(reach-4)
            b.box(x, 0, 31*s, 6, 4, 14, IRON)
            b.box(x, 4, 36*s, 4, 12, 4, ALLOY)
            b.box(x, 16, 36*s, 8, 3, 4, ORANGE)
        elif v in (2, 4, 6, 7):
            b.box(0, 0, 31*s, 2*reach, 4, 14, ALLOY)
            if v == 4:
                b.box(0, 4, 34*s, 2*reach, 12, 4, IRON)
                b.box(0, 16, 34*s, 2*reach, 2, 8, ORANGE)
            elif v == 6:
                for z in (29, 35):
                    b.box(0, 4, z*s, 2*reach, 3, 6, track.OAK,
                          up=[a*(2*reach) for a in '433332'])
            else:
                for x in (4-reach, 0, reach-4):
                    b.box(x, 4, 36*s, 3, 14, 3, IRON)
                b.box(0, 18, 36*s, 2*reach, 3, 4, ORANGE)


def draw(b, v, length=168):
    # Conservative corner bound for the entire track, including its clips.
    inside = ceil(hypot(length//2, 26)) + 1
    foundation(b, v, inside)
    first_box=len(b.data['elements'])
    first_quad=len(b.data['quads'])
    bridge(b, v, length, inside)
    # Every moving corner must stay inside the inscribed circle at
    # every angle, even when the track is in line with an inside flat.
    assert length >= 156+2*6
    corners=[(x,z) for e in b.data['elements'][first_box:]
             for x in (e['from'][0],e['to'][0]) for z in (e['from'][2],e['to'][2])]
    corners.extend((x,z) for q in b.data['quads'][first_quad:] for x,y,z in q['corners'])
    assert max(hypot(x,z) for x,z in corners)<inside
