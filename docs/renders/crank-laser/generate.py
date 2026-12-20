"""Compose the two studies without changing any game assets."""
import json, math, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'sensors'))
import compose
from compose import assemble
import gear,open_crank,barrel,laser_cases

WORK=Path('display/build/crank-laser')
compose.OUT=assemble.ART=WORK/'assets/models/parts'
compose.OUT.mkdir(parents=True,exist_ok=True)


def validate(m):
    sprites={key:rows for rows,key in assemble.SPRITES.items()}
    for e in m['elements']:
        x,y,z=[b-a for a,b in zip(e['from'],e['to'])]
        for f,s in e['faces'].items():
            w,h=(x,z) if f in ('up','down') else (y,z) if f in ('east','west') else (x,y)
            assert len(sprites[s])==h and all(len(row)==8*w for row in sprites[s]),(m['id'],e,f)
    assert len(m['connectors'])==2 and not m['quads']


def crank(module,v,key):
    b=compose.Model('red',key,module.STOPS[v])
    first,x,z=module.draw(b,v)
    m=b.data
    validate(m)
    boxes=m['elements']
    arm=boxes[first:]
    assert arm and all(p['from'][1]>=4 for p in arm)
    # Verify the actual full sweep against every fixed box. Each box sweeps
    # an annulus about the spindle, with radius spanning its nearest and farthest points.
    def span(p):
        x1,_,z1=p['from']
        x2,_,z2=p['to']
        return (math.hypot(max(0,x1-x,x-x2),max(0,z1-z,z-z2)),
                math.hypot(max(abs(x1-x),abs(x2-x)),max(abs(z1-z),abs(z2-z))))
    for a in arm:
        for fixed in boxes[:first]:
            if min(a['to'][1],fixed['to'][1])<=max(a['from'][1],fixed['from'][1]):
                continue
            near,far=span(a)
            lo,hi=span(fixed)
            assert far<=lo or near>=hi,(key,'sweep',a,fixed)
    radius=max(span(p)[1] for p in arm)
    print(key,module.NAMES[v],'sweep radius',round(radius,2),'axis',x,z)
    part='handle_'+key
    (compose.OUT/(part+'.json')).write_text(json.dumps(dict(id=part,elements=arm)))
    m['elements']=boxes[:first]
    m['movables']=[dict(part=part,at=[0,0,0],bindingType='rotate',channel='spin',
                        axis=[0,1,0],pivot=[x,0,z],degPerUnit=360)]
    b.write()
    return module.NAMES[v]


def laser(module,v,key):
    frames=[]
    for state in ('off','on'):
        stop=module.STOPS[v]
        b=compose.Model('white',key,stop)
        b.data['id']=key+'_'+state
        for side in (-1,1):
            b.print_on_board(side*(10+stop)/2,0,['x'*(11-stop)],{'x':'8094B2'})
        y,z=module.draw(b,v,state=='on')
        assert y%1==z%1==0.5 and y>4
        m=b.data
        validate(m)
        frames.append(([(p['from'],p['to']) for p in m['elements']],y,z))
        b.write()
    assert frames[0]==frames[1]
    return f'{module.NAMES[v]}\t{y}\t{z}'


def tilt():
    geometry=[]
    for state in ('off','on'):
        b=compose.Model('white','tilt_'+state,6)
        for side in (-1,1):
            b.print_on_board(side*8,0,['xxxxx'],{'x':'8094B2'})
        # Keep the hood's corners clear of the crossbar at every angle.
        laser_cases.fork(b,'green',1)
        m=b.data
        first=len(m['elements'])
        laser_cases.hood(b,laser_cases.LIT if state=='on' else laser_cases.RUBY,8)
        validate(m)
        geometry.append([(p['from'],p['to']) for p in m['elements']])
        head=m['elements'][first:]
        pivot=11.5
        radius=max(math.hypot(y-pivot,z) for p in head
                   for _,y,z in (p['from'],p['to']))
        for e in m['elements'][:first]:
            assert e['to'][1]<=pivot-radius or e['to'][0]<=-3.5 or e['from'][0]>=3.5
        part='hood_'+state
        (compose.OUT/(part+'.json')).write_text(json.dumps(dict(id=part,elements=head)))
        m['elements']=m['elements'][:first]
        m['movables']=[dict(part=part,at=[0,0,0],bindingType='rotate',channel='spin',
                            axis=[-1,0,0],pivot=[0,pivot,0],degPerUnit=1)]
        for bound in ('visual','collision'):
            m[bound]['from'][2]=-math.ceil(radius)
            m[bound]['to'][2]=math.ceil(radius)
            m[bound]['to'][1]=math.ceil(pivot+radius)
        b.write()
    assert geometry[0]==geometry[1]


def main():
    names=[]
    for family,draw,mods in [('crank',crank,(gear,open_crank)),('laser',laser,(barrel,laser_cases))]:
        for i,letter in enumerate('ABCDEFGH'):
            names.append(draw(mods[i//4],i%4,f'{family}_{letter}'))
    tilt()
    import dynamo
    dynamo.generate(validate)
    (WORK/'labels.tsv').write_text('\n'.join(names))
    (WORK/'sprites.json').write_text(json.dumps({key:rows for rows,key in assemble.SPRITES.items()}))
    src=Path('display/src/main/java/com/minecart/display/render/engine/InstancedShader.java').read_text()
    find='texel.rgb * shade(N, v_worldPos, sf)'
    assert src.count(find)==1
    (WORK/'InstancedShader.java').write_text(src.replace(find,
        'texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38))'))


if __name__=='__main__':
    main()
