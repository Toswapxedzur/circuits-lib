"""Wheel faces in XY. The axle runs along Z, with the outer face at +Z."""
from math import atan2, hypot, pi, cos, sin
from itertools import groupby
from materials import ORANGE, ALLOY, IRON, CHALK, RUBBER

ROAD=('Road tyre','Four spokes','Slim sport','Block tread')
RAIL=('Dished disc','Three holes','Eight spokes','Crank pin')
CENTRE=20


def spoke(x,y,count,width):
    a=atan2(x,y)*count/(2*pi)
    return abs(sin((a-round(a))*2*pi/count))*hypot(x,y)<width


def road(v,x,y,r):
    # Each run gives the rear and front occupied depth, material and finish.
    # All rims end at the same square drive socket.
    q=max(abs(x),abs(y))
    if r>12: return
    if q<3: return
    if q<4: return -2,2,ORANGE,'seat'
    rim=(8.5,9.4,10,7.5)[v]
    if r>rim:
        half=(3,4,2,5)[v]
        t=(atan2(x,y)/pi+1)*8
        if v==3 and t%1<.32:
            if r>11: return
            half=4
        if v==1 and r>10.5 and t%1<.25: half-=1
        if r>11.6 and v!=3: half-=1
        return -half,half,RUBBER,'tyre'
    if r>rim-1.1:
        return -2,2,(CHALK,ALLOY,ALLOY,IRON)[v],'lip'
    if v==0:
        return -1,1,CHALK,'dish'
    if v==1:
        if not spoke(x,y,4,1.0): return
        return -1,1,ALLOY,'bar'
    if v==2:
        if not spoke(x,y,6,1.08): return
        return -1,1,CHALK,'bar'
    return -2,1,IRON,'dish'


def rail(v,x,y,r):
    # Flange on the inboard side, then the narrower running surface.
    q=max(abs(x),abs(y))
    if r>14 or q<3: return
    if r>12: return -4,-3,ALLOY,'flange'
    if r>10: return -4,2,ALLOY,'tread'
    if q<4: return -2,2,ORANGE,'seat'
    if r>9: return -2,1,IRON,'lip'
    if v==0:
        return -1,0,ALLOY,'dish'
    if v==1:
        for k in range(3):
            a=k*2*pi/3
            if hypot(x-6.7*sin(a),y-6.7*cos(a))<=1.7: return
        return -1,0,ALLOY,'dish'
    if v==3:
        if y<=-5 and abs(x)<2: return -1,1,IRON,'boss'
        if y>=6: return -1,1,IRON,'weight'
    if not spoke(x,y,8,1.05): return
    return -1,0,ALLOY,'bar'


def texture(v,train,run,face,x,y,z):
    lo,hi,ramp,part=run
    r=hypot(x,y)
    bright=(y-x)/r
    if face in ('south','north'):
        value=3+round(1.15*bright)
        if part=='tyre':
            value=2+round(.75*bright)
            if r<=(9.5,10,11,8.5)[v]: value-=1
            if r>=11 and bright>.45: value+=1
        elif part=='tread' or part=='flange':
            value=4+round(bright)
            if abs(x+y*.55)<2.4: value+=1
            if part=='flange' and r<13: value-=2
        elif part=='seat':
            value+=int(y>3)-int(y<-3)
        elif part=='dish':
            if r>=(8 if train else 6.65): value-=1
            if abs(x+y*.45)<1.8: value+=1
        elif part=='bar' and train:
            value=max(3,value)
        elif part=='lip':
            value+=1
    else:
        value={'up':5,'down':1,'east':2,'west':3}[face]
        if part=='tyre':
            value-=1
            if v==0 and abs(z)==1: value-=2
            elif v==1 and z==0: value-=2
            elif v==3 and abs(z)<1: value-=2
            if r<10: value-=1
        if part in ('flange','tread'):
            value=min(5,max(2,value))
            if z==1: value+=1
            if z==-3: value-=1
        if part=='seat': value-=1
    return str(max(0,min(6,value)))


def draw(b,v,train):
    # Merge neighbouring pixels of equal section into boxes. Texture samples
    # stay in wheel coordinates, so the highlights traverse multiple boxes.
    n=14 if train else 12
    section=rail if train else road
    def runs(j):
        def at(i): return section(v,i+.5,j+.5,hypot(i+.5,j+.5))
        out=[]
        for profile,group in groupby(range(-n,n),at):
            span=list(group)
            if profile: out.append((span[0],span[-1]+1,profile))
        return tuple(out)
    for row,ys in groupby(range(-n,n),runs):
        ys=list(ys)
        y0,y1=ys[0],ys[-1]+1
        for x0,x1,run in row:
            lo,hi,ramp,part=run
            w,h,d=x1-x0,y1-y0,hi-lo+1
            faces={}
            for face in ('north','south','west','east','up','down'):
                def tex(i,j,k): return texture(v,train,run,face,i+.5,j+.5,k)
                if face in ('north','south'):
                    face_x=range(x0,x1) if face=='south' else range(x1-1,x0-1,-1)
                    grid=[''.join(tex(i,j,hi) for i in face_x) for j in range(y1-1,y0-1,-1)]
                elif face in ('east','west'):
                    grid=[''.join(tex(x0,j,k) for k in range(lo,hi+1)) for j in range(y1-1,y0-1,-1)]
                else:
                    grid=[''.join(tex(i,y1-1,k) for i in range(x0,x1)) for k in range(lo,hi+1)]
                faces[face]=grid
            b.box((x0+x1)/2,CENTRE+y0,(lo+hi)/2,w,h,d,ramp,**faces)
    if train and v==3:
        # The rod attaches off centre, beyond the reach of the widest hub.
        b.box(0,CENTRE-8,4.5,2,2,6,ALLOY,south='66 54',up=['65']*6,east=['433344','222233'])
