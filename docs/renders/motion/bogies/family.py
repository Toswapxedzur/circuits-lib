"""Offline bogie variants in model pixels. X forward, Y up, Z across the rails."""
from pathlib import Path
from zipfile import ZipFile
import json,sys,hashlib
from math import cos, pi
from itertools import product
from functools import lru_cache

HERE=Path(__file__).resolve().parent
M=HERE.parent
sys.path.insert(0,str(M/'fleet'))
import build as fleet
import rims
from materials import ALLOY, IRON, ORANGE, BLUE, RUBBER
sys.path[:0]=[str(M.parent/'interfaces'),str(M.parent/'baseboard')]
import carrier,plain

OUT=Path('display/build/bogies')
P=fleet.preview
ART=P.model.OUT=P.compose.OUT=P.assemble.ART=OUT/'assets/models/parts'
ART.mkdir(parents=True,exist_ok=True)
SIZES={'S':8,'M':12,'L':16}
COPPER='5F2519 8B3820 B65329 DB7239 F19855 F7B671 FFDA9D'
META={}
PICTURES=[]
with ZipFile(M.parent/'interfaces/CircuitsLib-interfaces.zip') as archive:
    KIT=json.loads(archive.read('interfaces.json'))
    def source(name):return json.loads(archive.read('models/parts/view_'+name+'.json'))
    BOGIE,HUB,STUD=map(source,['21','hub','16'])
    for path in archive.namelist():
        if path.startswith('textures/parts/'):archive.extract(path,OUT/'assets')

def paint(key):
    b=fleet.Assembly(key)
    b.limits=(150,100,140)
    return b

def save(data,key):
    carrier.finish(data,key)
    data['id']=key
    (ART/(key+'.json')).write_text(json.dumps(data,separators=(',',':')))

def mesh(data,other,x=0,y=0,z=0,reverse=False):
    carrier.place(data,other,x,y,z,reverse)

def span(part):
    return [len(part['elements']),len(part['quads'])]

def add_group(data,groups,name,axis,at,model,x=0,y=0,z=0,flip=False,parent=None):
    start=span(data)
    mesh(data,model,x,y,z,flip)
    groups.append(dict(id=name,parent=parent,axis=axis,pivot=at,
                  **{k:[a,b] for k,a,b in zip(('elements','quads'),start,span(data))}))

@lru_cache(None)
def rolling(radius,powered):
    # Same seat and axial profile as 21. Keep one pixel of web outside the
    # square seat at the smallest size and redraw every local octagonal face.
    b=paint('roller')
    r=radius
    inner=max(r-2,7)
    rims.seat(b)
    rims.ring(b,r+2,r,-4.5,-2.5,IRON,'flange',lining=False)
    rims.ring(b,r,inner,-4.5,2.5,ALLOY,'tread',skin=False,lining=False)
    rims.ring(b,inner,inner-1,-2.5,1.5,IRON,skin=False)
    for k in range(8):
        rims.wall(b,k,r,-2.5,2.5,ALLOY,'tread')
        rims.wall(b,k,inner,-2.5,-4.5,ALLOY)
        rims.wall(b,k,inner,2.5,1.5,ALLOY)
    rims.web(b,inner-1,1,'disc',ALLOY)
    if powered:
        # Torque only. The pair of captive shoulders still retains the hub.
        b.box(0,18,-4.5,4,4,18,IRON)
    b.finish()
    wheel=b.data
    mesh(wheel,HUB)
    g=KIT['21']['motionGroups'][3]
    rotor={k:[BOGIE[k][i] for a,c in g[k] for i in range(a,c)] for k in ('elements','quads')}
    mesh(wheel,rotor,-18,0,-19.5)
    return wheel

@lru_cache(None)
def cradle(power):
    # Two journal liners share a short bridge. The end modules can steer
    # relative to the lengthwise spine instead of forcing a rigid wheelbase.
    b=paint('cradle')
    box=b.box
    # Allow the corners of the 8 px retaining shoulders to rotate under the bridge.
    for sign in (-1,1):box(0,25,sign*11,10,1,6,ALLOY)
    box(0,25,0,10,1,12,ALLOY)
    box(0,26,0,10,1,24,IRON)
    if power:
        # A geared drive between the wheels. Both output stubs turn in
        # the bearings, independently, with a differential inside the case.
        box(0,15,0,10,10,12,IRON)
        box(6,16,0,2,8,12,RUBBER)
        box(10,16,0,6,8,10,COPPER,up=['555554','444443']*5,
            east=['5444433332','6555544443','5544433332','4433322221',
                  '5544433332','4433322221','4433322221','3322211110'])
        box(14,17,0,2,6,10,ORANGE)
        for s in (-1,1):
            box(10,17,5.5*s,6,6,1,COPPER,south='655544 444433 555544 333322 444433 332211')
    else:
        box(0,21,0,5,4,12,IRON)
    b.finish()
    for side in (0,1):
        start=288*side
        mesh(b.data,dict(elements=[],quads=BOGIE['quads'][start:start+96]),18)
    return b.data

