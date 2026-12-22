"""Interchangeable hubs, square all the way through."""
from materials import IRON,ALLOY,ORANGE
NAMES=('Flush square','Clip corners','Four bolts','Split clamp',
       'Cross plate','Steel lip','Twin ears','Two bolts')


def draw(b,v):
    def sleeve(z,d,side,w,h,mat):
        for s in (-1,1):
            b.box(s*(2+side/2),18,z,side,4,d,mat)
            b.box(0,22 if s>0 else 18-h,z,w,h,d,mat,
                  south=[('5' if s>0 else '3')*(w//2)+('4' if s>0 else '2')*(w//2)]*h)

    sleeve(0,5,1,6,1,ALLOY)
    def bolt(x,y=0):
        b.box(x,19+y,5,2,2,1,IRON,south='65 32')
    if v==0:
        sleeve(3.5,2,2,8,2,ORANGE)
    if v==1:
        sleeve(3.5,2,3,8,2,ORANGE)
        for s in (-1,1):
            b.box(0,24 if s>0 else 15,3.5,4,1,2,ORANGE)
    if v==2:
        sleeve(3.5,2,3,10,3,ORANGE)
        for s in (-1,1):
            for t in (-1,1): bolt(3*s,3*t)
    if v==3:
        for s in (-1,1):
            b.box(s*3,18,3.5,2,4,2,ORANGE)
            b.box(s*2.5,22,3.5,3,3,2,ORANGE)
        b.box(0,16,3.5,8,2,2,ORANGE)
        b.box(0,23,3.5,2,1,1,ALLOY)
        b.box(5,22,3.5,2,2,2,IRON,east='64 32')
    if v==4:
        sleeve(3.5,2,3,4,3,ORANGE)
    if v==5:
        sleeve(3,1,3,10,3,ORANGE)
        sleeve(4,1,2,8,2,ALLOY)
    if v==6:
        sleeve(3.5,2,1,6,2,ORANGE)
        for s in (-1,1):
            b.box(5.5*s,18,3.5,1,4,2,ORANGE)
            for y in (18,21): b.box(4*s,y,3.5,2,1,2,ORANGE)
    if v==7:
        sleeve(3.5,2,4,8,2,ORANGE)
        for s in (-1,1): bolt(4*s)
