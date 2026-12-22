"""Build the six comparisons and isolate each servo horn for the motion study."""
from pathlib import Path
from importlib import import_module
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from studies import Study,preview,connected,separate
sys.path.insert(0,str(HERE.parent/'octagon'))
import drive
sys.path.insert(0,str(HERE))
WORK=Path('display/build/field')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
GROUPS={
    'colour':('Light colour','panel:teal','5 snaps   /   Red, green, blue'),
    'rangefinder':('Optical distance','radio:teal','3 snaps   /   Distance'),
    'wind':('Wind speed','radio:teal','3 snaps   /   Speed'),
    'pressure':('Air pressure','radio:teal','3 snaps   /   Pressure'),
    'compact':('Compact servo','radio:orange','3 snaps   /   Target angle'),
    'torque':('Heavy-duty servo','radio:orange','3 snaps   /   Target angle'),
}


def bounds(e):
    return tuple(e['from']+e['to'])


def turn(e,pivot):
    x,y,z=pivot
    a,l,c,d,h,f=bounds(e)
    if l<y:
        assert h<=y
        return bounds(e)
    return x+c-z,l,z+x-d,x+f-z,h,z+x-a


def moving_parts(name,elements,index,pivot,axis):
    # At every axial slice the complete swept circle must clear the housing.
    axial='XYZ'.index(axis)
    def radii(e):
        near=far=0
        for k,c in enumerate(pivot):
            if k==axial: continue
            near+=max(0,e['from'][k]-c,c-e['to'][k])**2
            far+=max(abs(e['from'][k]-c),abs(e['to'][k]-c))**2
        return near,far
    for fixed in elements[:index]:
        for e in elements[index:]:
            if e['from'][axial]>=fixed['to'][axial] or e['to'][axial]<=fixed['from'][axial]:
                continue
            r,s=radii(fixed)
            a,b=radii(e)
            assert s<=a or b<=r,(name,bounds(fixed),bounds(e),r,s,a,b)
    for part,pieces in (('base',elements[:index]),('rotor',elements[index:])):
        assert connected(pieces), (name,part)
        layer=Study(name+part)
        layer.data['elements']=pieces
        layer.finish()
    return ','.join(map(str,(*pivot,axis)))


def check_socket(elements,pivot):
    # Stand shaft A on its end on the flange, touching all four inner faces.
    shaft=Study('shaft')
    drive.draw(shaft,0)
    bar,=shaft.data['elements']
    w,d,length=[b-a for a,b in zip(bar['from'],bar['to'])]
    x,y,z=pivot
    placed={'from':[x-w/2,y+1,z-d/2],'to':[x+w/2,y+1+length,z+d/2]}
    assert separate(elements,[placed])
    assert sum(connected([placed,e]) for e in elements)==5


def build(key):
    title,base,info=GROUPS[key]
    servo=base.endswith('orange')
    artist=import_module(key)
    assert len(artist.NAMES)==len(set(artist.NAMES))==8
    shapes=set()
    pivots=[]
    for i in range(8):
        name=key+'_'+str(i)
        b=Study(name,base)
        elements=b.data['elements']
        first=len(elements)
        studs=[e for e in elements if e['from'][1]==4]
        assert len(studs)==(5 if key=='colour' else 3)
        if servo:
            pivot=artist.draw(b,i,False)
            pose=Study(name+'q',base)
            assert artist.draw(pose,i,True)==pivot
            pose.finish()
            assert sorted(turn(e,pivot) for e in elements)==sorted(map(bounds,pose.data['elements']))
            index=next(j for j,e in enumerate(elements) if e['from'][1]>=pivot[1])
            if key=='torque' and i==2:
                check_socket(elements,pivot)
                check_socket(pose.data['elements'],pivot)
            pivots.append(moving_parts(name,elements,index,pivot,'Y'))
        elif key=='wind':
            index,pivot,axis=artist.draw(b,i)
            pivots.append(moving_parts(name,elements,index,pivot,axis))
        else:
            artist.draw(b,i)
        b.finish()
        assert connected(elements),name
        shape=tuple(sorted(map(bounds,elements[first:])))
        assert shape not in shapes,name
        shapes.add(shape)
        for e in elements[first:]:
            for xyz in (e['from'],e['to']):
                x,y,z=xyz
                assert x%1==z%1==.5 and y%1==0,(name,xyz)
    print(title,len(shapes),'distinct drawings',len(pivots),'moving assemblies')
    return '\t'.join([key,title,info,*artist.NAMES,*pivots])


if __name__=='__main__':
    preview.write_preview(WORK,[build(k) for k in (sys.argv[1:] or GROUPS)])
