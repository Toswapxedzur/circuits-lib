"""Short tabletop conveyors with a parcel to show travel."""
NAMES = ('Flat belt','Guide rails','Raised bed','Ribbed belt')


def parcel(b,active,y):
    x = 5 if active else -5
    b.box(x,y,0,7,5,5,'cream',up='5525544 5424443 4424443 4424443 3323332',
          south=['4423332','3323332','3323332','3323332','2212221'])


def draw(b,v,active):
    top=(7,8,11,8)[v]
    d=(7,7,9,9)[v]
    rail=('steel','blue','iron','gold')[v]
    if v==2:
        for x in (-6,6):
            b.box(x,4,0,3,4,7,rail)
    for s in (-1,1):
        b.box(0,top-3,s*(d+1)/2,19,5 if v==1 else 3,1,rail,
              south=['5'*18+'4']+['3'*19]*(2 if v==1 else 0)+
                    ['30'+'3'*15+'03','2'*19])
    b.box(0,top-3,0,19,2,d,'black')
    tread='252' if v==3 else '33332'
    stripe=''.join(tread[(i-active*2)%len(tread)] for i in range(19))
    b.box(0,top-1,0,19,1,d,'black',up=[stripe]*d)
    if v in (1,3):
        b.box(0,4,0,13,1,7,'iron')
    parcel(b,active,top)
