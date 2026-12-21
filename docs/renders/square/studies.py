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
from inserts import AXIS
import wide

sys.path.insert(0,str(HERE.parent/'magnetics'))
import generate as preview
WORK=Path('display/build/square')
OUT=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
preview.model.OUT=preview.compose.OUT=preview.assemble.ART=OUT
MATERIALS=json.loads((HERE/'materials.json').read_text())
WIDTHS=(6,8,10,12,16,20,24)
PANEL=5  # F
BARREL=7  # H


def pivot(w,lens):
    if lens:
        radius=math.hypot(w/2+1,.75*w)
        return max(AXIS+6,math.ceil(radius+5.5)+.5)
    return max(AXIS,5.5+w/2)


def insert(i,w,kind,*,power=None):
    lens=power is not None or kind in ('convex','concave')
    axis=pivot(w,lens)
    b=preview.Study(f'{kind}_{i}_{w}')
    d=(3*w+1)//2 if lens else 1
    if lens:
        concave=kind=='concave' if power is None else power<0
        barrels.draw(b,i,w,d,concave,axis,power=power)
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
        bottom=pivot(w,False)-w/2
        frame.box(0,4,0,7,1,5,holders.TEAL)
        # Jaw grips the bottom edge, including half-pixel offsets on even panes.
        h=math.ceil(bottom-5)
        for s in (-1,1):
            frame.box(0,5,s,min(w,8),h+1,1,holders.NIGHT)
        if h>=1 and bottom>=6:
            frame.box(0,5,0,min(w,8),int(bottom-5),1,holders.NIGHT)
    else:
        holders.holder(frame,'both' if mode=='lens' else mode,w)
        lift=int(pivot(w,mode=='lens')-AXIS)
        if lift:
            for e in frame.data['elements']:
                if e['from'][1]<5:
                    continue
                for side in ('from','to'):
                    e[side][1]+=lift
            for s in (-1,1):
                frame.box(s*(w+3)/2,5,0,1,lift,5,holders.NIGHT,south=['3']*(lift-1)+['2'])
        if mode!='lens':
            for sign in (-1,1):
                frame.box(sign*(w+1)/2,10+lift,0,1,3,3,'steel',south='5 4 2')
    frame.finish()
    return frame


def board(mode,w,pieces):
    lens=mode=='lens'
    pins='both' if lens else mode
    frame=support(mode,w)
    large=w>12
    b=preview.Study(mode+'_A','corners:white' if large or pins=='both' else 'radio:white')
    if large:
        sites=wide.extend(b,pins,preview.model)
    else:
        holders.board(b,pins,preview.assemble)
        sites=holders.PINS[pins]
    # Moving bridges clear the entire five-pixel snap footprint throughout yaw.
    if pins=='both':
        reach=math.hypot(w/2+2,1.5)
        assert min(math.hypot(abs(x)-2.5,abs(z)-2.5) for x,z,_ in sites)>reach+1
    m=b.data
    assert len(m['connectors'])==(4 if pins=='both' else 3)
    base=m['elements']
    assert len(base)==3+6*len(sites)
    for j,(x,z,label) in enumerate(sites):
        assert m['connectors'][j]['at']==[x,0,z]
        assert any(p['from']==[x-1.5,4,z-1.5] for p in base[3::6])
    assert [label for x,z,label in sites]==['GND','V+']+{'pan':['H'],'tilt':['V'],'both':['H','V']}[pins]
    if not lens and w in (12,24):
        m['id']=f'base{mode}_{w}'
        b.finish()
    for item in pieces:
        m['id']=mode+'_'+item.data['id']
        moving=[frame,item]
        m['movables']=[]
        m['elements']=base+[e for part in moving for e in part.data['elements']]
        b.finish()
        m['elements']=base
        axis=pivot(w,lens)
        points=[p for e in item.data['elements'] for p in itertools.product(*zip(e['from'],e['to']))]
        r=max(math.hypot(y-axis,z) for x,y,z in points)
        assert axis-r>5 and max(abs(x) for x,y,z in points)==w/2+int(lens)
        for obj in moving:
            m['movables'].append(dict(part=obj.data['id'],at=[0,0,0],bindingType='rotate',
                channel='spin',axis=[0,1,0],pivot=[0,0,0],degPerUnit=1))
        for k in ('visual','collision'):
            # Reserve the full sweep. Large tilted tubes can overhang the board.
            depth=max(10.5,math.ceil(math.hypot(w/2+int(lens),r)))
            span=max(m[k]['to'][0],depth)
            m[k]['from'][0],m[k]['to'][0]=-span,span
            m[k]['from'][2]=-depth
            m[k]['to'][2]=depth
            m[k]['to'][1]=math.ceil(axis+r)
        b.write()


def strengths(w):
    pieces=[insert(BARREL,w,f'power{n+3}',power=n) for n in range(-3,4)]
    reference=pieces[0].data['elements']
    badges=[]
    for part in pieces:
        elements=part.data['elements']
        assert elements[1:]==reference[1:]
        roof=elements[0]['faces']
        for face in ('east','west','down'):
            assert roof[face]==reference[0]['faces'][face]
        # Read the badge directly from the top texture used by the renderer.
        rows=next(r for r,s in preview.assemble.SPRITES.items() if s==roof['up'])[::-1]
        start=(w+1)//2-2
        badges.append(''.join(r[start*8:(start+5)*8] for r in rows[-6:-1]))
    assert len(set(badges))==7 and all(len(b)==200 for b in badges)
    return badges


def main():
    rows=['\t'.join(panels.NAMES),'\t'.join(barrels.NAMES)]
    for kind,props in MATERIALS.items():
        rows.append(f"{kind}\t{props['color']}\t{round(props['opacity']*100)}%\t{round(props['reflectivity']*100)}%")
    key=None
    for w in WIDTHS:
        badges=strengths(w)
        if key is not None:
            assert badges==key
        key=badges
        panes=[insert(PANEL,w,k) for k in MATERIALS]
        tubes=[insert(BARREL,w,k) for k in ('convex','concave')]
        # Keep the original A–H review sheets reproducible at the reference size.
        if w==12:
            for i in range(8):
                for k in ('tint','silver','convex','concave'):
                    insert(i,w,k)
        rows.append(f'{w}\t{pivot(w,False)}\t{pivot(w,True)}')
        for mode in holders.PINS:
            board(mode,w,panes)
        board('lens',w,tubes)
        print(f'{w} × {w} glass  ·  {(3*w+1)//2} deep  ·  panel F and tube H fit')
    (WORK/'badges.txt').write_text('\n'.join(key))
    preview.write_preview(WORK,rows)


if __name__=='__main__':
    main()
