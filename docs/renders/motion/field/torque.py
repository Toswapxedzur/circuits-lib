"""Larger metal gear cases. The arms and the centre screw move together."""
NAMES=('Long lever','Unequal arms','Square drive','Short plate',
       'Offset link','Twin throw','Wide plate','Slotted arm')


def draw(b,v,active):
    w,d,h,x=((19,9,13,5),(19,11,14,4),(17,11,12,0),(17,9,11,4),
             (21,11,13,5),(17,9,14,3),(19,11,11,4),(21,9,12,5))[v]
    z=-4
    lid=4+h
    # Continuous dark moulding, with an alloy middle band on the metal cases.
    mid='iron' if v in (1,2,6) else 'black'
    b.box(0,4,z,w,2,d,'black',south=['2'*w,'1'*w])
    b.box(0,6,z,w,h-5,d,mid,south=['4'+'3'*(w-3)+'22']*(h-6)+['2'*w])
    b.box(0,lid-3,z,w,3,d,'black',south=['4'*(w-1)+'3','3'*(w-1)+'2','1'*w])
    for s in (-1,1):
        b.box(s*(w+3)/2,lid-3,z,3,2,7,'black',
              up='544 403 433 433 433 403 332')
    for dx,ink in enumerate(('black','red','amber'),-1):
        b.box(dx,4,z+(d+1)//2,1,2,1,ink)
    # Even-width square drive has its centre on a texel boundary.
    if v==2:
        x,z=.5,-4.5
    cap=8 if v==2 else 7
    b.box(x,lid,z,cap,1,cap,'black')
    size=6 if v==2 else 3
    b.box(x,lid+1,z,size,1,size,'steel')
    y=lid+2
    mat='gold' if v in (0,4,5) else 'steel'

    def part(u,t,width,depth):
        if active:
            u,t,width,depth=t,-u,depth,width
        b.box(x+u,y,z+t,width,2,depth,mat)

    def arm(dx,dz,length,slot=False):
        for s in (-1,1):
            r=(length+2)/2
            part(dx*r+abs(dz)*s,dz*r+abs(dx)*s,
                 length-1 if dx else 1,length-1 if dz else 1)
        for i in range(length if slot else 3,length+1,2):
            part(dx*i,dz*i,1,1)

    if v==2:
        # 4 × 4 socket stops against the output flange. The short tab shows angle.
        for s in (-1,1):
            part(s*3,0,2,8)
            part(0,s*3,4,2)
        part(-5,0,2,4)
    else:
        part(0,0,3,3)
        b.box(x,y+2,z,1,1,1,'iron',up='5')
        arm(-1,0,(9,7,0,5,7,5,5,9)[v],v==7)
        if v in (1,5,6):
            arm(1,0,5)
        if v==4:
            arm(0,-1,5)
        if v in (3,6):
            for s in (-1,1):
                part(-2 if v==3 else 0,s*2,7 if v==3 else 9,1)
                if v==6:
                    part(0,s*3,7,1)
    return x,y-1,z
