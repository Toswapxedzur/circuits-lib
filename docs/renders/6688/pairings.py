"""The case from the header photo and three fit studies, using the actual component geometry."""
import drive
import fans
import optics
import stands
from model import Part, translated

PARTS = {
    'storage': ('Storage case', 'loose', 11),
    'support': ('Assembled stand', 'loose', 11),
    'plume': ('Tree in holder', 'loose', 11),
    'mounted': ('Rotor on motor', 'white', 11)
}

CLEAR = '5183AA9F 7599B5AE 8EBBD4A2 A3D7EC4B C4E6F766 D1EFFFA8 F6FFFFD6'


def storage(b,v):
    # Frosted lid on a deep blue tub. The dividers carry a few loose snap parts.
    b.box(0,4,0,55,3,39,'blue')
    b.box(0,7,0,57,12,41,'blue')
    b.box(0,19,0,59,1,43,'iron')
    b.box(0,20,0,57,1,41,'white')
    for s in (-1,1):
        b.box(s*29,20,0,1,4,41,'blue')
        b.box(0,20,s*21,59,4,1,'blue')
    # A compartment tray reduced to icon scale. Only the case is shown at this scale.
    for i,x in enumerate((-18,0,18)):
        for j,z in enumerate((-12,0,12)):
            mat = ('red','blue','green','amber','blue','white','green','red','blue')[3*i+j]
            b.box(x,21,z,15,2,7,mat)
            for k in (-5,5):
                b.box(x+k,23,z,3,1,3,'steel')
            if i==j:
                b.box(x,23,z,5,1,5,'black')
    for s in (-1,1):
        b.box(9*s,21,0,1,3,41,'white')
    b.box(0,24,0,61,2,45,CLEAR)
    if v==0:  # Full clear lid, deep black end clips and an inset pull.
        for s in (-1,1):
            b.box(29*s,26,0,3,2,25,'black')
            b.box(31*s,15,0,1,11,25,'black')
        b.box(0,12,21,17,5,1,'iron')
        b.box(0,16,22,17,1,1,'steel')
    elif v==1:  # Twin trays with recessed coloured latches.
        for s in (-1,1):
            b.box(0,26,s*21,59,1,3,'white')
            b.box(s*29,26,0,3,1,39,'white')
            b.box(s*15,17,23,7,10,1,'gold')
            b.box(s*15,27,21,7,1,3,'gold')
            b.box(s*29,11,0,1,2,41,'iron')
        b.box(0,11,21,59,2,1,'iron')
        b.box(0,26,0,3,1,39,'white')
    elif v==2:  # Carry bridge over the lid and two metal catches.
        for s in (-1,1):
            b.box(s*12,26,0,3,6,5,'iron')
            b.box(s*17,16,23,5,10,1,'steel')
            b.box(s*17,26,21,5,1,5,'steel')
        b.box(0,32,0,27,3,5,'black')
        b.box(0,35,0,17,1,5,'blue')
    else:  # Hard corners and two pull-out drawers under a cross-braced lid.
        for s in (-1,1):
            for t in (-1,1):
                b.box(s*25,7,t*21,7,12,1,'iron')
                b.box(s*29,7,t*17,1,12,7,'iron')
            b.box(s*21,26,0,3,2,45,'blue')
        for y in (7,13):
            b.box(0,y,21,41,5,1,'blue')
            b.box(0,y+2,22,13,2,1,'white')
        b.box(0,26,0,39,1,3,'blue')


def draw(b,key,v):
    if key=='storage':
        storage(b,v)
        return
    if key=='support':
        stands.foot(b,v)
        class Vertical:
            def box(self,x,y,z,w,h,d,material,**faces):
                # The shaft turns upright. Re-light the sides in world space.
                b.box(z,x+31.5-w/2,y+h/2-11.5,d,w,h,material)
        stands.shaft(Vertical(),v)
        loose = Part('head')
        stands.head(loose,v)
        offset = (0,43,-4)
    elif key=='plume':
        optics.holder(b,v)
        loose = Part('tree')
        optics.tree(loose,v)
        offset = (0,[21,20,18,23][v]-4-optics.PLUGS[v][-1],0)
    else:
        drive.motor(b,v)
        loose = Part('rotor')
        fans.rotor(loose,v)
        offset = ([0,4,0,3][v],[13,16,18,12][v]-4,0)
    b.data['elements'].extend(translated(e,*offset) for e in loose.data['elements'])
    for quad in loose.data['quads']:
        quad['corners'] = [[u+t for u,t in zip(p,offset)] for p in quad['corners']]
        b.data['quads'].append(quad)
