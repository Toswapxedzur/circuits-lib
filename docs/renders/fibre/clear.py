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
    # Shade each face across its full width. Long bright edges seen through
    # the other faces can read as a wire along the centre of the jacket.
    tones=['4322'[face]]*4
    if v==1:                         # narrow white rings at the joints
        tones[-1]='5423'[face]
    elif v==2:                       # satin face and a darker seam
        tones[-1]='2112'[face]
    elif v==3:                       # broad reflections on the bends
        if index%5 in (1,2): tones=['4333'[face]]*4
    elif v==4:                       # smooth frosted surface
        tones=['4332'[face]]*4
    elif v==5:                       # alternating long and short glints
        if face==0:
            n=2 if index%2 else 1
            tones[:n]=['5']*n
        if face==1: tones[-1]='1'
    elif v==6:                       # short marks on the sides of the joints
        if face in (1,3): tones[0]='5'
    elif v==7 and index%3==1:        # sparse cuffs
        tones[-1]='6424'[face]
    ramp=(SATIN if v==2 else POLISH if v in (0,3,4,7) else GLASS).split()
    return [[ramp[int(t)]]*w for t in tones]
