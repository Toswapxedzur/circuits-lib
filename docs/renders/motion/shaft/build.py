"""Create the three square-shaft studies and check the moving assemblies."""
from pathlib import Path
from math import cos,pi,hypot
from copy import deepcopy
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'transmission'))
from models import LooseDrive,Study,preview,drive,connected,separate,offset
sys.path.insert(0,str(HERE))
import coupling,flywheel,brake

WORK=Path('display/build/shaft')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)


def merge(dst,src,y=0,z=0):
    dst.data['elements']+=offset(src.data['elements'],y,z)
    for q in deepcopy(src.data['quads']):
        for pt in q['corners']:
            pt[1]+=y
            pt[2]+=z
        dst.data['quads'].append(q)


def fit(b,bar):
    parts=b.data['elements']
    assert separate(parts,bar)
    assert sum(connected([e,*bar]) for e in parts)>=4
    # Each ring and spoke stays outside the swept corner of a 4 px square.
    for q in b.data['quads']:
        assert all(hypot(x,y-20)>hypot(2,2) for x,y,z in q['corners'])


def disc(b,v,bar):
    fixed=Study('holder_'+str(v),'orange')
    fixed.data['connectors']=[]
    brake.holder(fixed,v)
    fixed.finish()
    assert connected(fixed.data['elements'])
    disc=LooseDrive('rotor_'+str(v))
    brake.rotor(disc,v)
    disc.finish()
    fit(disc,bar)
    merge(b,fixed)
    merge(b,disc,-4)
    shoes=[]
    for s in (-1,1):
        pad=Study(f'pad_{v}_{s}')
        brake.pad(pad,v,s)
        pad.finish()
        merge(b,pad)
        shoes.append(pad)
    # At full stroke each pad touches its disc face. The outer corners of
    # the track, the orange socket and the through shaft sweep different radii.
    sweeps=[(9/cos(pi/8),1),(hypot(2,2),24)]
    for part in disc.data['elements']:
        x,y,z=part['from']
        X,Y,Z=part['to']
        sweeps.append((hypot(max(abs(x),abs(X)),max(abs(y-20),abs(Y-20))),max(abs(z),abs(Z))))
    for step in range(5):
        pieces=list(fixed.data['elements'])
        for s,pad in zip((-1,1),shoes):
            placed=offset(pad.data['elements'],0,-s*step/4)
            assert separate(placed,pieces)
            assert min(min(abs(p['from'][2]),abs(p['to'][2])) for p in placed)==2-step/4
            pieces+=placed
        assert connected(pieces)
        for e in pieces:
            x,y,z=e['from']
            X,Y,Z=e['to']
            dist=hypot(max(x,-X,0),max(y-16,16-Y,0))
            for r,half in sweeps:
                assert z>=half or Z<=-half or dist>r,(v,z,Z,r,dist)


def generate():
    axle=Study('plain')
    drive.draw(axle,0)
    bar=offset(axle.data['elements'],4)
    lines=[]
    for key,title,mod in [('coupling','Shaft couplings',coupling),
                          ('flywheel','Flywheels',flywheel),('brake','Disc brakes',brake)]:
        shapes=set()
        for v in range(8):
            b=LooseDrive(key+'_'+str(v))
            if mod==brake:
                disc(b,v,bar)
            else:
                mod.draw(b,v)
                fit(b,bar)
                if mod==coupling:
                    assert connected(b.data['elements'])
                    for s in (-1,1): fit(b,offset(bar,0,24*s))
                if mod==flywheel:
                    larger=LooseDrive('test')
                    flywheel.draw(larger,v,radius=24)
                    fit(larger,bar)
            b.finish()
            shapes.add(str(preview.geometry(b)))
        assert len(shapes)==len(set(mod.NAMES))==8
        lines.append('\t'.join([key,title,*mod.NAMES]))
        print(key,'8 shapes, square drive clear')
    # Short fitted ends in the three detail views. Leave the square joint
    # between the two input bars exactly at the coupling midpoint.
    from materials import ALLOY,IRON
    for name,length in [('joint',36),('mass',22),('stop',16)]:
        shaft=Study(name)
        for s in (-1,1):
            shaft.box(0,18,s*length/4,4,4,length//2,ALLOY if s<0 or name!='joint' else IRON,
                      south='6554 5443 4332 3221')
        shaft.finish()
    preview.write_preview(WORK,lines)


if __name__=='__main__':generate()
