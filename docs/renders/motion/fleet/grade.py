"""Rising track with transverse seats on progressively taller supports.
Kato Unitrack successive incline piers and intermediate supports
https://trainworld.com/media/pdfs/Kato_N_HO_Track_Catalog.pdf#page=5
https://traintrax.co.uk/23-015-1-incline-pier-set-15-50mm
These are short toy ramps. The grades are exaggerated to show the lift.
"""
from math import floor, isclose, sqrt
from materials import BLUE, IRON
from curve import HEAD, CAST, rail, sleeper

BASE = 'loose'
EYE = (-47, 47, 100)
NAMES = ('Low ramp', 'End walls', 'Single posts', 'Twin posts',
         'Solid bed', 'Side beams', 'Centre spine', 'High approach')
# Pitches along the rails, lift, and stringer centres and widths below the ties.
RAMPS = ((8, 12, ()), (6, 18, ()), (9, 24, ()), (7, 24, ()),
         (8, 24, ((0, 52),)), (9, 30, ((-HEAD, 7), (HEAD, 7))),
         (7, 18, ((0, 18),)), (10, 36, ((-HEAD, 9), (HEAD, 9))))


def pier(b, x, seat, gradient, style):
    # A level foot carries either a single column, a pair, or a solid wall.
    # The cap alone has a bevel so the entire top bears on the incline.
    width = 5
    base = floor(seat - width/2*gradient) - 2
    assert base >= 2
    if style in (1, 4):
        posts = ((0, 46),)
    elif style in (3, 5):
        posts = ((-HEAD, 9), (HEAD, 9))
    else:
        posts = ((0, 16),)
    b.box(x, 0, 0, 10, 2, 48 if len(posts)==2 or posts[0][1]>16 else 28, BLUE)
    if base > 2:
        for z,depth in posts:
            material = IRON if style in (2, 3, 6) else CAST
            b.box(x, 2, z, 6, base-2, depth, material,
                  south=['433332']*(base-2), west=['3'*depth]*(base-2))
    first = len(b.data['quads'])
    b.blade(x, base, 0, width, 3, 48, BLUE, 0, south="54443 43332 32221")
    for q in b.data['quads'][first:]:
        for p in q['corners']:
            if p[1] > base:
                p[1] = seat+(p[0]-x)*gradient
                assert p[1] >= base+2-1e-8


def draw(b, v, pitches=None, rise=None):
    count, lift, beams = RAMPS[v]
    count = count if pitches is None else pitches
    lift = lift if rise is None else rise
    length = 12*count
    assert count >= 5 and 0 < lift <= length/2
    s = lift/length
    c = sqrt(1-s*s)
    grade = s/c
    bottom = 0 if beams else 4
    # Reference line through the bottoms of the ties at the middle of the ramp.
    h = 5+lift/2+(4-bottom)/c
    ties = list(range(6-length//2, length//2, 12))
    faces = b.data['quads']
    first = len(faces)
    for x in ties:
        sleeper(b, x, 0)
    # Rotate each tie and its four clips rigidly, preserving the pitch.
    for q in faces[first:]:
        for p in q['corners']:
            x, y, z = p
            p[0], p[1] = c*x-s*(y-4), h+s*x+c*(y-4)

    first = len(faces)
    for z in (-HEAD, HEAD):
        rail(b, z, length)
    for z,depth in beams:
        b.blade(0, 0, z, length, 4, depth, CAST if v==4 else IRON, 0,
                south=[a*length for a in '4332'])
    # Cut the rail ends plumb for a butt join. The distance between layers
    # perpendicular to the slope stays identical to the stock track section.
    for q in faces[first:]:
        for p in q['corners']:
            x, y, z = p
            p[0], p[1] = c*x, h+s*x+(y-4)/c
    assert isclose(s*(length/2)-s*(-length/2), lift)

    stations = [ties[0], ties[-1]]
    if v in (2, 3, 4, 6):
        stations.insert(1, ties[count//2])
    if v == 7:
        stations = ties[::3]
        if stations[-1] != ties[-1]:
            stations.append(ties[-1])
    for station in stations:
        x = c*station
        seat = h+grade*x+(bottom-4)/c
        pier(b, x, seat, grade, v)
