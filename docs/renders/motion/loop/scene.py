"""Assembly fixture for the selected CircuitsLib mesh kit. Y up, distances in model pixels."""
import json
from math import pi, sin, cos, degrees
from itertools import product
from pathlib import Path
import sys
from zipfile import ZipFile
from route import OUT,LINK

M=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(M/'fleet'))
import build as fleet
import curve
from materials import ALLOY, IRON, RUBBER, CHALK
sys.path[:0]=[str(M.parent/'baseboard'),str(M.parent/'interfaces')]
import plain,carrier

R=672/pi
preview=fleet.preview
art=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=OUT/'assets/models/parts'
art.mkdir(parents=True,exist_ok=True)
with ZipFile(M.parent/'interfaces/CircuitsLib-interfaces.zip') as kit:
    interfaces=json.loads(kit.read('interfaces.json'))
    for key in kit.namelist():
        if key.startswith(('models/parts/', 'textures/parts/')):
            kit.extract(key,OUT/'assets')

def read(key):
    return json.loads((art/(key+'.json')).read_text())

def board(name,w,h,under=()):
    b=fleet.Assembly(name)
    plain.tile(b,w,h,False,-6*w,-6*h,'cloud')
    for x,z in under:b.box(x,3,z,3,1,3,plain.BLUE)
    b.finish()

