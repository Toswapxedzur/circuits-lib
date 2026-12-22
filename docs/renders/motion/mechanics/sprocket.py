"""Single and double roller sprockets, with a square shaft insert.

Martin, plate and projecting hubs and detachable bolt-on flange
https://www.martinsprocket.com/docs/catalogs/power%20transmission/2_sprocket%20catalog/sprocket-catalog.pdf#page=152
US Roller Chain, tooth rows and hub styles
https://usarollerchain.com/pages/roller-chain-sprocket-nomenclature
"""
from math import cos, floor, hypot, pi, sin

import rims
from chain import PITCH, ROLLER, DUAL
from centres import web
from materials import ALLOY, IRON, ORANGE
from selected import spoke
from socket_art import seat

BASE = 'loose'
EYE = (56, 39, 100)
NAMES = ('Plain plate', 'Long hub', 'Four windows', 'Four spokes',
         'Diagonal arms', 'Bolt-on flange', 'Eight spokes', 'Duplex')


def tooth(b, k, root, chord, mat):
    """Stepped flanks. In local coordinates the roller axes are at ±6, chord."""
    delta = abs(k-round(k))*pi/4
    start = floor((root-3*sin(delta))/cos(delta)+1e-7)
    assert start*cos(delta) >= root-2
    back, front = -1.5, 1.5
    normal = round(k) % 8
    light = (3, 4, 5, 5, 4, 3, 2, 2)
    tone = light[normal]

    def panel(coords, rows):
        rims.panel(b, [rims.pt(k, *p) for p in coords], mat, rows)

    def shelf(a, c, r):
        panel([(a,r,back), (c,r,back), (c,r,front), (a,r,front)],
              [[tone]*(c-a), [tone+1]*(c-a), [tone]*(c-a)])

    shoulder = floor(chord)-2
    neck = floor(chord)+2
    for width, low, high in ((3,start,shoulder), (2,shoulder,neck), (1,neck,neck+1)):
        # Even the corner of an octagonal roller must leave the tooth clear.
        gap = hypot(PITCH/2-width, max(0, chord-high, low-chord))
        assert gap > ROLLER/cos(pi/8)
        length = high-low
        for sign in (-1, 1):
            a, c = (low, high) if sign < 0 else (high, low)
            u = width*sign
            z = front*sign
            side = light[(normal+sign*2)%8]
            panel([(u,a,back), (u,c,back), (u,c,front), (u,a,front)],
                  [[side]*length]*3)
            panel([(-u,high,z), (u,high,z), (u,low,z), (-u,low,z)],
                  [[tone]*(2*width-1)+[tone-1]]*length)
        shelf(-width, 1-width, high)
        shelf(width-1, width, high)


def plate(b, v, count):
    pitch_radius = PITCH/(2*sin(pi/count))
    chord = pitch_radius*cos(pi/count)
    root = floor(pitch_radius*cos(pi/8)-ROLLER)
    assert (root+ROLLER)/cos(pi/8) < pitch_radius
    metal = ALLOY if v in (1, 3, 5) else IRON
    rims.ring(b, root, root-2, -2, 2, metal, 'flange')
    for i in range(count):
        tooth(b, 8*i/count, root, chord, metal)

    if v in (3, 4, 6):
        # Orient the spoke's pixel grid to the same flat as its tooth.
        rims.ring(b, 6, 3, -2, 2, IRON)
        for k in range(v == 4, 8, 1 if v == 6 else 2):
            spoke(b, k, 6, root-2, 2 if v == 6 else 4)
    else:
        mode = 'windows' if v == 2 else 'disc'
        web(b, root-2, 2, mode, IRON if v in (1, 5) else ALLOY)


def collar(b, z, depth, inner, metal):
    # Square annulus with two-pixel walls.
    for s in (-1, 1):
        b.box(0, 19+s*(inner+1), z, 2*inner+4, 2, depth, metal)
        b.box(s*(inner+1), 20-inner, z, 2, 2*inner, depth, metal)


def draw(b, v, count=8):
    assert count in (8, 16, 24)
    if v == 7:
        # A single square sleeve connects the plates in both roller lanes.
        collar(b, 0, DUAL[1]-DUAL[0]+5, 2, ORANGE)
        for z in DUAL:
            first = len(b.data['elements'])
            start = len(b.data['quads'])
            plate(b, v, count)
            for part in b.data['elements'][first:]:
                for end in ('from', 'to'):
                    part[end][2] += z
            for face in b.data['quads'][start:]:
                for p in face['corners']:
                    p[2] += z
        return

    if v == 1:
        collar(b, 3, 11, 2, ORANGE)
        collar(b, 4.5, 7, 4, ALLOY)
    else:
        seat(b)
    plate(b, v, count)
    if v == 5:
        collar(b, 2, 2, 4, ALLOY)
        for s in (-1, 1):
            for x, y in ((s*5, 0), (0, s*5)):
                b.box(x, 19+y, 3.5, 2, 2, 1, IRON)
