"""Wide floor-mounted brake pads with horizontal anti-slip surfaces.
https://wilwood.com/pedals/pedallist
https://tiltonracing.com/wp-content/uploads/600-Series-Pedal-Assemblies.pdf#page=3
"""
from materials import IRON,ALLOY,RUBBER
from accelerator import foot,lean

NAMES=('Plain rubber','Twin ribs','Cast plate','Waffle pad','Twin arms',
       'Centre grip','Wide tread','Vertical ribs')
BASE='lime'
EYE=(54,46,100)


def draw(b,v):
    foot(b)
    first=len(b.data['elements'])
    w=(18,20,16,14,22,18,24,18)[v]
    h=(10,10,12,12,10,12,8,10)[v]
    bottom=17 if v!=6 else 16
    if v==4:
        for s in (-3,3):b.box(s,10,0,2,13,2,IRON)
    else:b.box(0,10,0,6 if v in (2,3) else 4,13,2,ALLOY)
    def ink(i,j):
        if i==0 or j==0:return '5'
        if i==w-1 or j==h-1:return '2'
        if v==3 and (i%3==1 or j%3==1):return '1'
        if v==2 and i%4 in (1,2) and j%4 in (1,2):return '2'
        if v in (0,6) and j%3==2:return '1'
        return '4' if i<w//3 else '3'
    m=RUBBER if v in (0,3,6) else ALLOY
    b.box(0,bottom,2,w,h,2,m,south=[''.join(ink(i,j) for i in range(w)) for j in range(h)])
    if v==1:
        for dy in (2,6):b.box(0,bottom+dy,3.5,w-2,2,1,RUBBER)
    if v==4:
        for dx in (-5,5):b.box(dx,bottom+1,3.5,8,h-2,1,RUBBER)
    if v==5:b.box(0,bottom+2,3.5,w-2,h-4,1,RUBBER)
    if v==7:
        for dx in (-6,-2,2,6):b.box(dx,bottom+1,3.5,2,h-2,1,RUBBER)
    lean(b,first,18)