def chassis(n,r):
    # The central saddle accepts transverse travel for the third wheel pair.
    b=paint('spine')
    length=(n-1)*max(30,2*r+12)+12
    b.box(0,27,0,length,2,8,IRON,up=['5'*length]+['4'*length]*6+['2'*length])
    if n==3:
        for s in (-1,1):b.box(0,27,s*6.5,12,2,5,ALLOY)
    b.box(0,29,0,6,r-6,6,plain.BLUE)
    b.box(0,r+23,0,14,1,14,IRON)
    b.finish()
    return b.data

def head(r,power):
    top=26+r
    b=paint('head')
    # Closed bearing on the post. Two short cheeks pick up the board underside.
    # Two 3 × 3 recesses for underside board studs, isolated from the motor.
    b.box(0,top-2,0,29,1,13,plain.BLUE)
    b.box(0,top-1,0,21,1,13,plain.BLUE)
    for s in (-1,1):
        b.box(14*s,top-1,0,1,1,13,plain.BLUE)
        for t in (-1,1):b.box(12*s,top-1,4*t,3,1,5,plain.BLUE)
    for s in (-1,1):b.box(0,top-2,7.5*s,14,2,2,plain.BLUE)
    if power:
        b.box(0,top-2,-16,12,2,15,ORANGE)
    b.finish()
    if power:
        mesh(b.data,dict(elements=STUD['elements'][:15]),0,top,-24)
    return b.data

def assemble(size,n,power):
    r=SIZES[size]
    top=26+r
    step=max(30,2*r+12)
    key=f"bg_{2*n}{size.lower()}_{'drive' if power else 'free'}"
    out=carrier.empty()
    groups=[]
    add_group(out,groups,'deck','fixed',[0,top,0],head(r,power))
    add_group(out,groups,'spine','Y',[0,top-2,0],chassis(n,r),parent='deck')
    xs=[step*(2*i-n+1)//2 for i in range(n)]
    for i,x in enumerate(xs):
        k=f'pair{i}'
        add_group(out,groups,k,'Y' if n>1 else 'fixed',[x,20,0],cradle(power),x,parent='spine')
        if n==3 and i==1:groups[-1]['slideZ']=[-5,5]
        for side in (-1,1):
            z=side*19.5
            add_group(out,groups,k+('_near' if side>0 else '_far'),'Z',[x,20,z],
                      rolling(r,power),x,0,z,side<0,k)
    contacts=[]
    if power:
        for i,x in enumerate((-12,12)):
            contacts.append(dict(terminal=i,signal=f'M{i+1}',stud=[x,top+4,-24],
                                 socket=[x,top,-24],wideTop=True))
            out['connectors'].append(dict(at=[x,top,-24],axis=[x//12,0,0],terminal=i,male=i==1))
    save(out,key)
    META[key]=dict(wheels=2*n,treadRadius=r,size=size,axlesX=xs,axleY=20,railZ=[-19.5,19.5],
        deckY=top,boardSockets=[[-12,top,0],[12,top,0]],postSection=[6,6],drive='parallel' if power else 'free',
        motorCount=n if power else 0,contacts=contacts,groups=groups)
    PICTURES.append((key,6,40,70,105))
    return out

def details():
    # Show actual installed access on a three-row board.
    b=paint('sample_board')
    plain.tile(b,7,3,False,-42,-18,'cloud')
    for x in (-12,12):b.box(x,3,0,3,1,3,plain.BLUE)
    b.finish()
    part=carrier.empty()
    mesh(part,b.data,0,34,0)
    mesh(part,json.loads((ART/'bg_4m_drive.json').read_text()))
    save(part,'fitted')
    PICTURES.append(('fitted',10,-50,80,-100))
    b=carrier.empty()
    mesh(b,cradle(True))
    mesh(b,rolling(12,True),z=-19.5,reverse=True)
    mesh(b,rolling(12,True),z=35.5)
    save(b,'section')
    PICTURES.append(('section',13,115,54,50))
    PICTURES.append(('bg_6m_drive',10,48,89,115))
    PICTURES.append(('bg_4m_drive',12,-35,88,-100))

def finish_atlas():
    sys.path.insert(0,str(M.parent/'catalog'))
    import surface
    atlas=json.loads((OUT/'sprites.json').read_text())
    done={}
    for key in list(META)+['fitted','section']:
        data=json.loads((ART/(key+'.json')).read_text())
        for ref,f in surface.face_refs(data):
            if ref[f] not in atlas:continue  # Preserve original hardware and strip paint.
            rows=atlas[ref[f]]
            if f in ('east','west'):
                # Undo the study painter's quarter turn for a Z by Y surface.
                rows=[''.join(row[i:i+8] for row in rows[::-1]) for i in range(0,len(rows[0]),8)]
            rows=surface.paint(tuple(rows),3)
            name='bg_tex_'+hashlib.sha256((''.join(rows)+str(len(rows))).encode()).hexdigest()[:16]
            assert done.setdefault(name,rows)==rows
            ref[f]=name
        save(data,key)
    (OUT/'sprites.json').write_text(json.dumps(done))

if __name__=='__main__':
    for s,n,power in product(SIZES,(1,2,3),(False,True)):assemble(s,n,power)
    details()
    P.write_preview(OUT,['\t'.join(map(str,row)) for row in PICTURES])
    finish_atlas()
    (OUT/'registry.json').write_text(json.dumps(META,indent=2))
    print(len(META),'assemblies')
