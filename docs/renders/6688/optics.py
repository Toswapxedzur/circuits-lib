"""6688 passive optics. Each tree's ferrule fits the corresponding holder."""
from math import cos, pi, sin

PARTS = {
    'tree': ('Fiber optic tree', 'loose', 11),
    'holder': ('Tree holder', 'loose', 11),
    'guide': ('Light guide', 'loose', 11),
}

FROST = '6794AE 83AFC3 A2CDDA C4E1EE D7F0F7 E9FBFF F9FFFF'
FILAMENT = '688AA6 83ABC3 9BC3D3 B3D6E5 D0E8F1 E7F5FC F7FFFF'
POLISH = '99BECF B3DDE5 C5EBF6 E0F8FF EAFDFF F7FFFF FFFFFF'
# Clear bore, outer stop and depth of the plug.
PLUGS = [(5, 5, 7, 7, 5), (7, 3, 11, 5, 4),
         (5, 5, 9, 9, 5), (3, 3, 7, 7, 6)]


def tree(b, v):
    w, d, stop, depth, length = PLUGS[v]
    b.box(0, 4, 0, w, length, d, 'white')
    b.box(0, 4 + length, 0, stop, 2, depth, 'white')
    y = 6 + length
    if v == 0:
        # Loose straight spray from a narrow crimp.
        b.box(0, y, 0, 5, 4, 5, 'white')
        for z in range(-1, 2):
            for x in range(-2, 3):
                tx, tz = 4*x + z, 5*z - x
                height = 47 - 2*abs(x) - z*z + (x+z)%3
                fibre(b, (x,y+4,z), (2*x,26,2*z), (tx,height,tz))
    elif v == 1:
        # Wide, combed fan. Back row peaks between the tips of the front row.
        b.box(0, y, 0, 9, 2, 3, 'white')
        for z in (-1, 1):
            for x in range(-4, 5):
                end = 4*x + z
                fibre(b, (x,y+2,z), (2*x,24,z), (end,42-x*x//2+z,4*z))
    elif v == 2:
        # A radial fountain. Two tiers open out from the same ferrule.
        b.box(0, y, 0, 7, 2, 7, 'white')
        for n, r, reach, height in [(8,1,8,42), (12,3,17,30)]:
            for i in range(n):
                a = (i + .5)*2*pi/n
                def point(radius, level):
                    return (round(radius*cos(a)), level, round(radius*sin(a)))
                fibre(b, point(r,y+2), point(r+1,22), point(reach//2,height-3),
                      point(reach,height))
        fibre(b, (0,y+2,0), (0,46,0))
    else:
        # Three separately bound tufts, including a taller central one.
        for sign in (-1, 0, 1):
            x = 2*sign
            z = 1 if sign else -2
            b.box(x, y, z, 3, 3, 3, 'white')
            for dx, dz in [(-1,-1), (1,-1), (0,0), (-1,1), (1,1)]:
                tip = (sign*12+dx*4, 46-8*abs(sign)-dx*sign*2-dz*2, z*2+dz*4)
                fibre(b, (x+dx,y+3,z+dz), (sign*7+dx,28,z+dz), tip)


def fibre(b, *points):
    b.path(list(points), FILAMENT)
    x, y, z = points[-1]
    b.box(x, y, z, 1, 1, 1, POLISH, up='6', south='5')


def frame(b, y, h, w, d, hole_w, hole_d, material='white'):
    """Rectangular sleeve with an open light path all the way through."""
    side, end = (w-hole_w)//2, (d-hole_d)//2
    for s in (-1, 1):
        b.box(s*(w-side)/2, y, 0, side, h, hole_d, material)
        b.box(0, y, s*(d-end)/2, w, h, end, material)


def holder(b, v):
    w, d = PLUGS[v][:2]
    if v == 0:
        # Stepped barrel on two low right-angle clips.
        for s in (-1,1):
            b.box(s*7, 4, 0, 1, 5, 5, 'white')
            b.box(s*6.5, 9, 0, 2, 2, 5, 'white')
            b.box(s*4, 9, 0, 3, 12, 5, 'white')
            b.box(0, 9, s*4, 7, 12, 3, 'white')
            for t in (-1,1):
                b.box(4*s, 9, 3*t, 1, 12, 1, 'white')
    elif v == 1:
        # Slotted snap clamp with flexible front and rear jaws.
        frame(b, 9, 3, 19, 9, w, d)
        for s in (-1,1):
            b.box(8*s, 4, 0, 3, 5, 5, 'white')
            b.box(6*s, 4, 0, 1, 1, 5, 'white')
            b.box(5*s, 12, 0, 3, 5, 3, 'white')
            b.box(0, 12, 3*s, 9, 7, 3, 'white')
            b.box(0, 19, 2*s, 9, 1, 1, 'white')
    elif v == 2:
        # Broad four-footed retaining plate and rolled lip.
        for s in (-1,1):
            for t in (-1,1):
                b.box(7*s, 4, 4*t, 3, 4, 3, 'white')
        frame(b, 8, 2, 17, 11, w, d)
        frame(b, 10, 2, 13, 9, w, d)
        frame(b, 12, 4, 9, 9, w, d)
        frame(b, 16, 2, 11, 11, w, d)
    else:
        # Reinforced high socket. The lower aperture exposes the light source.
        for s in (-1,1):
            b.box(7*s, 4, 0, 1, 6, 7, 'white')
            b.box(5*s, 10, 0, 5, 2, 7, 'white')
            b.box(2*s, 10, 0, 1, 5, 7, 'white')
            b.box(3*s, 12, 0, 1, 3, 7, 'white')
            b.box(4*s, 12, 0, 1, 2, 3, 'white')
        frame(b, 15, 7, 7, 7, w, d)
        frame(b, 22, 1, 9, 9, w, d)


def guide(b, v):
    # Polished end faces; the central light path is uninterrupted.
    if v == 0:
        b.box(0, 4, 0, 39, 4, 5, FROST,
              up=['5'*39, '6'*16+'5'*23, '4'*39, '4'*39, '3'*39],
              south=['4'*39, '3'*39, '3'*39, '2'*39],
              east='33332 24542 23432 12221')
    elif v == 1:
        # Faceted round rod with polished shoulders.
        b.box(0, 4, 0, 41, 5, 3, FROST, up=['5'*41, '6'*41, '4'*41])
        for s in (-1,1):
            b.box(0, 5, 2*s, 41, 3, 1, FROST, south=['4'*41,'3'*41,'2'*41])
    elif v == 2:
        # Flat diffuser with transverse extraction ridges and continuous rails.
        b.box(0, 4, 0, 37, 2, 7, FROST)
        for s in (-1,1):
            b.box(0, 6, 3*s, 37, 1, 1, POLISH)
        for x in range(-16,17,4):
            b.box(x, 6, 0, 3, 1, 5, FROST, up=['543']*5)
    else:
        # Keyed input shoe steps down to a narrow fluted stem.
        b.box(-18, 4, 0, 5, 7, 7, FROST)
        b.box(-14, 5, 0, 3, 5, 5, FROST)
        b.box(4, 6, 0, 33, 3, 3, FROST)
        for s in (-1,1):
            b.box(4, 7, 2*s, 33, 1, 1, POLISH)


def draw(b, key, v):
    {'tree': tree, 'holder': holder, 'guide': guide}[key](b, v)
