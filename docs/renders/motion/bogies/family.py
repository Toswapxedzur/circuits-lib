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
    BOGIE,HUB,JUMPER=map(source,['21','hub','s52'])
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

def beam_end(n,r,power):
    # A single pair has no space between pairs. Allow its clips to clear the swivel.
    return 11 if power and n==1 else (n-1)*max(30,2*r+12)//2+6

def chassis(n,r,power):
    # The central saddle accepts transverse travel for the third wheel pair.
    b=paint('spine')
    length=2*beam_end(n,r,power)
    b.box(0,27,0,length,2,8,IRON,up=['5'*length]+['4'*length]*6+['2'*length])
    if n==3:
        for s in (-1,1):b.box(0,27,s*6.5,12,2,5,ALLOY)
    b.box(0,29,0,6,r-6,6,plain.BLUE)
    b.box(0,r+23,0,14,1,14,IRON)
    if power:
        for side in (-1,1):
            # One insulated seat and one outward-facing snap on each beam end.
            b.box(side*(length/2+.5),25.5,0,1,5,5,RUBBER)
            b.box(side*(length/2+1.5),26.5,0,1,3,3,ALLOY,
                  east='655 543 321',west='655 543 321',up='6 5 5')
    b.finish()
    return b.data

def head(r):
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
    b.finish()
    return b.data

def assemble(size,n,power):
    r=SIZES[size]
    top=26+r
    step=max(30,2*r+12)
    key=f"bg_{2*n}{size.lower()}_{'drive' if power else 'free'}"
    out=carrier.empty()
    groups=[]
    add_group(out,groups,'deck','fixed',[0,top,0],head(r))
    add_group(out,groups,'spine','Y',[0,top-2,0],chassis(n,r,power),parent='deck')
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
        for i,side in enumerate((-1,1)):
            stud=[side*(beam_end(n,r,power)+1),28,0]
            normal=[side,0,0]
            contacts.append(dict(terminal=i,signal=f'M{i+1}',stud=stud,normal=normal,
                                 parent='spine',socket=None,wideTop=False,mate='s52'))
            out['connectors'].append(dict(at=stud,axis=normal,terminal=i,male=True))
    save(out,key)
    META[key]=dict(wheels=2*n,treadRadius=r,size=size,axlesX=xs,axleY=20,railZ=[-19.5,19.5],
        deckY=top,boardSockets=[[-12,top,0],[12,top,0]],postSection=[6,6],drive='parallel' if power else 'free',
        motorCount=n if power else 0,contacts=contacts,groups=groups)
    PICTURES.append((key,6,40,70,105))
    return out

def clip(b,side,origin,on_beam):
    # Original s52 paddle, collar and stackable metal cap, reoriented onto the stud.
    i=0 if side==-1 else 10
    for j in [*range(i,i+5),*range(i+20,i+24)]:
        e=JUMPER['elements'][j]
        def local(point):
            x,y,z=point
            x-=side*15
            z+=9
            y-=3
            return (side*y,-side*x,z) if on_beam else (x,y,z)
        edges=list(zip(local(e['from']),local(e['to'])))
        pos=[(u+v)*.5+t for (u,v),t in zip(edges,origin)]
        w,h,d=[int(abs(u-v)) for u,v in edges]
        b.box(pos[0],pos[1]-h/2,pos[2],w,h,d,ALLOY if j==i+4 or j>=20 else ('green' if side<0 else 'red'))

def leads(b,r,n,deck=True):
    end=beam_end(n,r,True)
    top=26+r
    for side in (-1,1):
        clip(b,side,(side*(end+1),28,0),True)
        x=side*(end+3)
        y=top-1.25
        path=[(x,28,6.5),(x,28,7.5),(x,30,9),(x,y-1,10),(x,y,11),(x,y,19)]
        if deck:
            clip(b,side,(side*24,top+2,12),False)
            path+=[(x+side*2,y,24),(x+side*6,top+1,28),(x+side*6,top+3,29),
                   (x+side*2,top+5,28),(side*24,top+5,23),(side*24,top+4,20),(side*24,top+4,18.5)]
        b.path(path,'green' if side==-1 else 'red')

def test_clips():
    # Exercise both entire jumper ends for every configuration at rest.
    for k,m in META.items():
        if not m['motorCount']:continue
        b=paint('plug')
        leads(b,m['treadRadius'],len(m['axlesX']),False)
        b.finish()
        part=json.loads((ART/(k+'.json')).read_text())
        mesh(part,b.data)
        save(part,'check_'+k)

def details():
    b=paint('sample_board')
    plain.tile(b,7,3,False,-42,-18,'cloud')
    for x in (-12,12):b.box(x,3,0,3,1,3,plain.BLUE)
    b.finish()
    board=carrier.empty()
    mesh(board,b.data,0,34,0)
    unit=json.loads((ART/'bg_4m_drive.json').read_text())
    for deck,name in [(False,'clipped'),(True,'fitted')]:
        b=paint('leads')
        leads(b,12,2,deck)
        b.finish()
        part=carrier.empty()
        if deck:mesh(part,board)
        mesh(part,unit)
        mesh(part,b.data)
        save(part,name)
    PICTURES.extend([('fitted',12,9,39,100),('clipped',13,50,90,100),
                     ('bg_4m_drive',13,50,90,100),('bg_4m_drive',14,90,105,40)])

def finish_atlas():
    sys.path.insert(0,str(M.parent/'catalog'))
    import surface
    atlas=json.loads((OUT/'sprites.json').read_text())
    done={}
    for key in list(META)+['fitted','clipped']+['check_'+k for k,v in META.items() if v['motorCount']]:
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
    test_clips()
    P.write_preview(OUT,['\t'.join(map(str,row)) for row in PICTURES])
    finish_atlas()
    (OUT/'registry.json').write_text(json.dumps(META,indent=2))
    print(len(META),'assemblies')
