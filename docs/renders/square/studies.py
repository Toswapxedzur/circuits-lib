"""Square glass studies. One shared material per panel, a pair of windows per tube."""
from pathlib import Path
import itertools
import json
import math
import sys

import barrels
import panels

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'stands'))
import holders
from inserts import AXIS, WIDTHS

sys.path.insert(0,str(HERE.parent/'magnetics'))
import generate as preview
WORK=Path('display/build/square')
OUT=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
preview.model.OUT=preview.compose.OUT=preview.assemble.ART=OUT
MATERIALS=json.loads((HERE/'materials.json').read_text())
TUBE=AXIS+6


def insert(i,w,kind):
    lens=kind in ('convex','concave')
    axis=TUBE if lens else AXIS
    b=preview.Study(f'{kind}_{i}_{w}')
    d=(3*w+1)//2 if lens else 1
    if lens:
        barrels.draw(b,i,w,d,kind=='concave',axis)
    else:
        panels.draw(b,i,w,axis,preview.assemble,**MATERIALS[kind])
    b.finish()
    assert not b.data['connectors']
    size=w+2 if lens else w
    bounds=b.data['visual']
    assert bounds['from']==[-size/2,axis-size/2,-d/2]
    assert bounds['to']==[size/2,axis+size/2,d/2]
    if lens:
        windows=[]
        volume=0
        for e in b.data['elements']:
            x,y,z=e['from']
            u,v,t=e['to']
            if z==t:
                assert (x,y,u,v)==(-w/2,axis-w/2,w/2,axis+w/2) and e['translucent']
                windows.append(z)
            else:
                assert x>=w/2 or u<=-w/2 or y>=axis+w/2 or v<=axis-w/2
                volume+=(u-x)*(v-y)*(t-z)
        assert sorted(windows)==[-d/2,d/2] and volume==(size**2-w**2)*d
    else:
        assert len(b.data['elements'])==1
    return b


def support(mode,w):
    frame=preview.Study(f'{mode}Frame_{w}')
    if mode=='pan':
        bottom=AXIS-w/2
        frame.box(0,4,0,7,1,5,holders.TEAL)
        # Jaw grips the bottom edge, including half-pixel offsets on even panes.
        h=math.ceil(bottom-5)
        for s in (-1,1):
            frame.box(0,5,s,min(w,8),h+1,1,holders.NIGHT)
        if h>=1 and bottom>=6:
            frame.box(0,5,0,min(w,8),int(bottom-5),1,holders.NIGHT)
    else:
        holders.holder(frame,'both' if mode=='lens' else mode,w)
        if mode=='lens':
            for e in frame.data['elements'][1:]:
                for side in ('from','to'):
                    e[side][1]+=6
            for s in (-1,1):
                frame.box(s*(w+3)/2,5,0,1,6,5,holders.NIGHT,south='3 3 3 3 3 2')
        else:
            holders.clips(frame,w)
    frame.finish()
    return frame


def board(mode,w,pieces):
    lens=mode=='lens'
    pins='both' if lens else mode
    frame=support(mode,w)
    b=preview.Study(mode+'_A','corners:white' if pins=='both' else 'radio:white')
    holders.board(b,pins,preview.assemble)
    m=b.data
    assert len(m['connectors'])==(4 if pins=='both' else 3)
    base=m['elements']
    for item in pieces:
        m['id']=mode+'_'+item.data['id']
        moving=[frame,item]
        m['movables']=[]
        m['elements']=base+[e for part in moving for e in part.data['elements']]
        b.finish()
        m['elements']=base
        axis=TUBE if lens else AXIS
        points=[p for e in item.data['elements'] for p in itertools.product(*zip(e['from'],e['to']))]
        r=max(math.hypot(y-axis,z) for x,y,z in points)
        assert axis-r>5 and max(abs(x) for x,y,z in points)==w/2+int(lens)
        for obj in moving:
            m['movables'].append(dict(part=obj.data['id'],at=[0,0,0],bindingType='rotate',
                channel='spin',axis=[0,1,0],pivot=[0,0,0],degPerUnit=1))
        for k in ('visual','collision'):
            # Reserve the full sweep. Large tilted tubes can overhang the board.
            depth=max(10.5,math.ceil(math.hypot(w/2+int(lens),r)))
            m[k]['from'][2]=-depth
            m[k]['to'][2]=depth
            m[k]['to'][1]=math.ceil(axis+r)
        b.write()


def main():
    rows=['\t'.join(panels.NAMES),'\t'.join(barrels.NAMES)]
    for kind,props in MATERIALS.items():
        rows.append(f"{kind}\t{props['color']}\t{round(props['opacity']*100)}%\t{round(props['reflectivity']*100)}%")
    for w in WIDTHS:
        panes=[insert(i,w,k) for i in range(8) for k in MATERIALS]
        tubes=[insert(i,w,k) for i in range(8) for k in ('convex','concave')]
        for mode in holders.PINS:
            board(mode,w,panes)
        board('lens',w,tubes)
        print(f'{w} × {w} glass  ·  {(3*w+1)//2} deep  ·  all 16 drawings fit')
    preview.write_preview(WORK,rows)


if __name__=='__main__':
    main()
