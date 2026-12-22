"""Bake structural parts, a rigid frame and one swivelling arm for review."""
from pathlib import Path
from itertools import product
from math import sqrt
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from studies import Study, connected, separate, preview
sys.path[:0]=[str(HERE),str(HERE.parents[1]/'baseboard')]
import plain, column, foot, joints

WORK=Path('display/build/frame')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
FAMILIES={
    'column':('Pillars and beams',column.NAMES),
    'foot':('Board feet',foot.NAMES),
    'elbow':('Right-angle joints',joints.ELBOW),
    'tee':('Fixed T-joints',joints.TEE),
    'pivot':('Swivelling T-joints',joints.PIVOT),
}
# Owner's choices from fac3790, in comparison sheet order.
PICKS={'column':'A','foot':'F','elbow':'B','tee':'D','pivot':'E'}
SPLITS={}


def make(key,v):
    b=Study(key+'_'+str(v),'blue' if key=='foot' else 'loose')
    b.data['connectors']=[]
    if key=='pivot': SPLITS[v]=joints.pivot(b,v)
    elif key in ('elbow','tee'): joints.fixed(b,v,key=='tee')
    else: (column if key=='column' else foot).draw(b,v)
    b.finish()
    parts=b.data['elements']
    assert connected(parts),(key,v)
    return parts


# Atlas U and V vectors on each of the six engine box faces.
UV={'up':(1,-3),'down':(1,3),'east':(2,3),'west':(2,-3),'south':(1,2),'north':(-1,2)}
NEXT={'up':'west','west':'down','down':'east','east':'up','south':'south','north':'north'}


def quarter(e):
    """Turn 90 degrees around Z. Turn the pixels with the face."""
    lo,hi=e['from'],e['to']
    e['from']=[-hi[1],lo[0],lo[2]]
    e['to']=[-lo[1],hi[0],hi[2]]
    bank=preview.assemble.SPRITES
    art={name:rows for rows,name in bank.items()}
    def turn(axis): return {1:2,2:-1,3:3}[abs(axis)]*(1 if axis>0 else -1)
    def sprite(face,token):
        old=tuple(turn(i) for i in UV[face])
        new=UV[NEXT[face]]
        rows=[[r[i:i+8] for i in range(0,len(r),8)] for r in art[token]]
        if abs(old[0])!=abs(new[0]):
            rows=list(zip(*rows))
            old=old[::-1]
        if old[0]!=new[0]: rows=[r[::-1] for r in rows]
        if old[1]!=new[1]: rows=rows[::-1]
        return preview.assemble.sprite(rows,'quad')
    e['faces']={NEXT[f]:sprite(f,t) for f,t in e['faces'].items()}


def place(parts,x,y,turn=0,origin=16):
    out=[]
    for e in parts:
        a=preview.model.translated(e,0,-origin,0)
        for _ in range(turn%4): quarter(a)
        out.append(preview.model.translated(a,x,y,0))
    return out


def verify(models):
    for k in FAMILIES:
        assert len({str(models[k,i]) for i in range(8)})==8
    posts=[models['column',i] for i in range(8)]
    # Four pixels of insertion at each end. Axes meet on a three-stud pitch.
    vertical=[place(p,0,34) for p in posts]
    horizontal=[place(p,18,16,-1) for p in posts]
    lower=[place(p,0,-2) for p in posts]
    for (key,i),pieces in models.items():
        if key=='column': continue
        if key=='foot': tests=[place(p,0,22) for p in posts]
        else: tests=vertical+horizontal+([] if key=='elbow' else lower)
        for p in tests:
            assert separate(pieces,p) and connected(pieces+p),(key,i)
        if key=='pivot':
            # Every moving solid stays between the washers. The square pin's
            # corner radius is smaller than the inscribed radius of the bore.
            for e in pieces[SPLITS[i]:]:
                x,y,z=e['from']
                u,v,w=e['to']
                assert 11<=y<v<=21 and max(x,-u,z,-w)>=2>sqrt(2)
    print('40 designs. Verified 576 pillar-to-socket pairings, unit faces and pivot clearance.')


def pivot_studies(models):
    for v,start in SPLITS.items():
        body=Study('joint_'+str(v))
        moving=Study('branch_'+str(v))
        body.data['elements']=models['pivot',v][:start]
        moving.data['elements']=models['pivot',v][start:]
        assert connected(body.data['elements']) and connected(moving.data['elements'])
        moving.finish()
        body.data['movables'].append(dict(part=moving.data['id'],at=[0,0,0],bindingType='rotate',
                axis=[0,1,0],channel='spin',pivot=[0,16,0],degPerUnit=1))
        body.finish()


def frame(selected):
    # Mirrored elbow orientations over two feet, 36 px apart.
    b=Study('gantry')
    plain.tile(b,6,3,False,-36,-18,'cloud')
    parts=b.data['elements']
    for s in (-1,1):
        parts+=place(selected['foot'],s*18,7,origin=0)
        parts+=place(selected['column'],s*18,29)
        parts+=place(selected['elbow'],s*18,47,-1 if s<0 else 2)
    parts+=place(selected['column'],0,47,-1)
    b.finish()


def arm(selected,moving):
    b=Study('swivel' if moving else 'fixed')
    plain.tile(b,3,3,False,-18,-18,'cloud')
    parts=b.data['elements']
    parts+=place(selected['foot'],0,7,origin=0)
    parts+=place(selected['column'],0,29)
    parts+=place(selected['column'],0,65)
    if moving:
        joint=selected['pivot']
        cut=SPLITS[ord(PICKS['pivot'])-65]
        parts+=place(joint[:cut],0,47)
        rotor=Study('swing')
        rotor.data['elements']=place(joint[cut:],0,47)
        rotor.data['elements']+=place(selected['column'],18,47,-1)
        assert connected(rotor.data['elements']) and separate(parts,rotor.data['elements'])
        rotor.finish()
        b.data['movables'].append(dict(part='swing',at=[0,0,0],bindingType='rotate',
                axis=[0,1,0],channel='spin',pivot=[0,47,0],degPerUnit=1))
    else:
        parts+=place(selected['tee'],0,47)
        parts+=place(selected['column'],18,47,-1)
    b.finish()


if __name__=='__main__':
    models={(k,i):make(k,i) for k in FAMILIES for i in range(8)}
    verify(models)
    pivot_studies(models)
    selected={key:models[key,ord(letter)-65] for key,letter in PICKS.items()}
    (WORK/'picks.tsv').write_text(''.join(f'{k}\t{v}\n' for k,v in PICKS.items()))
    frame(selected)
    arm(selected,False)
    arm(selected,True)
    preview.write_preview(WORK,['\t'.join([key,title,*names]) for key,(title,names) in FAMILIES.items()])
