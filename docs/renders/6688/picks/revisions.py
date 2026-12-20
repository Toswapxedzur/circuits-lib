"""Selected parts. All coordinates use the original 6688 grid."""
import json
from pathlib import Path

from model import Part, assemble, cap, translated
import bridges
import drive
import transducers


def spotlight(b):
    # B, one more pixel on each side of both square faces. Keep the two vents.
    drive.yoke(b,5,15)
    b.box(0,10,-1,11,11,11,'green',up='''
        55555544444 54444444443 54111111443 54444444443 54444444443
        54111111443 54444444443 54444444443 44444444443 44444444333 44444433333''')
    b.box(0,10,5,11,11,1,'black')
    b.box(0,11,6,9,9,1,drive.OPTIC,south='''
        122333221 235555432 356654443 356555543 345666543
        345666543 234555432 223444322 112222211''')
    for y in (10,20):
        b.box(0,y,7,11,1,3,'green')
    for x in (-5,5):
        b.box(x,11,7.5,1,9,4,'green')


def tilt(b):
    # Keep the end ferrules, solid return and proportions of the A/B hybrid.
    for s in (-1,1):
        b.box(s*8,4,-3,1,4,1,'steel')
        b.box(s*6.5,7,-3,2,1,1,'steel')
        b.box(s*5,5,-3,1,5,5,'steel')
        b.box(s*4,5,-3,1,5,5,'iron')
    b.box(0,4,-3,3,1,3,'copper')
    b.box(0,5,-3,7,5,5,'black',
          up='5555444 4444443 4444433 3333332 3332222',
          south='3333332 3322222 2222221 2222221 1111110')


def microphone(b):
    # The 7 × 7 cartridge sits directly on the strip. Its open grille faces +Y.
    for sign in (-1,1):
        b.print_on_board(sign*6,0,['s'*9],{'s':'CE2826'})
    b.print_on_board(8,2,transducers.CROSS,{'s':'CE2826'})
    b.box(0,4,0,7,5,7,'steel',south='4555443 4554433 4544333 4443332 3332222',
          east='3333322 3333222 3332222 3322222 2222111')
    b.box(0,9,0,7,1,7,'black',up='2222222 1111111 1111111 1111111 1111111 1111111 1111111')
    liner = (['kkkkkkk'],{'k':'111B2D'})
    for z,row in zip((-3,-1,1,3),('6665554','5554443','5444443','4433332')):
        inside = {}
        if z<3:
            inside['south'] = liner
        if z>-3:
            inside['north'] = liner
        b.box(0,10,z,7,1,1,'steel',up=row,**inside)
    for x in (-3,-1,1,3):
        for z in (-2,0,2):
            inside = {f:(['k'],{'k':'111B2D'}) for f in ('east','west')
                      if not (f=='east' and x==3 or f=='west' and x==-3)}
            b.box(x,10,z,1,1,1,'steel',up='5' if x<0 else '4',**inside)


def stock(name):
    source = json.loads(Path('display/src/main/resources/models/parts',name+'.json').read_text())
    assemble.draw(name,0,source,cap)
    return json.loads((assemble.ART/('A_'+name+'.json')).read_text())


def wire(b):
    # Remove one 12-unit pitch from wire 2. No separate one-snap finish.
    source = stock('wire_2')
    boxes = source['elements']
    b.data['elements'] = boxes[:3]+[translated(e,6,0,0) for e in [boxes[3],*boxes[5:10]]]
    for block in boxes[:3]:
        block['from'][0],block['to'][0] = -4.5,4.5
        for f,sprite in block['faces'].items():
            if f in ('east','west'):
                continue
            grid = next(r for r,k in assemble.SPRITES.items() if k==sprite)
            pixels = [[r[i:i+8] for i in range(0,len(r),8)] for r in grid]
            rows = [row[:3]+row[-6:] for row in pixels]
            if block is boxes[1] and f=='up':
                # Join end caps directly, without the trace between successive posts.
                colours = [c+'FF' for c in bridges.COLOURS.split()]
                rows = [[colours[int(t)] for t in line.split()[0]+line.split()[-1]]
                        for line in bridges.FACES[0].strip().splitlines()[:9]][::-1]
            if block is boxes[0] and f=='down':
                rows = [row[:8]+row[-1:] for row in pixels]
            block['faces'][f] = assemble.sprite(rows,'quad')
    b.data['connectors'] = [source['connectors'][0]]
    b.data['connectors'][0]['at'][0] = 0


def button(b):
    stock('button')
    key = b.data['id']
    b.data = stock('press')
    b.data['id'] = key


def vibration(b,v):
    # Each axial body spans x ±5.5. Move it two pixels toward the front
    # so the crescent and winding remain visible above it.
    ink = {'w':'F8FAEF','c':'C7EACA','k':'182436'}
    b.print_on_board(-7.5,-1,['..www.', '.w....','w..w..','w.wwww','w..w..','.w....','..ww..'],ink)
    b.print_on_board(0,-2,['.cc.cc.cc..','c..c..c..c.','w.cc.cc..ww'],ink)
    if v==0:
        b.print_on_board(8,0,['wwwww'],ink)
        b.print_on_board(5,0,['w'],ink)
    else:
        b.print_on_board(8,-1,['wwwww'],ink)
    for sign in (-1,1):
        b.print_on_board(sign*8,2,['k'],ink)
    if v==0:
        b.print_on_board(8,-3,['c.ccc','c.c.c','c.ccc'],ink)
    start = len(b.data['elements'])
    if v==0:
        b.box(0,4,2,11,3,3,'black',up='55554444443 34444433332 33333332222',
              south='33333333222 22222222221 11111111110')
    elif v==1:
        b.box(0,4,2,9,3,3,'black',up='455555443 344444332 233333222',
              south='344443332 233332222 111111110')
        for side in (-1,1):
            b.box(5*side,4,2,1,3,3,'steel',up='6 5 3',south='4 3 2')
    elif v==2:
        b.box(0,4,2,7,3,3,'black',up='5555443 4443332 3332222',south='3333332 2222221 1111110')
        for side in (-1,1):
            b.box(4*side,4,2,1,3,3,'iron',up='5 4 3',south='3 2 1')
            b.box(5*side,4,2,1,3,3,'black',up='4 3 2',south='2 1 0')
    else:
        b.box(0,4,2,11,3,3,'black',up='45555555443 33344443332 22233332221',
              south='33344333222 22233222221 11122111110')
    body = b.data['elements'][start:]
    assert sum(e['to'][0]-e['from'][0] for e in body)==11
    assert all(e['from'][1:]==[4,.5] and e['to'][1:]==[7,3.5] for e in body)
    if v==3:
        for sign in (-1,1):
            b.box(6.5*sign,6,2,2,0,1,'steel')
            b.box(7.5*sign,4,2,0,2,1,'steel')
    else:
        # Reuse the actual three-texel ribbons and shading of the stock resistor.
        for lead in stock('resistor')['quads']:
            for point in lead['corners']:
                point[2]+=2
            b.data['quads'].append(lead)
