"""Sectional curves with concentric rails and concrete ties fanning out.
Minitrix unballasted 30 degree track with concrete sleepers
https://www.gaugemasterretail.com/minitrix-14510-curved-track-r2a-261-point-8mm-30-degree-concrete-sleeper.html
Roco opposing curves for the return from a turnout
https://www.roco.cc/documents/uploads/downloads/Kataloge/20230928_ROCO_TT_catalog.pdf#page=40
"""
from math import cos, degrees, dist, radians, sin, tan
from materials import ALLOY, IRON
from railway.track import CAST, HEAD

BASE = 'loose'
EYE = (29, 120, 100)
NAMES = ('30 degrees', '45 degrees', '60 degrees', 'Quarter turn',
         'Wide bend', 'Tight bend', 'Eased entry', 'S bend')

# Each section specifies the number of 12 px pitches and total deflection.
SECTIONS = (((6, 30),), ((7, 45),), ((8, 60),), ((9, 90),),
            ((10, -45),), ((6, -60),), ((3, 0), (3, 15), (4, 45)),
            ((5, 45), (5, -45)))


def sleeper(b, x, z, angle=0, clearance=0):
    # Same rectangular tie and four clips as railway.track's selected A.
    end = '544443 433332 333322 222221'
    b.blade(x, 4, z, 6, 4, 52, CAST, angle, up=['444433']+['554443']*50+['444433'],
            south=end, north=end)
    for side in (-1, 1):
        for offset in (16-clearance, 23+clearance):
            dx = -side*offset*sin(radians(angle))
            dz = side*offset*cos(radians(angle))
            b.blade(x+dx, 8, z+dz, 2, 1, 2, IRON, angle, up='43 32')


def rail(b, z, length, start=0):
    """Paint the selected 5/1/3 px section locally before fitting either route."""
    def band(i, row):
        k = (start+i+(13 if z > 0 else -13)+2*row) % 72
        return str(5-row+int(7 <= k < 15 or 40 <= k < 45)-int(52 <= k < 62))
    b.blade(0, 8, z, length, 1, 5, IRON, 0, up=[a*length for a in '43323'],
            south='1'*length, north='2'*length)
    b.blade(0, 9, z, length, 3, 1, IRON, 0, south=[a*length for a in '232'],
            north=[a*length for a in '232'], east='3 2 1')
    b.blade(0, 12, z, length, 2, 3, ALLOY, 0, east='543 322',
            up=[''.join(band(i,j) for i in range(length)) for j in range(3)],
            south=['3'*length, '2'*length], north=['4'*length, '2'*length])


def route(sections):
    # Two radial cuts per pitch. Odd cuts pass through the tie centres.
    a = -radians(sum(turn for count, turn in sections))/2
    x = z = 0
    points = [(x, z, a)]
    for count, turn in sections:
        d = radians(turn)/(2*count)
        if d:
            # Even the short, inside ends of adjacent sleepers must clear.
            assert (6/abs(d)-26)*tan(abs(d)) > 3
        chord = 12*sin(d/2)/d if d else 6
        for _ in range(2*count):
            x += chord*cos(a+d/2)
            z += chord*sin(a+d/2)
            a += d
            points.append((x, z, a))
    return [(u-x/2, v-z/2, angle) for u,v,angle in points]


def radial(frame, offset):
    x, z, a = frame
    return x-offset*sin(a), z+offset*cos(a)


def draw(b, v, scale=1):
    frames = route([(n*scale, turn) for n,turn in SECTIONS[v]])
    for x,z,a in frames[1::2]:
        # Allow for the small angle of the chord under each clip.
        sleeper(b, x, z, degrees(a), clearance=.125)
    for f in frames:
        assert abs(dist(radial(f, -HEAD), radial(f, HEAD))-39) < 1e-8
    for offset in (-HEAD, HEAD):
        start = 0
        for i,(left,right) in enumerate(zip(frames, frames[1:])):
            length = round(dist(radial(left,offset), radial(right,offset)))
            faces = b.data['quads']
            first = len(faces)
            rail(b, offset, length, start)
            start += length
            # Miter each face onto the very same radial cut as its neighbour.
            # Only the two free ends of the complete rail need end caps.
            segment = faces[first:]
            del faces[first:]
            for face in segment:
                vertices = face['corners']
                if all(x < 0 for x,y,z in vertices) and i:
                    continue
                if all(x > 0 for x,y,z in vertices) and i < len(frames)-2:
                    continue
                for p in vertices:
                    p[0],p[2] = radial(left if p[0] < 0 else right, p[2])
                faces.append(face)
