"""Offline fit studies for a post-mounted, captive journal. See carrier.md."""
from copy import deepcopy
from math import cos, sin, pi, sqrt

N = 24
R, BORE = 3.75, 3.825  # journal and stationary liner circumradii
END_PLAY = .125
FACE = 8.5


def empty():
    return dict(elements=[], quads=[], connectors=[], movables=[])


def place(out, part, x=0, y=0, z=0, reverse=False):
    """A half-turn around Y presents the same shoulder to the other end."""
    def point(p):
        sign = -1 if reverse else 1
        return [x + sign*p[0], y + p[1], z + sign*p[2]]

    for e in deepcopy(part['elements']):
        edges = list(zip(point(e['from']), point(e['to'])))
        e['from'], e['to'] = [[f(v) for v in edges] for f in (min, max)]
        if reverse:
            faces = e['faces']
            for a,b in (('east','west'), ('north','south')):
                faces[a],faces[b] = faces[b],faces[a]
        out['elements'].append(e)
    for q in part.get('quads', []):
        out['quads'].append(dict(q, corners=list(map(point, q['corners']))))


def finish(part, key):
    points = [p for q in part['quads'] for p in q['corners']]
    points += [e[k] for e in part['elements'] for k in ('from','to')]
    bounds = {name:[f(axis) for axis in zip(*points)]
              for name, f in [('from',min), ('to',max)]}
    bounds.update(friction=.9, restitution=0)
    part.update(visual=bounds, collision=deepcopy(bounds), id='view_'+key)


def insert(out, rear, front, moving):
    """Closed annular mesh, square outside the liner and inside the rotor."""
    # Single-texel steel and iron from the existing rail wheel atlas.
    light, dark = ('a1387','a1381') if moving else ('a1410','a1400')

    def vertex(i, outer, end):
        x, y = cos(i*2*pi/N), sin(i*2*pi/N)
        radius = R if moving else BORE
        if outer != moving:
            radius = (2 if moving else 5) / max(abs(x),abs(y))
        return [round(radius*x,7),round(20+radius*y,7),front if end else rear]

    def quad(sprite, *points):
        out['quads'].append(dict(sprite=sprite, w=1, h=1, corners=list(points)))

    for i in range(N):
        a,b,c,d = [vertex(j, True, f) for j,f in
                   [(i,0),(i+1,0),(i+1,1),(i,1)]]
        e,f,g,h = [vertex(j, False, front) for j,front in
                   [(i,0),(i+1,0),(i+1,1),(i,1)]]
        tone = light if i < N//2 else dark
        quad(tone, a,b,c,d)
        quad(dark, h,g,f,e)
        quad(tone, d,c,g,h)
        quad(tone, b,a,e,f)


def sleeve(models, depth, face):
    rotor = empty()
    lip = depth/2 + END_PLAY
    insert(rotor, -lip, lip, True)
    # A round nose fits inside even the 12 px pulley's 8 px inner flats.
    assert face > lip+1
    insert(rotor, lip+1, face, True)
    for lo, hi in [(-lip-1,-lip), (lip,lip+1)]:
        for e in deepcopy(models['gear']['elements'][:4]):
            e['from'][2],e['to'][2] = lo,hi
            rotor['elements'].append(e)
    return rotor


def carrier(models, post, face=FACE):
    seat = empty()
    # Keep C's cap, bolts, feet and casting. Replace only the shaft guide.
    place(seat, dict(elements=models['bearing']['elements'][19:]), y=4)
    place(seat, dict(elements=models['frame1']['elements'][17:23]), y=-6)
    if post:
        place(seat, models['frame0'], y=-20)
    insert(seat, -4.5, 4.5, False)
    place(seat, sleeve(models,9,face))
    return seat


def check_bore(part, start=-float('inf'), stop=float('inf'), half=2):
    """Sweep a square shaft in Z. Quads may be oblique, so test edge normals too."""
    for e in part['elements']:
        a,b,c = e['from']
        x,y,z = e['to']
        assert z <= start or c >= stop or max(a,-x,b-20,20-y) >= half, e
    for q in part['quads']:
        pts = [(x,y-20) for x,y,z in q['corners']]
        axes = [(1,0),(0,1)]
        axes += [(b-y,x-a) for (a,b),(x,y) in zip(pts,pts[1:]+pts[:1])]
        assert any(min(u*x+v*y for x,y in pts) >= half*(abs(u)+abs(v))-1e-6
                   for a,b in axes if abs(a)+abs(b)>1e-6
                   for u,v in [(a,b),(-a,-b)]), q


