"""Square open sleeves. Both windows are independent zero-depth faces."""
import sleeves

NAMES=('Plain case','White collar','Twin ends','Recessed grip',*sleeves.NAMES)
WINDOW='245E87AA 3385A88F 55B3D387 67C9E580 A5E6F4A5 CFF7FFBE F6FFFFEA'


def draw(b,i,w,d,concave,axis,*,power=None):
    if i>=4:
        sleeves.draw(b,i-4,w,d,concave,axis,power=power)
    else:
        shell(b,i,w,d,concave,axis)
    def glass(x,y):
        if x+y==w//2 and x>0 and y>0: return '6'
        if x==0 or y==0: return '5'
        if x==w-1 or y==w-1: return '1'
        return '4' if x+2*y<w else '3'
    art=[''.join(glass(x,y) for x in range(w)) for y in range(w)]
    for z in (-d/2,d/2):
        b.box(0,axis-w/2,z,w,w,0,WINDOW,south=art,north=art)


def shell(b,i,w,d,concave,axis):
    outer=w+2
    pigment='red' if concave else 'blue'
    # Painted end caps around an uninterrupted bore.
    def wall(x,y,z,width,height,length,tone,top=None,side=False):
        faces={}
        if top is not None:
            def ink(u,v):
                dx,dz=u-(outer-1)//2,v-length//2
                if (dz==0 and abs(dx)<=1) or (not concave and dx==0 and abs(dz)==1):
                    return '+'
                if i==3 and (u<2 or u>=outer-2): return '2'
                return '5' if u==0 else '3' if u==outer-1 else '4'
            pattern=[''.join(ink(u,v) for u in range(outer)) for v in range(length)]
            faces['up']=(pattern,{'+':'FFFFFF'})
            faces['down']=['1'*outer]*length
        if side:
            def shade(u,v):
                if i==3 and tone==pigment and 1<=v<w-1 and 1<=u<length-1:
                    return '2' if u%2 else '1'
                return '4' if v==0 else '3' if v<w-2 else '2'
            rows=[''.join(shade(u,v) for u in range(length)) for v in range(w)]
            faces['east' if x>0 else 'west']=rows
            faces['west' if x>0 else 'east']=['1'*length]*w
        b.box(x,y,z,width,height,length,tone,**faces)

    caps=[[(d,pigment)],[(d-2,pigment),(2,'white')],
          [(2,'black'),(d-4,pigment),(2,'black')],
          [(1,'steel'),(d-2,pigment),(1,'steel')]][i]
    back=-d/2
    for length,tone in caps:
        z=back+length/2
        wall(0,axis+w/2,z,outer,1,length,tone,True if tone==pigment else None)
        wall(0,axis-w/2-1,z,outer,1,length,tone)
        for s in (-1,1):
            wall(s*(w+1)/2,axis-w/2,z,1,w,length,tone,side=True)
        back+=length
