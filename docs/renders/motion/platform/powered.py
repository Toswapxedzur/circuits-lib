"""D on four posts above a fixed square-output version of servo F."""
from itertools import product
from math import hypot
from materials import BLUE, ALLOY, IRON
import plain, torque, column

def make(api):
    model,preview=api.model,api.preview
    shift=preview.model.translated
    def solids(b):return b.data['elements']
    def rail(b,x,y,z,*args):
        start=len(solids(b))
        api.rail(b,x,y+48,z,*args)
        solids(b)[start:]=[shift(e,0,-48,0) for e in solids(b)[start:]]
    # F keeps the heavy case and three contacts. Move the body back by two
    # pixels and centre its output so the shaft lines up with a board hole.
    case=model('servo')
    f=api.fleet.Mounted('fixture_F','radio:orange')
    start=len(solids(f))
    torque.draw(f,5,False)
    for i,e in enumerate(solids(f)):
        if i>=start and e['from'][1]>=18:continue
        solids(case).append(shift(e,0,-44,6 if i<start else 4))
    # Draw the bearing cap in local coordinates before lowering it.
    def box(b,x,y,z,w,h,d,colour):
        b.box(x,y+48,z,w,h,d,colour)
        solids(b)[-1]=shift(solids(b)[-1],0,-48,0)
    box(case,0,-26,0,8,1,8,'black')
    assert len([e for e in solids(case) if e['from'][1]==-40 and e['from'][2]==10.5])==3
    head=model('output')
    box(head,0,-25,0,6,1,6,ALLOY)
    rail(head,0,-24,0,8,4,8,'gold',4)
    # Shade only the four inner walls so the opening stays visible from above.
    for e,side in zip(solids(head)[1:],('south','east','north','west')):
        width=8 if side in ('south','north') else 4
        e['faces'][side]=preview.assemble.sprite([[shade+'FF']*width for shade in
            ('C08129','995915','733C12','542817')],side)
    # An index on the rim makes the angular position legible.
    box(head,-5,-23,0,2,2,4,'gold')
    base=model('foundation')
    plain.tile(base,5,3,False,-30,-18,'cloud')
    base.data['elements']=[shift(e,0,-51,0) for e in solids(base)]
    # One fixed intermediate board with a square hole in place of its centre stud.
    frame=model('support')
    art=plain.surface(60,36,'cloud')
    for x,z,w,d in [(0,-10.5,60,15),(0,10.5,60,15),(-16.5,0,27,6),(16.5,0,27,6)]:
        i,j=int(x+30-w/2),int(z+18-d/2)
        patch=[r[i:i+w] for r in art[j:j+d]]
        frame.box(x,-10,z,w,2,d,plain.BLUE,up=(patch,plain.ramp(False,True)))
    assert all(max(e['from'][0],-e['to'][0],e['from'][2],-e['to'][2])>=3 for e in solids(frame))
    assert hypot(2,2)<3
    for x,z in product(range(-24,25,12),(-12,0,12)):
        if x==z==0:continue
        if abs(x)==abs(z)==12:
            frame.box(x,-8,z,8,4,8,BLUE)
            rail(frame,x,-4,z,8,4,8,BLUE,6)
        else:frame.box(x,-8,z,3,1,3,plain.BLUE)
    for x in (-24,24):
        post=api.fleet.Assembly('spacer')
        column.draw(post,0)
        solids(frame).extend(shift(e,x,-42,0) for e in solids(post))
        rail(frame,x,-45,0,8,1,8,BLUE,4)
        box(frame,x,-44,0,8,6,8,BLUE)
        rail(frame,x,-38,0,8,4,8,BLUE,6)
        rail(frame,x,-18,0,8,4,8,BLUE,6)
        box(frame,x,-14,0,8,4,8,BLUE)
    shaft=solids(api.models['drive'])
    assert api.separate(shaft,solids(head))
    assert sum(api.connected([e,*shaft]) for e in solids(head))==5
    # The body remains below the rotating flange, independently of angle.
    assert max(e['to'][1] for e in solids(case))==-25
    assert hypot(6,4)<20
    fixed=sum([solids(m) for m in (base,case,frame,api.models['frame'])],[])
    moving=solids(head)+shaft+solids(api.models['top_3'])
    assert api.separate(fixed,moving)
    assert api.separate(solids(api.models['load']),moving)
    for i,e in enumerate(fixed):
        if all(a<b for a,b in zip(e['from'],e['to'])):
            assert api.separate([e],fixed[:i]),e
    assert api.connected(fixed)
    print('D with servo F: aligned square sockets, shaft and support board checked.')
