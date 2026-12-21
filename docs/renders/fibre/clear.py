"""Colourless jacket profiles and plug mouldings. All geometry is in model pixels."""
import clear_tips
import ports

NAMES=('Plain sleeve','Twin collars','Ribbed grip','Square flange',*clear_tips.NAMES)
GLASS='44444455 71717146 BDBDBD2B EAEAEA20 FAFAFA43 FFFFFF76 FFFFFFAD'
SATIN='60606060 84848455 AAAAAA43 DADADA42 ECECEC66 FFFFFF85 FFFFFFBD'
POLISH='36363653 80808039 B8B8B823 FFFFFF1E FFFFFF43 FFFFFF8C FFFFFFBD'


def plug(b,v,w):
    if v>=4:
        clear_tips.draw(b,v-4,w)
        return

    def block(start,length,n,ramp=GLASS,**kw):
        b.box(0,12-n/2,start+length/2,n,n,length,ramp,**kw)
    if v==0:
        block(0,6,5,POLISH,up='65554 53334 43334 43334 43334 43334',
              east='544444 333333 222222 222222 444444',
              west='544444 333333 333333 222222 444444')
    elif v==1:
        block(0,1,7,SATIN,up='6555544')
        block(1,4,5,POLISH)
        block(5,1,7,SATIN,up='5555443')
    elif v==2:
        for i in range(3):
            block(2*i,1,5)
            block(2*i+1,1,6,SATIN,up='655443')
    else:
        block(0,4,max(3,w),POLISH)
        block(0,8,1,SATIN,up='5 5 5 5 5 5 5 5')
        block(4,2,7,GLASS,up='6555544 5433333',south='6544444 5333333 4333333 4333333 4333333 4333333 3222221')
    block(6,2,5,POLISH,up='43334 55554',south='65554 53333 43633 43333 44442')


def adapter(b,kind,w):
    # Keep exactly the existing clip and lens geometry, including the open throat.
    class ClearShell:
        def box(self,x,y,z,sx,sy,sz,material,**art):
            tone = POLISH if material in (ports.WINDOW,'black') else GLASS
            if material==ports.ICE:
                tone=SATIN
            b.box(x,y,z,sx,sy,sz,tone,**art)
    ports.adapter(ClearShell(),kind,w)


def surface(v,face,w,index):
    # One row per longitudinal pixel. The continuous edge reflects the light
    # from above-left. The far surfaces remain visible through the clear skin.
    lit=face==0
    side=face==1
    line=['3' if lit else '2' if side else '1' if face==2 else '3']*w
    if lit:
        line[0]='5'
    elif side:
        line[-1]='4' if w>=2 else '2'
    rows=[line[:] for _ in range(4)]
    if v==0:                         # polished, continuous edge
        if lit and index%5==1:
            rows[0][0]=rows[1][0]='6'
    elif v==1:                       # narrow white rings at the joints
        rows[-1]=['5' if lit else '4' if side else '2']*w
    elif v==2:                       # satin broad face and a darker seam
        if lit:
            for row in rows: row[-1]='4'
        rows[-1]=['2' if lit else '0']*w
        if lit: rows[-1][0]='5'
    elif v==3:                       # plain clear jacket over a fine strand
        if lit: rows[0][0]='4'
    elif v==4:                       # paired polished edges
        if lit:
            for row in rows: row[-1]='5'
    elif v==5:                       # alternating long and short glints
        if lit:
            for row in rows[:3 if index%2 else 1]: row[0]='6'
        if side: rows[-1]=['0']*w
    elif v==6:                       # single bright centre stripe
        if lit or side:
            for row in rows:
                row[0]='3'
                row[(w-1)//2]='5' if lit else '4'
            if w>1:
                rows[0][-1]='5' if lit else '2'
    elif v==7:                       # long clear sections with sparse cuffs
        if index%3==1: rows[-1]=['6' if lit else '4' if side else '1']*w
    ramp=(SATIN if v==2 else POLISH if v in (0,3,4,7) else GLASS).split()
    return [[ramp[int(t)] for t in row] for row in rows]
