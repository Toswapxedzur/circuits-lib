"""Second pass. All coordinates use the original 6688 grid."""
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
    # A's axial end contacts around a short cutaway of B's roller track.
    for s in (-1,1):
        b.box(s*8,4,-3,1,4,1,'steel')
        b.box(s*6.5,7,-3,2,1,1,'steel')
        b.box(s*5,5,-3,1,5,5,'steel')
        b.box(s*4,5,-3,1,5,5,'iron')
        b.box(s*3,6,-3,1,1,3,'gold')
        b.box(0,6,-3+s*2,7,4,1,'black')
    b.box(0,5,-3,7,1,5,'black')
    b.box(0,4,-3,3,1,3,'copper')
    b.box(-1,6,-3,1,1,1,'steel')
    b.box(-1,7,-3,3,2,3,'steel',up='665 554 432')
    b.box(-1,9,-3,1,1,1,'white')
    b.box(0,10,-3,7,0,3,'glass',up='6554444 4333333 4333332')


def microphone(b):
    # C's capsule pitched up by atan(3/4). D's 3 by 3 pattern has real holes.
    for sign in (-1,1):
        b.print_on_board(sign*6,0,['s'*9],{'s':'CE2826'})
    b.print_on_board(8,2,transducers.CROSS,{'s':'CE2826'})
    first = len(b.data['quads'])
    def piece(x,y,z,w,h,d,mat,**faces):
        b.blade(x,y,z,w,h,d,mat,0,**faces)
    piece(0,4,0,7,7,5,'steel',up='6665554 5555443 5544443 5444443 4444332')
    piece(0,4,3,7,7,1,'black',south='3333332 2212121 2111111 2111111 2111111 2111111 1111110')
    for y in (4,6,8,10):
        piece(0,y,4,7,1,1,'steel',south={10:'6665554',8:'5554443',6:'5444443',4:'4433332'}[y])
    for x in (-3,-1,1,3):
        for y in (5,7,9):
            piece(x,y,4,1,1,1,'steel',south='5' if x<0 else '4')
    def pitch(x,y,z):
        h,d = y-4,z+2.5
        return [x,4+.8*h+.6*d,-1.5-.6*h+.8*d]
    for face in b.data['quads'][first:]:
        # Adjacent faces share points in the original box.
        face['corners'] = [pitch(*point) for point in face['corners']]
        assert min(point[1] for point in face['corners'])>=4
    # Concealed wedge under the cartridge. No side uprights or pivot hardware.
    b.box(0,4,2.5,5,3,0,'white',south='44333 33332 22221')
    for x in (-2.5,2.5):
        a,c,d = [x,4,-1.5],[x,4,2.5],[x,7,2.5]
        b.quad([c,d,d,a],assemble.sprite([['A9B8CCFF']*3]*4,'quad'))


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
    if v<2:
        import flush
        flush.draw(b,v)
        return
    # Two alternative dark packages under the printed coil. The black dots
    # flank the switch, with all of the white symbol work on the board.
    ink = dict(w='F4FAEF',p='BAE7D0',k='162126',s='435058')
    b.print_on_board(-7,0,[
        '..www..','.w.....','w..ww..','w.wwwww','w..ww..','.w.....','..www..'
    ],ink)
    b.print_on_board(-10,0,['w'],ink)
    b.print_on_board(8,0,['wwwww'],ink)
    if v==2:
        b.print_on_board(1,-1,['.pp.pp.pp.','w..w..w..w','.ww.ww.ww.'],ink)
        for x in (-4,5):
            b.print_on_board(x,2,['k'],ink)
        b.box(.5,4,2,6,2,3,'black',up='554443 332222 222211',south='332221 111110')
        b.box(-3,4,2,1,2,3,'iron',up='5 4 3')
    else:
        b.print_on_board(1,-1,['.ww.ww.ww.','w..w..w..w','.pp.pp.pp.'],ink)
        for x in (-5,6):
            b.print_on_board(x,2,['sk','kk'],ink)
        b.box(.5,4,2,8,1,3,'iron',up='43333332 21111111 21111111')
        b.box(.5,5,2,8,1,1,'black',up='54443332',south='21111111')
