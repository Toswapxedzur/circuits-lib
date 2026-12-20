"""Square snap display. One stud, socket and terminal per occupied grid point."""
from copy import deepcopy
from math import sqrt
from compose import Model, assemble, boards
from digit import CYAN, LENS
from small_digit import SEGMENTS

POINTS = ((-12,-12),(0,-12),(12,-12),(-12,0),(12,0),(-12,12),(12,12))
# Extend the BC3b corner highlights over a 33 x 33 moulding.
TOP = boards.GRID[:5] + """
922222222228822332222222222222222
992222222811122222222229922222223
333322228882222222229993332222333
222322222222222222233322222233332
222222222888222222222222233322222
222222228822222222222222222222228
992222222222222333322222222222288
399922222222233332222222222822222
233322222222222222222222288822222
222222222233322222222228822222233
222288822222222222222222222223333
222228882222222222222233322222992
222222222222229922233332222222222
882222222222229933332222222222222
288822222222222222222222222222228
222222222222222222222222222222288
222222222222222222222222222222888
992222222222222222222222222228822
399222222222222222222222222222222
333322222222222222222222222222233
223332222222222222222222222222333
222222222222222222222222222222222
822222222222222222222222222288222
882222222222222222222222222882222
""".split() + boards.GRID[5:9]


def tile(rows,palette,face):
    return assemble.sprite([[palette[c]+'FF' for c in row] for row in rows],face)


def board():
    b = Model('white','large_blank',11)
    m = b.data
    pieces = m['elements']
    m['elements'] = pieces[:3]
    m['connectors'] = []
    for key in ('collision','visual'):
        m[key]['from'][2],m[key]['to'][2] = -16.5,16.5
        m[key]['to'][1] = 7
    bottom = [list('0'+'1'*31+'0')] + [list('1'+'2'*31+'1') for _ in range(31)]
    bottom.append(bottom[0][:])
    top = [list(r) for r in TOP]
    assert len(top)==33 and all(len(row)==33 for row in top)
    # Stamp the selected B cap and A socket together, including each metal floor.
    for i,(x,z) in enumerate(POINTS):
        axis = [x//12,0,0] if x else [0,0,-1]
        m['connectors'].append(dict(at=[x,0,z],axis=axis,terminal=i,male=x>0))
        for part in deepcopy([pieces[3],*pieces[5:10]]):
            for end in ('from','to'):
                part[end][0] += x+12
                part[end][2] += z
            m['elements'].append(part)
        for j,row in enumerate(boards.SOCKET[0].split()[1:4]):
            bottom[15+z+j][15+x:18+x] = list(row[1:4].translate(str.maketrans('012','abc')))
    # Short straight silver traces, flush with the board artwork.
    for z in (0,12):
        for side in (-1,1):
            for col,c in enumerate('jki'):
                top[z+16][16+side*(8+col)] = c
    for j,c in enumerate('ikj'):
        top[6+j][16] = c
    palette = dict(boards.COLOURS['white'],i='8094B2',j='72849E',k='A5BAD2')
    palette.update(zip('abc',boards.STEEL.split()))
    for layer,end in zip(m['elements'][:3],('0','1','65')):
        layer['from'][2],layer['to'][2] = -16.5,16.5
        for f in ('east','west'):
            layer['faces'][f] = tile([c*33 for c in end],palette,f)
        for f in ('up','down'):
            art = top if f=='up' and end=='1' else bottom if f=='down' and end=='0' else ['6'*33]*33
            layer['faces'][f] = tile(art,palette,f)
    # Two straight six-pixel foils run from the shoulder studs to the lens corners.
    for side in (-1,1):
        corners = [[side*(11.25-(6*v-u)/sqrt(2)),4+1/64,-11.25+(6*v+u)/sqrt(2)]
                   for u,v in ((-.5,0),(.5,0),(.5,1),(-.5,1))]
        m['quads'].append(dict(corners=corners,w=1,h=6,sprite=tile('ikkijj',palette,'quad')))
    return b


def face(n):
    ink = dict(zip('0123456',LENS.split()))
    ink.update(zip('rhp',CYAN.split()))
    ink.update(zip('dmt','303543 383E4D 424958'.split()))
    rows = [list('32'+'1'*11+'10') for _ in range(23)]
    rows[0] = list('443333333322222')
    rows[1] = list('322222211111110')
    rows[-1] = list('000000000000000')
    rows[-2] = list('211111111111100')
    for y in range(5,23):
        rows[y][0] = '2' if y<15 else '1'
        rows[y][1] = '1'
    def segment(name,x,y,pattern):
        for j,line in enumerate(pattern.split()):
            if name not in SEGMENTS[n]:
                line = line.translate(str.maketrans('rhp','dmt'))
            for k,c in enumerate(line):
                if c!='.':
                    assert rows[y+j][x+k]=='1'
                    rows[y+j][x+k] = c
    segment('a',4,2,'hhppphh rhhhhhr')
    segment('g',4,10,'.rrrrr. hhppphh .rrrrr.')
    segment('d',4,19,'hhppphh rhhhhhr')
    for name,x,y in (('f',2,4),('b',11,4),('e',2,12),('c',11,12)):
        segment(name,x,y,'hr hh ph ph hh hh hr')
    return tile(rows,ink,'up')


def generate():
    b = board()
    m = b.data
    ink = dict(zip('0123456',LENS.split()))
    edges = {'south':'443333333333332 332222222222221 222222222211111',
             'north':'3'*15+' '+'2'*15+' '+'1'*15,
             'west':'4'*23+' '+'3'*23+' '+'2'*23,
             'east':'3'*23+' '+'2'*23+' '+'1'*23, 'down':('0'*15+' ')*23}
    sides = {f:tile(rows.split(),ink,f) for f,rows in edges.items()}
    m['elements'].append({'from':[-7.5,4,-7.5],'to':[7.5,7,15.5],
                          'faces':sides,'tint':False,'translucent':False})
    for x,z in POINTS:
        assert max(abs(x)-7.5,-7.5-z,z-15.5)-1.5>=3
    assert len(set(POINTS))==7 and (0,12) not in POINTS and (0,0) not in POINTS
    faces = [face(n) for n in range(11)]
    assert len(set(faces))==11
    for n,sprite in enumerate(faces):
        m['id'] = f'large_{n}'
        sides['up'] = sprite
        b.write()
