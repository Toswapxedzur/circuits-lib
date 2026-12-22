"""Common blue track seats over interchangeable elevated or low supports."""
from materials import BLUE, ALLOY, IRON, RUBBER
import viaduct, trestle

NAMES=('Single post','Twin posts',viaduct.NAMES[0],trestle.NAMES[0],
       trestle.NAMES[1],viaduct.NAMES[1],'Cantilever','Low cradle')


def socket(b,z):
    # Inverted structural socket, around the last four pixels of pillar A.
    for s in (-1,1):
        b.box(s*4,34,z,2,4,6,BLUE)
        b.box(0,34,z+s*4,10,4,2,BLUE)
    b.box(0,38,z,10,2,10,BLUE)
    b.box(5.5,35,z,1,2,2,ALLOY,east='65 32')


def draw(b,v,post):
    if v in (0,1):
        for z in ((0,) if v==0 else (-24,24)):
            post(b,z)
            socket(b,z)
        if v==0:
            b.box(0,40,0,8,3,48,IRON,east=['4'*48,'3'*48,'2'*48])
            b.box(0,43,0,12,3,50,ALLOY,east=['5'*50,'4'*50,'3'*50])
        else:
            b.box(0,40,0,12,6,58,IRON,east=['5'*58]+['3'*58]*4+['2'*58])
            for s in (-1,1):
                b.box(6.5,41,24*s,1,4,6,BLUE,east='655544 544433 433332 322221')
                b.box(7.5,42,24*s,1,2,2,ALLOY,east='65 32')
    elif v in (2,5):
        viaduct.draw(b,int(v==5))
    elif v in (3,4):
        trestle.draw(b,v-3)
    elif v==6:
        # Offset mast clears a continuous path beside the base.
        b.box(0,4,-15,18,4,30,BLUE)
        for z in (-24,-6):
            for x in (-7.5,7.5):
                b.box(x,8,z,3,1,3,ALLOY,up='654 523 432')
        b.box(0,8,-23,8,34,10,IRON,east=['4'+'3'*8+'2']*34)
        for x in (-5,5):
            b.box(x,8,-23,2,34,12,ALLOY)
        for j in range(12):
            b.box(0,30+j,-17+j,6,1,2+2*j,IRON,east='3'*(2+2*j))
        b.box(0,42,-1,12,4,56,ALLOY,east=['5'*56,'4'*56,'4'*56,'2'*56])
    else:
        b.box(0,4,0,14,2,54,BLUE)
        for s in (-1,1):
            b.box(0,6,18*s,10,3,12,RUBBER)
        b.box(0,9,0,12,2,50,ALLOY)

    # Both pads sit under a rail. The same interface supports every tie pattern.
    y=11 if v==7 else 46
    for s in (-1,1):
        b.box(0,y,19.5*s,18,2,9,BLUE,up=['655555544444444433']+['544444433333333332']*7+
              ['433333333333332221'],east='544444433 333333322',south='544444444444433332 322222222222222211')
    return y+2
