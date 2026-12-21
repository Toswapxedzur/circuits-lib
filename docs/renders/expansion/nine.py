"""The raised pair of unequal top terminals identifies the battery from above."""
NAMES = ('Copper top','Clip base','Side cradle','Flat pack')


def draw(b,v,active):
    paint=('black','blue','black','red')[v]
    cap=('copper','white','gold','black')[v]
    if v<2:
        w=(11,13)[v]
        b.box(0,4,0,w+2,1,9,'black')
        b.box(0,5,0,w,10,7,paint)
        b.box(0,15,0,w,4,7,cap)
        b.box(0,19,0,w,1,7,'iron')
        for s in (-1,1):
            b.box(s*(w+1)/2,5,0,1,(2,5)[v],5,'steel')
        b.box(-3,20,0,3,2,3,'steel')
        b.box(3,20,0,5,2,5,'steel',up='65554 51113 51113 41113 44433')
    else:
        b.box(0,4,0,13,1,11,'black')
        b.box(-3,5,0,13,7,11,paint)
        b.box(5,5,0,3,7,11,cap)
        b.box(7,5,0,1,7,11,'iron')
        b.box(8.5,7,-3,2,3,3,'steel')
        b.box(8.5,6,2,2,5,5,'steel',east='54432 41112 41112 41112 33221')
        if v==2:
            for s in (-1,1):
                b.box(-3,4,s*6,3,6,1,'iron')
        else:
            b.box(-4,12,0,3,1,11,'black')
            for s in (-1,1):
                b.box(-4,4,s*6,3,9,1,'black')
