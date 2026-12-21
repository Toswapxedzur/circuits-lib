"""One panel model, with user-controlled material and eight surface studies."""
import re
import light

NAMES=(*light.NAMES,'Polished sides','Twin glints','Corner grips','Horizon')


def surface(i,w,x,y):
    if i<4:
        return light.surface(i,w,x,y)
    if i==4:
        if x in (0,w-1):
            value=(.82 if y<w//3 else -.42 if y>w*2//3 else .18)
            return value,value
        if y==0: return .48,.64
        if y==w-1: return -.25,-.34
        return 0,.37 if y<w//2 else -.14
    if i==5:
        v=x+y
        edge=.35 if min(x,y)==0 else -.24 if max(x,y)==w-1 else 0
        if v in (w//2,w//2+1,w//2+3):
            return .42,.98
        return edge,edge+(.10 if v<w else -.16)
    if i==6:
        # Only the corners carry the square. Leave the working area clear.
        dx,dy=min(x,w-1-x),min(y,w-1-y)
        if dx+dy<=min(2,w//4) and min(dx,dy)==0:
            return -.6,-.6
        if min(dx,dy)==0:
            t=.64 if x==0 or y==0 else -.23
            return t,t
        return 0,.60 if 2*y+x<w else -.13
    if i==7:
        ridge=w//2+(1 if x<w//3 else 0)
        t=.4 if y==0 else -.2 if y==w-1 else 0
        if y==1 and x<w//3: return .54,.9
        return t, (.42 if y<ridge else -.26 if y==ridge else -.1)
    raise ValueError(i)


def draw(b,i,w,axis,assemble,*,color,opacity,reflectivity):
    if not re.fullmatch('#[0-9a-fA-F]{6}',color) or not all(
            0<=v<=1 for v in (opacity,reflectivity)):
        raise ValueError('Expected #RRGGBB and two values in [0,1].')
    rgb=bytes.fromhex(color[1:])
    # R reflects first. The pane blocks opacity of what remains.
    r=reflectivity
    blocked=(1-r)*opacity
    alpha=r+blocked

    def tone(c,v):
        return c*(1-abs(v))+255*max(0,v)

    def pixel(t,v):
        assert -1<=t<=1 and -1<=v<=1
        # The reflected sky is a painted highlight for this preview only.
        mix=[(tone(c,t)*blocked+tone(c,v)*r)/alpha if alpha else c for c in rgb]
        return bytes([round(a) for a in mix]+[round(255*alpha)]).hex().upper()

    ramp=' '.join(pixel(v,v) for v in (-.4,-.3,-.17,0,.2,.52,.76))
    b.box(0,axis-w/2,0,w,w,1,ramp,up=['6'*(w//2)+'5'*(w-w//2)],
          east=['2']*w,west=['5']*w)
    faces=b.data['elements'][-1]['faces']
    art=[[pixel(*surface(i,w,x,y)) for x in range(w)] for y in range(w)]
    faces['south']=assemble.sprite(art,'south')
    faces['north']=assemble.sprite([row[::-1] for row in art],'north')
