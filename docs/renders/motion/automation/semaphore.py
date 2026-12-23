"""Pivoted blades on a mechanical strip. Square stop arms have a white band.
The notched distant arm carries a black chevron. The two clear positions
illustrate the upper and lower quadrants. H faces right with an outlined end.
https://www.railway-technical.org/sig-uktypes.shtml
https://modelrailwayengineer.com/library/signalling-basics-semaphore-signals/
https://en.wikipedia.org/wiki/Railway_semaphore_signal
"""
from math import cos, radians, sin
from materials import ALLOY, CHALK, IRON, RUBBER

BASE = 'orange'
EYE = (36, 38, 100)
NAMES = ('Stop', 'Upper arm', 'Lower arm', 'Fishtail',
         'Home and distant', 'Short arm', 'Spectacle', 'Disc end')


def swing(b, first, x, y, degrees):
    # The pivot, blade and painted band turn as one rigid assembly.
    a = radians(degrees)
    def rotate(u, v, z):
        return [x+(u-x)*cos(a)-(v-y)*sin(a), y+(u-x)*sin(a)+(v-y)*cos(a), z]
    faces = dict(east=[1,3,7,5], west=[4,6,2,0], up=[6,7,3,2],
                 down=[0,1,5,4], south=[4,5,7,6], north=[1,0,2,3])
    for block in b.data['elements'][first:]:
        points = [rotate(*(block['to' if i>>j&1 else 'from'][j] for j in range(3)))
                  for i in range(8)]
        for face, sprite in block['faces'].items():
            b.quad([points[i] for i in faces[face]], sprite)
    del b.data['elements'][first:]


def arm(b, x, y, kind, length=16, angle=0):
    first = len(b.data['elements'])
    b.box(x, y-3, 3, 6, 6, 2, RUBBER)
    b.box(x, y-1, 4.5, 2, 2, 1, ALLOY)
    # Paint directly onto each face so the stripe stays flush.
    white = {'w':'F7FAFD', 's':'CFDAE4'}
    if kind == 'distant':
        for j, inset in enumerate((0,1,2,2,1,0)):
            width = length-inset
            tone = '5' if j == 0 else '2' if j == 5 else '4'
            stripe = tone*3+'kkk'+tone*(width-6)
            b.box(x-3-width/2, y+2-j, 3, width, 1, 2, 'gold',
                  south=([stripe], {'k':'1A2434'}), east=[tone*2], west=[tone*2])
    elif kind == 'disc':
        b.box(x+3+length/2, y-2, 3, length, 4, 2, 'red',
              south=(['4'*length, 'w'*length, 's'*length, '2'*length], white))
        end = x+length+6
        b.box(end, y-3, 3, 6, 6, 2, 'red',
              south=(['444444','4wwww3','4wwww3','3wwww3','3ssss3','222222'], white))
        for side in (-1, 1):
            b.box(end, y+side*3.5-.5, 3, 4, 1, 2, 'red')
    elif kind == 'paddle':
        b.box(x-3-length/2, y-2, 3, length, 4, 2, 'red',
              south=(['4'*length, 'w'*length, 'w'*length, '2'*length], white))
        b.box(x-6-length, y-4, 3, 6, 8, 2, 'red',
              south=(['444443','4wwww3','4wwww3','4wwww3','4ssss3','4ssss3','4ssss3','222222'], white))
    elif kind == 'short':
        b.box(x-3-length/2, y-2, 3, length, 4, 2, 'red',
              south=(['4'*length, 'w'*length, 'w'*length, '2'*length], white))
    else:
        rows = [tone*4+band*4+tone*(length-8)
                for tone, band in zip('433332','wwwwws')]
        b.box(x-3-length/2, y-3, 3, length, 6, 2, 'red', south=(rows, white))
        if kind == 'spectacle':
            b.box(x+6, y-6, 3, 6, 10, 2, RUBBER)
            for dy, colour in ((0,'red'),(-4,'green')):
                b.box(x+6, y+dy-1.5, 4.5, 3, 3, 1, colour,
                      south=['654','544','432'])
    if angle:
        swing(b, first, x, y, angle)


def draw(b, v):
    x = -6 if v == 7 else 5
    y = (27, 24, 29, 27, 31, 20, 28, 27)[v]
    b.box(x, 4, 0, 8, 3, 8, IRON)
    b.box(x, 7, 0, 4, y-2, 4, CHALK, south=['5443']*(y-2))
    b.box(x, y+5, 0, 6, 2, 6, IRON)
    kind = ('stop','paddle','short','distant','stop','short','spectacle','disc')[v]
    arm(b, x, y, kind, (17,13,18,17,16,11,15,13)[v], (0,-45,45,0,0,0,0,0)[v])
    if v == 4:
        arm(b, x, 19, 'distant')
