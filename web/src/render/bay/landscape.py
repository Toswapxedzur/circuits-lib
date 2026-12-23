"""Cylindrical pixel-art relief. Positive x is right of the opening view."""
from math import sin, cos, tau
from pathlib import Path

W,H=2048,96
# RGBA stores depth, slope direction, material and a winter snow mask.
pixels=bytearray(W*H*4)
def put(x,y,depth,face=0,material=0,snow=False):
    assert 0<=y<H
    k=(y*W+x%W)*4
    pixels[k:k+4]=bytes((depth,128+face,material,255 if snow else 0))

def ridge(points,depth,material=0):
    # Consecutive points follow the skyline. Each high point has one
    # crease that slopes down into the mountain, away from the summit.
    for i,((x0,h0),(x1,h1)) in enumerate(zip(points,points[1:])):
        assert x1>x0
        peak,top=(x0,h0) if h0>h1 else (x1,h1)
        for x in range(x0,x1):
            h=round(h0+(h1-h0)*(x-x0)/(x1-x0))
            cap=34+round(2*sin(.33*x)+3*cos(.125*x)+1.5*sin(.82*x))
            for y in range(h):
                face=1 if x>=peak+round((top-y)*(.4 if peak%3 else -.35)) else -1
                if h0==h1:face=0
                put(x,y,depth,face*85,material,y>=cap and depth<=115)

def pine(x,base,h):
    for j in range(h):
        radius=round(.37*(h-1-j))
        if h>=7 and j in (h//3,2*h//3):radius=max(1,radius-1)
        for u in range(-radius,radius+1):
            put(x+u,base+j,222,40 if u>0 else -30,80,j>=h-3)

# The far crest is continuous, even across the meridian behind the camera.
ridge([(-1024,46),(-984,34),(-933,52),(-882,18),(-803,62),(-755,31),(-686,50),
       (-637,29),(-569,60),(-532,35),(-511,43),(-461,16),(-390,56),(-361,32),
       (-329,44),(-299,30),(-255,57),(-212,23),(-161,47),(-119,22),(-85,28),
       (-51,19),(-26,34),(-16,39),(-2,30),(8,26),(27,34),(47,47),(57,37),(76,25),(106,16),(159,54),(185,36),
       (222,58),(268,24),(324,51),(365,25),(406,39),(470,16),(543,51),
       (560,42),(583,55),(644,17),(712,50),(755,22),(805,40),(890,19),
       (938,44),(954,35),(988,64),(1024,46)],62)

# Taller near ranges. The east is broken into spires, the west into bluffs.
ridge([(-1024,31),(-989,50),(-944,16),(-915,28),(-867,13),(-846,28),(-809,18),
       (-766,47),(-735,21),(-714,32),(-681,9),(-640,22),(-613,15),(-592,33),
       (-559,28),(-531,42),(-478,11),(-446,16),(-409,8),(-368,28),(-324,13),
       (-269,33),(-225,13),(-192,31),(-180,26),(-167,41),(-161,39),(-148,54),(-137,39),(-131,37),(-111,14),(-83,21),
       (-65,14),(-33,29),(-10,19),(1,22),(30,11),(58,22),(98,12),(127,33),
       (143,29),(153,45),(158,47),(165,59),(178,45),(190,48),(236,17),(270,26),(310,8),
       (347,33),(384,14),(410,31),(438,9),(454,12),(491,7),(513,31),
       (539,16),(551,24),(581,9),(620,36),(662,12),(688,21),(740,7),
       (783,24),(811,11),(858,31),(893,19),(913,25),(931,20),(973,42),
       (992,24),(1017,34),(1024,31)],111)

# Receding headlands frame a pale band of distant foothills.
for x in range(W):
    a=tau*x/W
    h=round(7+3*cos(17*a)+2*sin(38*a)+2*cos(7*a))
    for y in range(h):put(x,y,141,0,40)
ridge([(-237,0),(-179,21),(-160,14),(-143,17),(-113,6),(-96,9),(-68,0)],165,40)
ridge([(35,0),(69,12),(89,9),(128,19),(140,16),(188,29),(216,0)],165,40)
# Forested shoreline.
for left,width,high in [(-198,84,7),(86,97,9),(245,116,12),(476,128,10),
                        (852,119,14),(-836,137,13),(-324,91,11),(-571,64,5)]:
    for i in range(width):
        h=round((high+1.7*sin(i*.18))*sin(i*3.141593/width))
        for y in range(h):put(left+i,y,207,0,80)
        if h>=3 and i%4==0:
            size=round(6+3*sin(.165*i+left)+2*cos(.53*i))
            if size>=4:pine(left+i,h-2,size)
# Narrow coastal stacks with shelves at their feet.
for x,w,h in [(363,25,38),(388,17,24),(419,13,15),(559,34,44),
              (593,23,32),(642,11,17),(667,26,22),(-931,25,38),(-895,16,18)]:
    ridge([(x-8,0),(x,8),(x+3,h-5),(x+max(4,w//3),h),(x+w-4,h-2),(x+w,5),(x+w+10,0)],183,120)
# Small waterfall on a split cliff.
ridge([(-702,0),(-662,28),(-637,26),(-636,4),(-616,0)],184,120)
ridge([(-549,0),(-514,20),(-489,22),(-480,35),(-451,34),(-440,29),
       (-426,30),(-424,11),(-396,0)],185,120)
for x in range(-466,-459):
    for y in range(34):put(x,y,195,-64 if x in (-466,-462) else 48,160)
for x in range(-472,-453):
    for y in range(round(3*sin((x+472)*.165))):put(x,y,210,56,160)
for x in (-479,-474,-450,-445):pine(x,32,6+x%4)
# Sea arch on the far shore. The opening reveals the foothills behind.
for i in range(85):
    x=705+i
    h=round(min(32+i*.09, i*1.7,(85-i)*1.4)+2*sin(i*.18))
    bottom=round(20*max(0,1-((i-43)/20)**2)**.5)
    for y in range(bottom,h):put(x,y,197,68 if i<14+y//2 or i>65 else -68,120)
crest=[max(y for y in range(H) if pixels[(y*W+x)*4])+1 for x in range(W)]
assert all(pixels[x*4] for x in range(W)) and min(crest)>=12
assert abs(crest[0]-crest[-1])<=1 and abs(crest[1024]-crest[1023])<=1
print(f'All {W} bearings covered, skyline {min(crest)} to {max(crest)} pixels high.')

# Web port of CircuitsLib Design f0b8c6c. Run python3 landscape.py to regenerate.
# Keep RGB opaque so browser alpha premultiplication cannot erase the slopes.
# Materials are multiples of 40, leaving the low bit free for the snow mask.
import struct
import zlib

def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

rows = bytearray()
for y in range(H):
    rows.append(0)  # PNG filter None. The first row is the waterline.
    for x in range(W):
        k = (y*W+x)*4
        depth, slope, material, snow = pixels[k:k+4]
        assert material % 2 == 0
        rows.extend((depth, slope, material + (snow & 1)))
header = struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)
png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')
Path(__file__).with_name('relief.png').write_bytes(png)
