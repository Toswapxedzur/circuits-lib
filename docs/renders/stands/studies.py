"""Build removable optics and preview assemblies in the design checkout only."""
from pathlib import Path
from itertools import product
import json
import math
import sys

import holders
import inserts
import tubes

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'magnetics'))
import generate as preview

WORK=Path('display/build/stands')
OUT=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
preview.model.OUT=preview.compose.OUT=preview.assemble.ART=OUT
GLASS=json.loads((HERE/'panels.json').read_text())


def insert(kind,width):
    piece=preview.Study(f'{kind}_{width}')
    if kind in GLASS:
        inserts.glass(piece,width,**GLASS[kind])
    elif kind=='mirror':
        inserts.mirror(piece,width)
    else:
        assert kind in ('convex','concave')
        tubes.draw(piece,width,kind=='concave')
    piece.finish()
    assert not piece.data['connectors']
    through=[e for e in piece.data['elements'] if e['from'][1]<=inserts.AXIS<e['to'][1]
             and e['from'][0]<0<e['to'][0]]
    assert len(through)==(2 if kind in ('convex','concave') else 1)
    if len(through)==2:
        assert through[0]['from'][2]<0<through[1]['from'][2]
        assert all(e['from'][2]==e['to'][2] and e['translucent'] for e in through)
    assert all(e['to'][0]-e['from'][0]==width for e in through)
    return piece


def assemble(style,width,parts):
    lens=style=='lens'
    mode='both' if lens else style
    frame=preview.Study(f'{style}Frame_{width}')
    holders.holder(frame,mode,width)
    if mode!='pan' and not lens:
        holders.clips(frame,width)
    frame.finish()
    board=preview.Study(style+'_A', 'corners:white' if mode=='both' else 'radio:white')
    holders.board(board,mode,preview.assemble)
    m=board.data
    pins=holders.PINS[mode]
    assert [p[2] for p in pins]==['GND','V+']+{'pan':['H'],'tilt':['V'],'both':['H','V']}[mode]
    assert len({p['terminal'] for p in m['connectors']})==len(pins)
    base=m['elements']
    for kind,piece in [('empty',None),*parts.items()]:
        m['id']=f'{style}_{width}_{kind}'
        moving=[frame]
        if piece:
            assert piece.data['id']==f'{kind}_{width}'
            assert (kind in ('convex','concave'))==lens
            moving.append(piece)
            corners=[p for e in piece.data['elements'] for p in product(*zip(e['from'],e['to']))]
            # The bottom of a pitching tube must clear the crossbar at every angle.
            if mode!='pan':
                radius=max(math.hypot(y-inserts.AXIS,z) for x,y,z in corners)
                assert inserts.AXIS-radius>5
                assert max(abs(x) for x,y,z in corners)==width/2+int(lens)
            else:
                radius=inserts.pane_height(width)/2
        else:
            radius=0
        m['movables']=[]
        m['elements']=base+[e for item in moving for e in item.data['elements']]
        board.finish()
        # At stud height, check moving feet against the nearest contact.
        if mode!='tilt':
            reach=max(math.hypot(x,z) for e in frame.data['elements'] if e['from'][1]<5
                      for x,y,z in product(*zip(e['from'],e['to'])))
            assert reach<min(math.hypot(abs(x)-1.5,abs(z)-1.5) for x,z,_ in pins)
        m['elements']=base
        for item in moving:
            m['movables'].append(dict(part=item.data['id'],at=[0,0,0],bindingType='rotate',
                channel='spin',axis=[0,1,0],pivot=[0,0,0],degPerUnit=1))
        for name in ('visual','collision'):
            m[name]['to'][1]=max(m[name]['to'][1],math.ceil(inserts.AXIS+radius))
        board.write()


def main():
    rows=[]
    for width in inserts.WIDTHS:
        panes={kind:insert(kind,width) for kind in [*GLASS,'mirror']}
        lenses={kind:insert(kind,width) for kind in ['convex','concave']}
        for mode in holders.PINS:
            assemble(mode,width,panes)
        assemble('lens',width,lenses)
    for name,props in GLASS.items():
        rows.append(f"{name}\t{props['color']}\t{round(props['opacity']*100)}%")
    preview.write_preview(WORK,rows)
    print('Checked 7 widths, 21 flat stands, 7 tube stands and all matching inserts.')


if __name__=='__main__':
    main()
