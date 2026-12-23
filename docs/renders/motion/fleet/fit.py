"""Compose four static examples from the selected editable parts at native scale."""
import rims, drive, caps
from materials import BLUE, CHALK, ALLOY, IRON
from automation import bogie
import railtable, overhead, railbridge, flatcar, container, mast, fork, pallet
import wing, aileron, tailplane, fin, airframe, airscrew, undercarriage
import skids, boom, swash, mainrotor, tailrotor


def place(b,part,v=0,x=0,y=0,z=0,mirror=None,**kwargs):
    local=type(b)('piece')
    part.draw(local,v,**kwargs)
    for e in local.data['elements']:
        if mirror is not None:
            i=mirror
            e['from'][i],e['to'][i]=-e['to'][i],-e['from'][i]
            a,c=(('east','west'),('up','down'),('south','north'))[i]
            f=e['faces']
            if a in f and c in f:f[a],f[c]=f[c],f[a]
        for key in ('from','to'):
            e[key]=[a+d for a,d in zip(e[key],(x,y,z))]
        b.data['elements'].append(e)
    for q in local.data['quads']:
        if mirror is not None:
            for p in q['corners']:p[mirror]*=-1
            q['corners']=[q['corners'][i] for i in (1,0,3,2)]
        for p in q['corners']:
            p[0]+=x
            p[1]+=y
            p[2]+=z
        b.data['quads'].append(q)


def freight(b):
    place(b,railbridge,7,length=180)
    wagon(b)


def wagon(b):
    place(b,flatcar,y=6)
    place(b,container,y=6+flatcar.DECK)
    for pivot in (-42,42):
        place(b,bogie,x=pivot,y=6)
        for x in (pivot-18,pivot+18):
            place(b,drive,x=x,y=10)
            for s in (-1,1):
                for module in (rims,caps):
                    place(b,module,7 if module==caps else 0,x,6,s*19.5,2 if s<0 else None,
                          **({'train':True} if module==rims else {}))


def lift(b):
    place(b,mast)
    place(b,fork,5,y=10,z=9)
    place(b,pallet,y=5,z=67)


def trainer(b):
    place(b,airframe,4)
    for mirror in (None,0):
        place(b,wing,y=5,z=-12,mirror=mirror)
        place(b,aileron,y=5,z=-12,mirror=mirror)
    place(b,tailplane,y=4,z=36)
    place(b,fin,1,y=6,z=36)
    # A quarter turn of the propeller leaves the square hub unchanged.
    first=len(b.data['quads'])
    place(b,airscrew,5,z=-42)
    for q in b.data['quads'][first:]:
        for pt in q['corners']:pt[0],pt[1]=-pt[1],pt[0]
    b.box(0,-2,-40,4,4,8,ALLOY)
    # Twin wheels and a simple tail skid. The saddle accepts the top stud.
    place(b,undercarriage,y=-33,z=-17,radius=7)
    for s in (-1,1):
        b.box(s*4,-6,-17,4,1,8,BLUE)
        b.box(0,-6,-17+s*3,4,1,2,BLUE)
    b.box(0,-10,32,3,8,3,ALLOY)
    b.box(0,-12,35,3,2,9,IRON)


def heli(b):
    place(b,skids)
    # Simple fixture to join the skids, vertical mast and tail clamp.
    for z in (-12,12):
        for s in (-1,1):
            b.box(s*4,17,z,4,1,8,BLUE)
            b.box(0,17,z+s*3,4,1,2,BLUE)
    b.box(0,18,0,16,3,34,BLUE)
    b.box(0,21,0,16,10,34,CHALK)
    for side in (-1,1):
        b.box(8.5*side,22,0,1,2,34,'red')
        b.box(8.5*side,25,-10,1,5,10,IRON)
    b.box(0,21,-20,12,8,6,CHALK)
    b.box(0,23,-24,8,3,2,IRON)
    b.box(0,31,0,13,4,21,IRON)
    b.box(0,35,0,4,20,4,ALLOY)
    place(b,swash,y=38)
    place(b,mainrotor,2,y=52)
    place(b,boom,1,y=26,z=47)
    place(b,tailrotor,x=10,y=26,z=77)
    b.box(4,24,77,16,4,4,ALLOY)


def examples(assembly):
    for fn,eye,zoom in [(freight,(63,58,135),4),(lift,(95,42,90),6),
                        (trainer,(76,67,-92),6),(heli,(124,54,-65),6)]:
        key=fn.__name__
        b=assembly(key+'_0')
        b.limits=(125,125,180)
        fn(b)
        b.finish()
        print('fit',key,zoom)
        yield '\t'.join(map(str,['fit',key,key,*eye,zoom]))


def route_checks(assembly):
    """Check the larger settings used when 49A takes a full-height 51A."""
    for deck,option,settings in [(railtable,3,dict(length=168)),
                                 (overhead,2,dict(clearance=96))]:
        b=assembly('clearance_'+deck.__name__)
        wagon(b)
        high=max(e['to'][1] for e in b.data['elements'])
        extent=max(e['to'][0] for e in b.data['elements'])
        if deck is overhead:assert 14+settings['clearance']-high >= 8
        else:assert settings['length']/2-extent >= 6
        place(b,deck,option,**settings)
        b.finish()
        print('wagon',deck.__name__,settings)
