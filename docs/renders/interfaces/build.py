"""Produce model JSON, electrical ports and pillar dependencies from selected artwork."""
from pathlib import Path
import gzip,json,sys,re,hashlib
from copy import deepcopy
import carrier,controls,drive,electrical,support
HERE=Path(__file__).resolve().parent
CAT=HERE.parent/'catalog'
sys.path.insert(0,str(CAT))
import surface
OUT=HERE.parents[2]/'display/build/interfaces'
ASSETS=OUT/'assets/models/parts'
ASSETS.mkdir(parents=True,exist_ok=True)
original=json.loads(gzip.decompress((CAT/'models.json.gz').read_bytes()))
models={k:deepcopy(original['models']['view_'+k]) for k in original['items']}
atlas=original['sprites']
parts={}
views=[]
names=re.findall(r'^\| \[.*?\| \d+ \| (.*?) \|$',(CAT.parent/'motion/physics.md').read_text(),re.M)
rows=re.search(r'String\[\] keys=\{(.*?)\};',(CAT/'Physics.java').read_text(),re.S)[1]
physics=dict(zip(re.findall(r'\w+',rows),[n for group in names for n in group.split(', ')]))
assert len(physics)==60
platform_dir=OUT.parent/'platform'
atlas.update(json.loads((platform_dir/'sprites.json').read_text()))
def platform(key):
    return json.loads((platform_dir/'assets/models/parts'/(key+'.json')).read_text())

def register(key,name,contacts,note):
    assert key not in parts,key
    m=models[key]
    old=m['connectors']
    cap=list(support.studs(m))
    conns=[]
    pins=[]
    y={'48':-24,'s50':8,'s52':6,'s53':7,'s54':6}.get(key,4)
    base={'48':-28,'s50':8,'s52':4,'s53':4,'s54':4}.get(key,0)
    for i,(role,x,z) in enumerate(contacts):
        assert cap.count((x,y,z))==1,(key,x,y,z,cap)
        pad=[x-1.5,base,z-1.5]
        socket=any(e['from']==pad and e['to']==[x+1.5,base,z+1.5] for e in m['elements'])
        assert socket or key=='s50' or key.startswith('w') and i>=2,(key,i)
        if socket:
            def in_box(e,w):
                return controls.intersects(e,(x-w,base-1,z-w),(x+w,base,z+w))
            assert not any(in_box(e,1.5) for e in m['elements']),(key,i,'blocked')
            assert sum(in_box(e,2.5) for e in m['elements'])==4,(key,i,'rim')
        else:assert base==8 or i>=2
        top=not any(controls.intersects(e,(x-4.5,y+1,z-4.5),(x+4.5,y+5,z+4.5)) for e in m['elements'])
        assert socket or top,(key,i,'unreachable')
        pins.append(dict(signal=role,stud=[x,y,z],socket=[x,base,z] if socket else None,
                         wideTop=top,terminal=i))
        if i<len(old):
            c=old[i]
            assert c['at']==[x,base,z] and c['terminal']==i,(key,i,c)
        else:
            axis=[0,0,1 if z>=0 else -1] if z else [1 if x>=0 else -1,0,0]
            c=dict(at=[x,base,z],axis=axis,terminal=i,male=x>0)
        conns.append(c)
    assert len({tuple(pin['stud']) for pin in pins})==len(pins)==len({p['signal'] for p in pins})
    if pins and key not in ('s50','s52','s53','s54'):
        assert all((x-contacts[0][1])%12==(z-contacts[0][2])%12==0 for _,x,z in contacts)
    m['connectors']=conns
    if key=='s2':
        m['connectors']=[dict(at=[x,0,0],axis=[sign,0,0],terminal=i,male=i==1)
                         for i,(x,sign) in enumerate(((-9,-1),(10,1)))]
    requires=support.PATHS.get(key,['board'])
    if key.startswith('support_') and key!='support_carrier':requires=['frame0']
    parts[key]=dict(name=name,model='view_'+key,contacts=pins,requires=requires,usage=note)
    if key=='s2':parts[key]['holderPads']=m['connectors']
    if key in ('frame1','23','kart1','slide','bearing','railway1','29','platform_top'):
        h={'railway1':11,'29':38,'platform_top':31}.get(key,4)
        seats=[p for p in cap if p[1]==h]
        assert len(seats)==(4 if key=='platform_top' else 2),key
        parts[key]['mechanicalSnaps']=seats
    if key in physics:parts[key]['physics']=True
    if key.startswith('support_') and key!='support_carrier':parts[key]['example']=True
    if key in ('s17','s19'):parts[key]['stateOf']={'s17':'s16','s19':'s18'}[key]
    if key=='e22':parts[key]['mountOnly']=True
    if key in ('s52','s53','s54'):parts[key]['independentEnds']=True

def optical():
    for key,m in list(models.items()):
        if key.startswith(('base','panel','tube','setting','mirror','concave')):
            tilt=key.startswith('basetilt')
            single=tilt or key.startswith('basepan')
            roles=['GND','V+']+(['V' if tilt else 'H'] if single else ['H','V'])
            assert len(roles)==len(m['connectors'])
            contacts=[(roles[i],c['at'][0],c['at'][2]) for i,c in enumerate(m['connectors'])]
            register(key,original['items'][key][1].replace('_',' '),contacts,
                     'H commands pan. V commands tilt. Glass or tube clips into the supported yoke.')
        elif key.startswith('power'):
            support.PATHS[key]=['tube12']
            register(key,'Lens '+str(int(key[-1])-3),[],'Optical insert on the 12 px stand. Passive power marking.')
        elif key.startswith(('fibre','free','fit_')):
            support.PATHS[key]=['board']
            register(key,original['items'][key][1],[],'Retain both plugs on supported optical devices. No load through the cable.')
            if not key.startswith('fibre'):parts[key]['example']=True

def populate():
    drive.apply(models,register)
    controls.apply(models,register)
    electrical.apply(models,register)
    carrier.apply(models,register)
    support.build(models,register,physics,platform)
    optical()
    assert set(physics)<=parts.keys(),set(physics)-parts.keys()
    excluded=set(original['items'])-parts.keys()
    assert excluded==set('4 7 8 17 24 25 26 30 37 38 40 45 46 47 49 50 51 52 53 54 55 56 74 75 76 80 e15 e16 kart2 pickup'.split()),excluded
    import fittings
    fittings.apply(models,parts,register)
    support.validate(parts)
    for key in ('s5','s63'):
        parts[key]['usage']={'s5':'Retain rotor between the y10 and y11 faces of motor s4. Motor case carries thrust.',
                            's63':'Retain hub against the motor s6 bearing shoulder at y13. Small central pin drives only.'}[key]
    # A shallow thrust race takes the fan load instead of the motor pin.
    b=models['s6']['elements']
    b[-2]=controls.block(b[-2],0,12,0,5,1,5)
    import checks
    checks.check(models,parts)
    # No orphaned single-output mode. Three sensor inputs plus two drivers and a bus.
    def signals(k):return [p['signal'] for p in parts[k]['contacts']]
    assert signals('73')=='V+ IN1 IN2 IN3 GND OUT1 CLK DATA OUT2'.split()
    assert signals('s23')=='V+ EN GND D8 D4 D2 D1'.split()
    for k in ('f4','f5'):assert signals(k)==['V+','ANGLE','GND']
    for k in ('5','shaft2','39','48','16','27'):assert len(signals(k))==2
    print(len(parts),'entries,',sum(len(s['contacts']) for s in parts.values()),'studs')

if __name__=='__main__':populate()