def rolling():
    # Split the four captures from the fixed housing using the shipped mesh ranges.
    d=read('view_21')
    groups=interfaces['21']['motionGroups']
    fixed=carrier.empty()
    for field in ('elements','quads'):
        moving={i for g in groups for start,end in g[field] for i in range(start,end)}
        fixed[field]=[e for i,e in enumerate(d[field]) if i not in moving]
    carrier.finish(fixed,'bogie')
    (art/'view_bogie.json').write_text(json.dumps(fixed))
    for i,g in enumerate(groups):
        wheel=carrier.empty()
        x,y,z=g['pivot']
        side=1 if z>0 else -1
        assert (x,z)==((-18,18)[i//2],11*side) and y==20
        journal={k:[d[k][j] for a,b in g[k] for j in range(a,b)] for k in ('elements','quads')}
        carrier.place(wheel,journal,x=-x,z=-19.5*side)
        for k in ('rail','hub'):carrier.place(wheel,read('view_'+k),reverse=side<0)
        key='roller'+str(i)
        carrier.finish(wheel,key)
        (art/('view_'+key+'.json')).write_text(json.dumps(wheel))

RED='772524 9E2C27 BC392D E14B31 F35D3E FA7547 FF9957'
GLASS='0E2330 123247 194058 225777 30739A 60A7C7 9CDEEE'
IVORY='A69985 C3B79D E2D6BC F5EBD6 FFF4DA FFFAE3 FFFEF4'
LIGHT='DE753C F8AD32 FFD253 FFE88C FFF7AA FFFFD1 FFFFFF'

def coach(cab):
    # Demo shells snap onto a 5 × 3 plate. The bogie and post remain removable.
    b=fleet.Assembly('cab' if cab else 'coach')
    b.limits=(100,100,140)
    box=b.box
    box(0,62,0,58,3,34,IRON)
    for s in [-1,1]:
        box(0,49,s*15,58,10,4,RED)
        box(0,48,s*15,58,1,4,IRON)
        box(24*s,46,0,8,13,8,IRON)
        if cab and s>0:box(24,43,0,4,2,4,ALLOY)
        box(24*s,42,0,4,1,4,ALLOY)
        box(24*s,45,0,4,1,4,ALLOY)
        box(24*s,40,0,6,2,6,RUBBER)
        for x in (-23,0,23):box(x,51,17.5*s,8,5,1,IRON)
        box(0,62,s*17.5,58,1,1,IVORY)
    box(0,65,0,56,5,32,RED)
    box(0,70,0,56,2,32,IVORY)
    x,w=(-10,36) if cab else (0,56)
    box(x,72,0,w,3,32,RED)
    box(x,75,0,w,11,32,GLASS)
    box(x,86,0,w,2,32,RED)
    box(x,88,0,w+2,2,34,IVORY)
    box(x,90,0,w-4,2,30,CHALK)
    for s in (-1,1):
        for t in (-1,1):box(x+t*(w/2-1),75,16.5*s,2,11,1,RED)
        for u in ([-13] if cab else [-14,0,14]):box(u,75,16.5*s,2,11,1,IVORY)
        for u in ([-21,-3] if cab else [-21,-7,7,21]):
            box(u,83,s*16.5,9,1,1,GLASS, south='555555544',north='445555555')
        box(x+s*(w/2+.5),79,0,1,7,2,IRON)
    if cab:
        box(18,72,0,20,6,26,RED)
        box(18.5,78,0,19,1,26,RED)
        for i in range(5):box(13+2*i,79,0,1,1,15,IRON)
        for s in (-1,1):
            box(28.5,72,9*s,1,4,5,IRON)
            box(29.5,73,9*s,1,2,3,LIGHT)
            for k in range(4):box(14+3*k,73,s*13.5,1,4,1,IRON)
        box(28.5,66,0,1,4,10,RUBBER)
    else:
        for s in (-1,1):box(14*s,92,0,10,1,14,ALLOY)
    b.finish()

def assets():
    rolling()
    board('pad',3,3)
    board('root',6,6)
    board('deck',6,6,[(x+dx,z) for x,z,dx in product((-18,18),(-18,18),(-12,12))])
    board('floor',5,3,[(-12,0),(12,0)])
    for cab in (True,False):coach(cab)
    b=fleet.Assembly('link')
    b.box(0,43,0,LINK,2,3,ALLOY)
    b.finish()
    b=fleet.Assembly('arc')
    curve.SECTIONS=(((7,22.5),),)
    curve.draw(b,0)
    b.finish()
    # Quiet stepped ground under the foundation plates, with no grid lines.
    b=fleet.Assembly('ground')
    field=plain.cloud.field(384,384)
    pixels=[['%02x%02x%02xff'%(50+v,68+v,88+v) for v in row] for row in field]
    b.quad([[-960,0,960],[960,0,960],[960,0,-960],[-960,0,-960]],
           preview.assemble.sprite(pixels,'up'))
    b.finish()
    preview.write_preview(OUT,[])

def route():
    result=[]
    for direction in (1,-1):
        angle=0 if direction==1 else pi
        for x in range(-144,145,72):
            result.append(('view_railway0',direction*x,-direction*R,angle,0))
        for k in range(8):
            a=angle+(k+.5)*pi/8
            result.append(('arc',180*direction+R*cos(pi/16)*sin(a),-R*cos(pi/16)*cos(a),a,R*(1-cos(pi/16))))
    return result

def tower():
    parts=[]
    def put(key,x,y,z,yaw=0,roll=0,pivot=16):
        parts.append((('view_frame'+str(key)) if isinstance(key,int) else key,x,y,z,yaw,roll,pivot))
    for sign in (-1,1):
        put('root',0,-47,72*sign,0,0,0)
        for x in (-18,18):
            for z in (54*sign,90*sign):
                put(1,x,-40,z,0,0,0)
                for h in (0,36,72):
                    put(0,x,h-18,z)
                    yaw=(0 if x<0 else 180) if h!=36 else (-90 if z<72*sign else 90)
                    put(3,x,h,z,yaw)
                put(0,x,90,z)
            put(0,x,36,72*sign,-90,-90)
            put(2,x,108,90*sign,-90*sign,180)
            put(3,x,108,54*sign,-90,-90)
            put(3,x,108,18*sign,-90,90)
            put(0,x,126,18*sign)
            put(1,x,148,18*sign,0,180,0)
        for z,h in product((54*sign,90*sign),(0,72)):put(0,0,h,z,0,-90)
    for x,z in product((-18,18),range(-72,73,36)):put(0,x,108,z,-90,-90)
    put('deck',0,145,0,0,0,0)
    put('view_traffic_light',-18,152,0,0,0,0)
    put('view_f2',18,152,0,0,0,0)
    return parts

def write():
    assets()
    parts=[("ground",0,-43,0,0,0,0)]
    for key,x,z,a,dr in route():
        parts.append((key,x,0,z,-degrees(a),0,0))
        for item in ('pad','view_railway1'):
            parts.append((item,x+dr*sin(a),-47,z-dr*cos(a),-degrees(a),0,0))
    parts.extend((k,x,y,z-R,a,b,p) for k,x,y,z,a,b,p in tower())
    (OUT/'world.tsv').write_text(''.join('\t'.join(map(str,row))+'\n' for row in parts))
    print(len(parts),'fixed objects')

if __name__=='__main__':write()
