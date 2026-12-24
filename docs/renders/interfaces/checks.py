"""Final geometric checks plus linkages for implementers. Ranges are half open."""
from controls import intersects
from itertools import product

def check(m,parts):
    # Remove coincident corners of the button surround. No silhouette change.
    for e in m['s25']['elements'][8:10]:
        e['from'][0],e['to'][0]=-1.5,1.5
    for k,v in parts.items():
        b=m[k]['elements']
        for i,e in enumerate(b):
            for j,f in enumerate(b[:i]):
                if intersects(e,f['from'],f['to']):
                    assert e.get('translucent') and k in ('s18','s19','s20'),(k,i,j)
        for pin in v['contacts']:
            x,y,z=pin['stud']
            if pin['wideTop']:
                assert not any(intersects(e,(x-4.5,y+1,z-4.5),(x+4.5,y+5,z+4.5)) for e in b)
            else:assert pin['socket'] is not None
    # Local installation coordinates for vertical post sockets. Test both
    # the full insertion and the four retaining faces against the final mesh.
    def post(k,x,y,z,up=False):
        elements=m[k]['elements']
        lo,hi=(y-4,y) if up else (y,y+4)
        for e in elements:
            assert not intersects(e,(x-3,lo,z-3),(x+3,hi,z+3)),(k,x,y,z,e)
        for a,b in ((3,0),(-3,0),(0,3),(0,-3)):
            assert any(intersects(e,(x+a-.1,lo,z+b-.1),(x+a+.1,hi,z+b+.1)) for e in elements),k
        parts[k].setdefault('pillarMouths',[]).append(dict(at=[x,y,z],normal=[0,1 if up else -1,0],depth=4))
    for k,y in [('frame1',14),('ball_foot',14),('pivot_cap',27),('13',35),('21',28)]:post(k,0,y,0,True)
    for k,y in [('support_carrier',4),('journal_8',4),('journal_9',4),('rack_guide',8),('clip_s50',-1),('clip_s61',-1),('shelf',-10)]:
        post(k,0,y,0)
    for x,z in product((-12,12),repeat=2):
        post('14',x,16,z)
        post('48',x*5,-10,z)
    post('shaft2',0,0,-24)
    for z in (-24,24):post('5',0,0,z)
    for k in ('12','15','frame2','frame3','frame4'):
        post(k,0,26,0,True)
        if k not in ('12','frame2'):post(k,0,6,0)
        for sign in ([1,-1] if k=='15' else [1]):
            assert not any(intersects(e,(sign*8-2,13,-3),(sign*8+2,19,3)) for e in m[k]['elements'])
            parts[k]['pillarMouths'].append(dict(at=[sign*10,16,0],normal=[sign,0,0],depth=4))
    # Thrust support survives removal of the drive. Check full actuator travel.
    for i in range(13):
        ram=m['39']['elements']
        for e in ram[27:31]:
            a,b=e['from'].copy(),e['to'].copy()
            a[0]-=i
            b[0]-=i
            assert not any(intersects(f,a,b) for f in ram[:26]+ram[31:])
    def group(key,role,axis,centre,boxes,faces=()):
        part=m[key]
        for field,ranges in [('elements',boxes),('quads',faces)]:
            for a,b in ranges:assert 0<=a<b<=len(part[field]),(key,a,b)
        parts[key].setdefault('motionGroups',[]).append(dict(role=role,axis=axis,pivot=centre,elements=boxes,quads=faces))
    for k,y in [('f4',18),('f5',20)]:
        end=len(m[k]['elements'])
        group(k,'output','Y',[0,y,0],[(end-6,end)])
    group('16','pin','Z',[0,16,0],[(26,27)])
    group('32','index','Z',[0,20,0],[(52,56)])
    group('39','eye','X',[24,12,-6],[(27,31)])
    group('27','throw','Z',[0,6,23],[(17,19)])
    group('42','rod','Z',[12,6,-37],[],[(len(m['42']['quads'])-6,len(m['42']['quads']))])
    group('48','deck','Y',[0,-8,0],[(7,99)])
    for key in ('support_carrier','journal_8','journal_9'):
        group(key,'journal','Z',[0,20,0],[(19,27)],[(96,288)])
    for i,(x,z) in enumerate(product((-18,18),(-11,11))):
        group('21','journal','Z',[x,20,z],[(15+i*8,23+i*8)],[(96+288*i,288*(i+1))])
    group('shaft2','disc','Z',[0,16,0],[(32,42),(69,77)],[(0,256),(352,544)])
    group('shaft2','rear pad','Z',[0,9,-2],[(42,44)])
    group('shaft2','front pad','Z',[0,9,2],[(44,46)])
    # Friction stack halves meet at the central lining.
    rings=m['5']['quads'][:1648]
    split=next(i for i,q in enumerate(rings) if min(p[2] for p in q['corners'])>0)
    lining=next(i for i,q in enumerate(rings) if i>split and max(p[2] for p in q['corners'])<0)
    assert split*2==lining
    group('5','input','Z',[0,16,-24],[(0,8),(16,26),(36,51),(87,95)],[(0,split),(lining,1648),(1744,1936)])
    group('5','output','Z',[0,16,24],[(8,16),(26,36),(114,122)],[(split,lining),(2032,2224)])
    group('platform_top','deck','Y',[0,26,0],[(0,10)],[(0,760)])
    # An installed module must retain each contact even when a rotor turns.
    for k,p in parts.items():
        for a in p.get('motionGroups',[]):
            for start,end in a['elements']:
                for e in m[k]['elements'][start:end]:
                    assert all(e['from']!=[x-1.5,y,z-1.5] for x,y,z in
                               (pin['stud'] for pin in p['contacts'])),k
