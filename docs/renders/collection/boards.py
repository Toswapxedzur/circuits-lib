"""BC3b plastic, extended by hand for deep boards. A–D are interchangeable steel finishes."""
from pathlib import Path

BASE = Path(__file__).resolve().parents[1] / "base"
GRID = (BASE / "BC3b.txt").read_text().splitlines()
SHELL = (BASE / "shell.txt").read_text().splitlines()
COLOURS = {name: dict(zip('0182934567', ramp + ['BFC6D7','DBE0ED','F3F5FA']))
           for name,*ramp in map(str.split, (BASE / 'colours/palettes.txt').read_text().splitlines())}
FAMILY = dict(speaker='red', solar_panel='red', battery='red', ic='red', press='lime',
              switch='lime', motor='white', lamp='white', led='white', varres_bar='red',
              varres_clock='white', resistor='yellow', diode='yellow',
              capacitor_big='teal', capacitor_medium='teal', capacitor_small='teal')

# IC / holder middle and the solar frame. The long sides carry broken reflections.
MID = """
222222222888222222222222233322222
222222228822222222222222222222228
992222222222222333322222222222288
399922222222233332222222228822222
233322222222222222222222288822222
222222222233322222222228822222233
222288822222222222222222222223333
222228882222222222222233322222992
222222222222229922233332222222222
882222222222229933332222222222222
288822222222222222222222222222228
222222222222222222222222222222288
""".split()
SOLAR = """
333322222222222222222222222222288
992222222222222222222222222222228
222222222222222222222222222222222
222222222222222222222222222222233
822222222222222222222222222223333
888222222222222222222222222222992
288822222222222222222222222222222
222222222222222222222222222222222
222222222222222222222222222222222
222992222222222222222222222222288
293322222222222222222222222222888
333222222222222222222222222222222
322222222222222222222222222222222
222222222222222222222222222222222
222222222222222222222222222222993
822222222222222222222222222229333
882222222222222222222222222222233
222222222222222222222222222222222
222222222222222222222222222222222
222222222222222222222222222222822
229922222222222222222222222222888
333222222222222222222222222222228
332222222222222222222222222222222
222222222222222222222222222222222
""".split()


def plastic(name, model, paint):
    colour = name[5:] if name.startswith('base_') else FAMILY[name]
    depth = int(model['elements'][0]['to'][2]*2)
    top = GRID[:9] if depth==9 else GRID[:5] + (SOLAR if depth==45 else []) + MID + GRID[5:9]
    bottom = SHELL if depth==9 else ['0'+'1'*31+'0'] + ['1'+'2'*31+'1']*(depth-2) + ['0'+'1'*31+'0']
    for i, box in enumerate(model['elements'][:6 if name in ('switch','press') else 3]):
        x,y,z = box['from']
        u,_,w = box['to']
        x,u,z,w = int(x+16.5),int(u+16.5),int(z+depth/2),int(w+depth/2)
        rim, end = {0: ([GRID[10]],'0'), 1: (['7'*33,'6'*33],'65'), 3: ([GRID[9]],'1')}[y]
        for f in box['faces']:
            if f in ('up','down'):
                plane = top if y==3 else bottom if y==0 else ['6'*33]*depth
                rows = [r[x:u] for r in plane[z:w]]
            elif f in ('south','north'):
                rows = [r[x:u] for r in rim]
            else:
                rows = [d*(w-z) for d in end]
            paint(i,f,rows,COLOURS[colour])


def printed(name, model, faces, stock):
    """Carry over the exact stock ink at the original texels, including white-on-white."""
    if name.startswith(('base_','tee_')) or name in ('battery','ic','speaker','motor','solar_panel'):
        return
    for i in ([2,3] if name in ('press','switch') else [1,4] if name.startswith('transistor') else [1]):
        b = model['elements'][i]
        rows = faces[str(i)]['up']
        for r,row in enumerate(rows):
            for c in range(len(row)):
                x,z = b['from'][0]+c+.5, b['from'][2]+r+.5
                ink = z==0 and abs(x)<=10
                if name.startswith('capacitor'):
                    ink = (ink and not -2<x<3) or (x in (-2,3) and abs(z)<=3)
                if name.startswith('transistor'):
                    ink |= x==0 and -10<=z<0
                if ink:
                    row[c] = stock[str(i)]['up'][r][c]


# Brushed satin, polished bevel, dark steel with a lip, pale diagonal reflection.
STEEL = '273144 404D64 596B85 7285A1 8B9DB7 A3B6D1 C5D5EA E6F2FF'
CAP = ('555 444 344','467 354 233','345 223 566','457 574 643')
FRONT = ('233','123','112','342')
EDGE = ('344','356','224','455')
SOCKET = ('23333 21002 21002 21112 34443','12456 20002 30001 41111 54321',
          '33333 20002 20002 20002 45554','44565 31004 20003 21012 34443')


def hardware(model,v,paint):
    for i,b in enumerate(model['elements']):
        x,y,z=b['from']
        dx,dy,dz=[b1-a for a,b1 in zip(b['from'],b['to'])]
        if y==4 and (dx,dy,dz)==(3,1,3):
            for f,grid in dict(up=CAP[v],down='111 111 111',south=FRONT[v],east=EDGE[v],
                               north='112',west='122').items():
                paint(i,f,grid.split(),STEEL)
        elif y==-1 and (dx,dz) in ((1,5),(3,1)):
            # The socket's two 1x5 flanks precede the two transverse 3x1 bars.
            lip=SOCKET[v].split()
            if dz==5:
                side=0 if model['elements'][i+1]['to'][2]-model['elements'][i+1]['from'][2]==5 else -1
                grid=[row[side] for row in lip]
            else:
                side=0 if model['elements'][i+1]['from'][1]==-1 else -1
                grid=[lip[side][1:4]]
            for f in b['faces']:
                rows = grid if f in ('up','down') else [FRONT[v] if f in ('south','north') and dx==3
                        else '2'+EDGE[v]+'2' if f in ('east','west') and dz==5 else '2']
                paint(i,f,rows,STEEL)
        elif y==0 and (dx,dy,dz)==(3,0,3):
            for f in b['faces']:
                paint(i,f,[r[1:4] for r in SOCKET[v].split()[1:4]],STEEL)


def recesses(model, faces):
    # Both the plastic bottom and the recessed metal floor are at y=0.
    # Match their overlapping texels so depth rounding never exposes plastic.
    boxes = model['elements']
    for i,b in enumerate(boxes):
        x,y,z = b['from']
        if y != 0 or b['to'] != [x+3,0,z+3]:
            continue
        layers = [j for j,p in enumerate(boxes)
                  if p['from'][1]==0 and p['to'][1]==1 and
                  p['from'][0]<=x<=p['to'][0]-3 and p['from'][2]<=z<=p['to'][2]-3]
        j, = layers
        a,_,c = boxes[j]['from']
        for k,row in enumerate(faces[str(i)]['down']):
            faces[str(j)]['down'][int(z-c)+k][int(x-a):int(x-a)+3] = row


def slab(v,paint):
    # Each face is one texel. Only the value and temperature of each plane can change.
    for f,c in zip('up east south west north down'.split(),(
            '858B94 71767E 555A63 484D56 40444E 31353C',
            'A2AABC 84899B 454956 393D49 353843 2C2F38',
            '6E737C 63666B 54565A 47494E 414348 37383C',
            '949291 7B7977 64605E 514E4E 474345 373436')[v].split()):
        paint(0,f,['0'],c)
