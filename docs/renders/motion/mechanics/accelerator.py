"""Narrow pedal pads, vertical grip strips and low pivots.
https://tiltonracing.com/wp-content/uploads/600-Series-Pedal-Assemblies.pdf#page=3
https://tiltonracing.com/product/throttle-linkage-system/
"""
from math import radians,sin,cos
from materials import ALLOY,IRON,RUBBER

NAMES=('Long tread','Ribbed plate','Twin strips','Heel hinge',
       'Toe stop','Slotted arm','Offset pad','Rubber inset')
BASE='lime'
EYE=(62,45,100)


def foot(b):
    b.box(0,4,0,14,2,8,IRON)
    for s in (-1,1):
        b.box(s*5,6,0,2,6,6,ALLOY)
        b.box(s*6.5,8,0,1,2,2,IRON)
    b.box(0,8,0,8,2,2,IRON)


def lean(b,first,angle=23):
    # Rotate the complete plate around its horizontal hinge. A face carries
    # its entire original pixel grid into the tilted plane.
    a=radians(-angle)
    def turn(x,y,z):
        return [x,9+(y-9)*cos(a)-z*sin(a),(y-9)*sin(a)+z*cos(a)]
    order=dict(east=[1,3,7,5],west=[4,6,2,0],up=[6,7,3,2],
               down=[0,1,5,4],south=[4,5,7,6],north=[1,0,2,3])
    blocks=b.data['elements'][first:]
    for block in blocks:
        pts=[turn(*(block['to' if i>>j&1 else 'from'][j] for j in range(3)))
             for i in range(8)]
        for face,sprite in block['faces'].items():
            b.quad([pts[i] for i in order[face]],sprite)
    del b.data['elements'][first:]


def tread(b,x,y,w,h,v):
    # Solid pads, raised ribs and recesses on the same 1 px grid.
    mat=RUBBER if v in (0,3,6) else ALLOY
    def shade(i,j):
        if i==0 or j==0:return '5'
        if i==w-1 or j==h-1:return '2'
        if v==0 and i%3==2:return '1'
        if v==3 and j%3==2:return '1'
        if v==6 and j%3==1 and i%3==1:return '1'
        return '4' if i<=w//3 else '3'
    b.box(x,y,2,w,h,2,mat,south=[''.join(shade(i,j) for i in range(w)) for j in range(h)])
    if v in (1,5):
        for row in range(y+2,y+h-1,4):
            b.box(x,row,3.5,w-2,2,1,RUBBER)
    if v==2:
        for dx in (-2,2):
            b.box(x+dx,y+1,3.5,2,h-2,1,RUBBER)
    if v==4:
        b.box(x,y+h-2,4,w,2,2,IRON)
        b.box(x,y+1,3.5,w-2,h-4,1,RUBBER)
    if v==7:
        b.box(x,y+2,3.5,w-2,h-4,1,RUBBER)


def draw(b,v):
    foot(b)
    first=len(b.data['elements'])
    w=(8,10,8,10,10,10,8,8)[v]
    bottom=(13,16,14,12,15,18,17,15)[v]
    height=(19,15,18,20,16,14,14,16)[v]
    if v==5:
        for s in (-2,2):b.box(s,10,0,2,15,2,IRON)
    else:b.box(0,10,0,4,15,2,ALLOY if v in (0,6) else IRON)
    tread(b,2 if v==6 else 0,bottom,w,height,v)
    angle=30 if v==3 else 23
    # Even the bottom rear edge of the tilted pad clears both hinge cheeks.
    assert 9+(bottom-9)*cos(radians(angle))+sin(radians(angle))>12
    lean(b,first,angle)
