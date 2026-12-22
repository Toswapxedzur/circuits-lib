"""One ambient port per package, either a flush vent or a hose inlet."""
NAMES=('Metal lid','Straight port','Corner vent','Side port',
       'Ceramic cap','Barbed port','Screened vent','Low socket')


def neck(b,x,y,z,size,height,mat):
    # A square through-bore leaves the dark sensor diaphragm visible.
    for s in (-1,1):
        b.box(x+s*(size//2),y,z,1,height,size,mat)
        b.box(x,y,z+s*(size//2),size-2,height,1,mat)


def draw(b,v):
    z=-4
    w,d,h=((11,9,2),(15,9,4),(9,9,2),(13,7,6),
           (13,9,3),(13,11,4),(15,9,3),(11,9,4))[v]
    if v in (0,2,4,6):
        b.box(0,4,z,w+4,1,d+2,'green' if v in (0,6) else 'black')
        y=5
    else:
        y=4
    for side in (-1,1):
        for dz in (-3,0,3):
            b.box(side*(w+2)/2,y,z+dz,2,1,1,'steel')
    b.box(0,y,z,w,h,d,'black')
    top=y+h
    if v in (0,2,4,6):
        w-=2
        d-=2
        rows=[list('6'*(w//2)+'5'*(w-w//2-1)+'4')]
        rows+=[list('5'+'4'*(w-2)+'3') for _ in range(d-2)]
        rows.append(list('3'*w))
        i,j=(2,2) if v in (2,4) else (w//2,d//2)
        rows[j][i]='k'
        rows[j-1][i]='2'
        rows[j+1][i]='6'
        if v==6:
            for r in range(2,5):
                rows[r][4:9]=list('1k1k1' if r%2 else 'k1k1k')
        b.box(0,top,z,w,2 if v in (0,4) else 1,d,'white' if v==4 else 'steel',
              up=([''.join(r) for r in rows],{'k':'091628'}))
    elif v==3:
        b.box(0,top,z,w,1,d,'steel')
        b.box(0,y+1,z+4.5,7,4,2,'black',south='5444433 4311122 4211122 3222221')
    else:
        mat='steel' if v==7 else 'black'
        b.box(0,top,z,7,1,7,mat,up='5555443 5444433 4300023 4300023 4300023 4444433 4333332')
        neck(b,0,top+1,z,5,(5 if v==1 else 3),mat)
        if v==5:
            neck(b,0,top+4,z,5,2,'black')
            neck(b,0,top+4,z,7,2,'iron')
            neck(b,0,top+6,z,5,1,'black')
