"""Detachable fittings. Device at z=0, fibre shoulder at z=6, axis y=20."""
import tips

NAMES=('Ice collar','Black boot',*tips.NAMES)
ICE='0B435F 116380 2286A4 36AEC6 6CD4E4 A9F1FA DCFFFF'
WINDOW='1F587B 287A9F 309DC0 52CFE7 95F2F8 C5FAFE F9FFFF'
BLUE='082C48 104C69 176685 1C83A0 2CA6BF 77D1E6 BBF0F4'


def plug(b,v,w):
    if v>=2:
        tips.draw(b,v-2,w)
        return
    def block(z,d,size,tone,**art):
        b.box(0,12-size/2,z,size,size,d,tone,**art)
    block(1,2,max(w+1,3),'black' if v else BLUE)
    if v:
        block(2.5,1,7,'black')
        block(4,2,6,'iron')
        block(5.5,1,7,ICE)
    else:
        block(3.5,3,6,'white',up='555443 554443 444443')
        block(5.5,1,6,ICE)
    block(7,2,5,'steel',south=('65543 5ccb3 4cdb2 3bba2 32221', tips.LENS))


def ring(b,n,start,d,tone):
    for s in (-1,1):
        b.box(0,20+s*(n-1)/2-.5,start+d/2,n,1,d,tone)
        b.box(s*(n-1)/2,20-n/2+1,start+d/2,1,n-2,d,tone)


def adapter(b,kind,w=12):
    # The jaws grip the outside edges. Widths are measured on the selected
    # emitter or receiver, including its existing protective lip.
    mouth={'laser':7,'led':7,'lamp':7,'spot':11,'eye':5,'tube':w+2,'free':7}[kind]
    if kind!='free':
        depth={'laser':1,'led':2,'lamp':3,'spot':2,'eye':2,'tube':1}[kind]
        side=mouth+2
        for s in (-1,1):
            # Two side clips with an open top make the original part visible.
            b.box(s*(mouth+1)/2,18,-depth/2,1,4,depth,'steel')
        ring(b,side,0,1,'steel' if kind=='tube' else 'black')
        if mouth>7:
            # Two narrow rails physically tie the smaller throat to the outer
            # frame while keeping the centre open. No floating glass plate.
            for y in (16.5,22.5):
                b.box(0,y,.5,mouth,1,1,'iron')
        elif mouth==7:
            ring(b,7,0,1,'iron')
        ring(b,7,1,1,BLUE)
    else:
        ring(b,7,0,2,'steel')
    # An optical element centred on the throat. The five-pixel bore remains
    # unobstructed from here to the fibre end at z=4.
    b.box(0,17.5,1,5,5,0,WINDOW,north='24542 45653 56432 45321 23211',
          south='24542 45653 56432 45321 23211')
    ring(b,7,2,2,'black')
    ring(b,7,4,1,ICE)
    ring(b,7,5,1,'iron')
