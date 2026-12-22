"""Interchangeable square sockets. All dimensions are in model pixels."""
from materials import ALLOY, IRON, BLUE

ELBOW=('Plain bend','Cast block','Gusset','Split clamp','Steel cheeks','Open corner','Short neck','Ribbed')
TEE=('Plain tee','Cast tee','Twin braces','Split clamp','Steel cheeks','Open centre','Short neck','Ribbed')
PIVOT=('Plain collar','Steel drum','Fork clamp','Lock lever','Shouldered','Twin bands','Pin lock','Light swivel')


def block(b,x,y,z,w,h,d,m,**faces):
    if m==BLUE and w>=4 and h>=4:
        # Short corner reflections break up the broad plastic faces.
        faces.setdefault('south',[''.join(
            '6' if i==0 and j<2 else '5' if j==0 and i<w-2 else
            '4' if i==0 or (j<3 and i+j<4) else '1' if j==h-1 else
            '2' if i==w-1 or (i+j>=w+h-5) else '3'
            for i in range(w)) for j in range(h)])
    b.box(x,16+y-h/2,z,w,h,d,m,**faces)


def socket(b,direction,size=8,lip=None):
    # The 6 x 6 recess extends from 6 to 10 along the socket axis.
    def band(start,length,width,mat):
        thick=(width-6)//2
        for sign in (-1,1):
            for x,z,w,d in ((sign*(3+thick/2),0,thick,6),(0,sign*(3+thick/2),width,thick)):
                middle=start+length/2
                # The back of the socket lies four pixels below its mouth.
                ramp='0123'[start-6:start-6+length]
                shade=dict(zip('abcd',('0D154B','142180','1E2AAB','3043CE')))
                dark=ramp.translate(str.maketrans('0123','abcd'))
                if direction=='x':
                    inside=('down' if x>0 else 'up') if x else ('north' if z>0 else 'south')
                    rows=[dark]*d if x else [dark if z>0 else dark[::-1]]*w
                    edge=['6'*d if i==0 else '4'*d for i in range(w)]
                    block(b,middle,x,z,length,w,d,mat,east=edge,**{inside:(rows,shade)})
                else:
                    inside=('west' if x>0 else 'east') if x else ('north' if z>0 else 'south')
                    rows=[c*(d if x else w) for c in (dark[::-1] if direction=='up' else dark)]
                    edge=['6'*(w//2+1)+'5'*(w-w//2-1)]+['4'*w]*(d-1)
                    block(b,x,middle if direction=='up' else -middle,z,w,length,d,mat,
                          up=edge,down=['4'*w]*d,**{inside:(rows,shade)})
    if lip:
        band(6,3,8,BLUE)
        band(9,1,size,lip)
    else:
        band(6,4,size,BLUE)


def pin(b,x,y,z,size=2,mat=ALLOY):
    face={2:'65 32',4:'6554 5433 4312 3221'}[size]
    block(b,x,y,z+.5,size,size,1,mat,south=face)


def fixed(b,v,tee):
    # The two variants use the same square insert at every open end.
    ends=('x','up','down') if tee else ('x','up')
    size=(8,10,8,10,8,10,10,8)[v]
    lip=(None,None,None,ALLOY,None,BLUE,BLUE,None)[v]
    for end in ends: socket(b,end,size,lip)
    h=12 if tee else 10
    y=0 if tee else 1
    if v==0:
        block(b,0,y,0,8,h,8,BLUE)
        block(b,5,0,0,2,8,8,BLUE)
    if v==1:
        block(b,0,0,0,12,12,12,IRON,
              south=['655555544443','544444444443']+['443333333332']*8+['433333333322','322222222221'])
        pin(b,0,0,6,4)
    if v==2:
        block(b,0,y,0,8,h,8,BLUE)
        block(b,5,0,0,2,8,8,BLUE)
        for sign in ((-1,1) if tee else (1,)):
            for j in range(5):
                block(b,6.5-j/2,sign*(4.5+j),0,5-j,1,2,ALLOY)
        pin(b,0,0,4)
    if v==3:
        for s in (-1,1):
            block(b,0,3*s,0,12,6,10,IRON if s<0 else ALLOY)
            pin(b,0,3*s,5,2,IRON if s>0 else ALLOY)
        block(b,-6.5,0,0,1,6,6,IRON)
    if v==4:
        block(b,0,y,0,8,h,8,BLUE)
        block(b,5,0,0,2,8,8,BLUE)
        for s in (-1,1):
            block(b,0,y,4.5*s,8,h,1,ALLOY)
            block(b,5,0,4.5*s,2,6,1,ALLOY)
        for x,t in ((0,3),(4,0),(0,-3)) if tee else ((0,3),(4,0)):
            pin(b,x,t,5,2,IRON)
    if v==5:
        for s in (-1,1):
            block(b,4*s,0,0,4,4,8,BLUE)
            block(b,0,4*s,0,12,4,8,BLUE)
    if v==6:
        block(b,0,0,0,8,8,8,IRON)
        block(b,5,0,0,2,8,8,ALLOY)
        block(b,0,5,0,8,2,8,ALLOY)
        if tee: block(b,0,-5,0,8,2,8,ALLOY)
    if v==7:
        block(b,0,y,0,8,h,8,BLUE)
        block(b,5,0,0,2,8,8,BLUE)
        for s in (-1,1):
            for x in (-2.5,.5,3.5):
                block(b,x,y,4.5*s,1,h,1,BLUE)
        block(b,-4.5,y,0,1,h,6,BLUE)


def pivot(b,v):
    """Fixed vertical pin and two thrust plates, with a side arm between them."""
    for direction in ('up','down'):
        socket(b,direction,(8,10,8,10,8,10,8,8)[v],ALLOY if v in (2,4) else None)
    for s in (-1,1):
        w=(10,12,10,10,12,10,10,8)[v]
        block(b,0,s*5.5,0,w,1,w,ALLOY if v not in (1,5) else IRON)
    block(b,0,0,0,2,10,2,IRON)
    start=len(b.data['elements'])
    def bearing(mid,h,w,m):
        # 4 x 4 bore clears the 2 x 2 spindle at all angles.
        n=(w-4)//2
        for sign in (-1,1):
            block(b,sign*(2+n/2),mid,0,n,h,4,m)
            block(b,0,mid,sign*(2+n/2),w,h,n,m)
    def neck(length,h,d,m):
        block(b,6-length/2,0,0,length,h,d,m)
    if v==0:
        bearing(0,10,10,BLUE)
        neck(1,8,8,BLUE)
    if v==1:
        bearing(0,10,12,ALLOY)
        pin(b,0,0,6,4,IRON)
    if v==2:
        bearing(0,10,8,IRON)
        neck(2,8,8,BLUE)
        for s in (-1,1):
            block(b,2,0,4.5*s,8,6,1,ALLOY)
        pin(b,0,0,5,2,IRON)
    if v==3:
        bearing(0,10,10,IRON)
        neck(1,8,8,IRON)
        block(b,-6,0,0,2,4,4,ALLOY)
        block(b,-8,0,2,2,2,8,BLUE)
        pin(b,0,0,5)
    if v==4:
        bearing(0,6,10,BLUE)
        for s in (-1,1): bearing(4*s,2,8,IRON)
        neck(1,6,8,ALLOY)
    if v==5:
        bearing(0,10,8,ALLOY)
        neck(2,8,8,ALLOY)
        for s in (-1,1):
            block(b,0,2*s,4.5,8,2,1,BLUE)
            block(b,0,2*s,-4.5,8,2,1,BLUE)
            block(b,-4.5,2*s,0,1,2,10,BLUE)
    if v==6:
        bearing(0,10,10,BLUE)
        neck(1,8,8,IRON)
        block(b,0,0,6,4,4,2,IRON)
        pin(b,0,0,7,2)
    if v==7:
        bearing(0,10,6,ALLOY)
        neck(3,8,8,IRON)
    socket(b,'x',10 if v in (1,3,4,6) else 8,ALLOY if v in (2,5) else None)
    return start
