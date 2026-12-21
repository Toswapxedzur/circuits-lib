"""Passive optics on the BC3b strip. No circuit pins or conductive trace."""
from importlib import import_module
from pathlib import Path
import itertools
import json
import math
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'magnetics'))
import generate as preview
import glass

WORK=Path('display/build/optics')
OUT=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
preview.model.OUT=preview.compose.OUT=preview.assemble.ART=OUT

FAMILIES = [
    ('mirror','Plane mirror',8), ('convex','Converging lens',8), ('concave','Diverging lens',8),
    ('prism','Prism',4), ('splitter','Beam splitter',4), ('filter','Colour filter',4),
    ('mask','Aperture mask',4), ('screen','Projection screen',4)]
PLATES={'prism':(glass.prism,glass.PRISMS),'splitter':(glass.splitter,glass.SPLITTERS),
        'filter':(glass.colour,glass.FILTERS)}


def model(key,i):
    code=key+'_'+'ABCDEFGH'[i]
    b=preview.Study(code,'white',11)
    m=b.data
    m['connectors']=[]
    swivels=key in ('mirror','convex','concave','prism','splitter')
    if swivels:
        b.box(0,4,0,9,1,5,'iron',up='555554444 444444443 444444443 444444443 333333332')
    start=len(m['elements'])
    if key in PLATES:
        draw,names=PLATES[key]
        draw(b,i)
    else:
        module='lens' if key in ('convex','concave') else key
        suffix=('_a' if i<4 else '_e') if swivels else ''
        artist=import_module(module+suffix)
        artist.draw(b,i%4,key=='concave')
        names=artist.NAMES
    head=m['elements'][start:]
    cloud=[pt for a in head for pt in itertools.product(*zip(a['from'],a['to']))]
    cloud.extend(pt for q in m['quads'] for pt in q['corners'])
    assert min(p[1] for p in cloud)==(5 if swivels else 4),code
    radius=max(math.hypot(x,z) for x,y,z in cloud)
    assert radius<=10.01, (code,radius)
    for a in head:
        for edge in ('from','to'):
            x,y,z=a[edge]
            assert x%1==z%1==.5 and y%1==0,(code,a)
    for a,c in itertools.combinations(head,2):
        assert any(u<=v or x>=y for x,u,v,y in zip(a['from'],a['to'],c['from'],c['to'])),code
    if key in ('mirror','convex','concave','filter','mask','screen'):
        through=[a for a in head if a['from'][0]<0<a['to'][0] and a['from'][1]<11.5<a['to'][1]]
        assert bool(through)==(key!='mask'),code
    if key in ('convex','concave'):
        # Take an exact section through the middle of the glass. Looking
        # down on the full disc instead would hide the inward curve.
        plane={}
        for a in head:
            if a['translucent'] and a['from'][1]<11.5<a['to'][1]:
                for x in range(round(a['from'][0]+.5),round(a['to'][0]+.5)):
                    plane[x]=(a['from'][2],a['to'][2])
        radius=max(plane)
        assert min(plane)==-radius
        t=[plane[i][1]-plane[i][0] for i in range(radius+1)]
        assert (t[0]>t[-1])==(key=='convex') and t==sorted(t,reverse=key=='convex')
        (WORK/(code+'.tsv')).write_text(''.join(f'{x}\t{lo}\t{hi}\n' for x,(lo,hi) in sorted(plane.items())))
    b.finish()
    signature=str(preview.geometry(b))
    if swivels and not m['quads']:
        # Movable submeshes support boxes. Keep the prism's oriented faces static.
        name=code+'_optic'
        (OUT/(name+'.json')).write_text(json.dumps(dict(id=name,elements=head)))
        m['elements']=m['elements'][:start]
        m['movables']=[dict(part=name,at=[0,0,0],bindingType='rotate',channel='spin',
                             axis=[0,1,0],pivot=[0,0,0],degPerUnit=1)]
        for k in ('visual','collision'):
            m[k]['from'][2]=-math.ceil(radius)
            m[k]['to'][2]=math.ceil(radius)
        b.write()
    return names[i%4],signature


def main():
    rows=[]
    for number,(key,title,count) in enumerate(FAMILIES,25):
        names,shapes=zip(*(model(key,i) for i in range(count)))
        assert len(set(names))==len(set(shapes))==count,key
        print(key,names)
        rows.append('\t'.join([key,str(number),title,*names]))
    preview.write_preview(WORK,rows)


if __name__=='__main__':
    main()