def check_nose(part):
    """Any rim behind the fastening face must clear the round nose."""
    axes = [(cos(i*pi/4),sin(i*pi/4)) for i in range(8)]
    assert part['elements'][0]['from'][2] == -2.5
    assert part['visual']['from'][2]+FACE+2.5 > 4.5+END_PLAY+1
    for e in part['elements']:
        a,b,c = e['from']
        x,y,z = e['to']
        assert c >= -2.5 or max(a,-x,b-20,20-y) > R
    for q in part['quads']:
        if min(p[2] for p in q['corners']) < -2.5:
            assert any(min(u*x+v*(y-20) for x,y,z in q['corners']) > R
                       for u,v in axes)


def bogie(models):
    frame = empty()
    # Keep the side rails and kingpin seat. Replace all four plain windows.
    place(frame, dict(elements=models['21']['elements'][16:]))
    plug = deepcopy(models['frame0']['elements'][0])
    plug['from'][1] = 23
    plug['to'][1] = 24
    frame['elements'].append(plug)
    place(frame, models['frame0'], y=20)
    end = empty()
    insert(end, -3, 3, False)
    place(end, sleeve(models,6,6))
    for key in ('rail','hub'):
        place(end, models[key], z=8.5)
    check_bore(end)
    assert 14/cos(pi/8) < 18  # Adjacent rail flange sweeps.
    assert 19.5-4.5 > 14  # Inboard flange clears the side rail.
    for x in (-18,18):
        for s in (-1,1):
            place(frame, end, x=x, z=s*11, reverse=s<0)
    return frame


def apply(models, register):
    def add(name, title, part, notes):
        key = 'support_'+name
        for i,e in enumerate(part['elements']):
            for f in part['elements'][:i]:
                assert any(a >= d or c >= b for a,b,c,d in
                           zip(e['from'],e['to'],f['from'],f['to'])), (key,e,f)
        finish(part, key)
        models[key] = part
        register(key, title, [], notes)

    assert 2*sqrt(2) < R*cos(pi/N) < R < BORE*cos(pi/N) < BORE < 4
    unit = carrier(models, False)
    check_bore(unit)
    add('carrier', 'Pillar bearing', unit,
        'Split cap C with captive journal. Seat a 6 × 6 post from below.')
    # Root position of every shaft accessory is (0,20,0) in its own drawing.
    # Use the actual rear socket plane, independent of rim and flange thickness.
    family = [
        ('hub','hub','Wheel hub'), ('road','road','Road wheel'),
        ('rail','rail','Train wheel'), ('gear','gear1','Gear'),
        ('pulley','pulley','Pulley'), ('flywheel','shaft1','Flywheel'),
        ('crank','crank','Crank arm'), ('worm','2','Worm screw'),
        ('coupling','shaft0','Shaft coupling'), ('universal','6','Universal joint'),
        ('adapter','18','Motor adapter')]
    for name,src,title in family:
        if name in ('gear','pulley'):
            for suffix in ('1','2','','4','5'):
                other = models[name+suffix]
                check_bore(other)
                check_nose(other)
        elif name in ('flywheel','crank','road','rail','hub'):
            check_nose(models[src])
        # Match both end posts to the 48 px span of four stud pitches.
        face = {'2':8, '6':9}.get(src, FACE)
        part = carrier(models, True, face)
        center = face + {'2':16, 'shaft0':10, '6':15, '18':7}.get(src,2.5)
        place(part, models[src], z=center, reverse=src=='18')
        if name in ('road','rail'):
            place(part, models['hub'], z=center)
        if src in ('2','6'):
            assert 2*center == 48
            place(part, carrier(models,True,face), z=2*center, reverse=True)
        if src=='6':
            check_bore(part, stop=center-9)
            check_bore(part, start=center+9)
        else:
            check_bore(part, stop=center if src=='18' else float('inf'))
            if src=='18':
                check_bore(part, start=center, half=1)
        add(name, title+' on pillar', part,
            'Shaft removed. The journal retains the rotor on the post.')
    add('bogie', 'Bogie with four wheels', bogie(models),
        'Four captive hubs at 39 px gauge. The upper post carries the frame.')
