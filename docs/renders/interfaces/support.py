"""Positive mechanical mates. Electrical continuity and torque are never load paths."""
from copy import deepcopy

# Real source and seat, in local model coordinates. P means a retained structural
# pillar. Each list is conjunctive. Different entries can bind different instances.
P='frame0'
B='board'
C='support_carrier'
PATHS={
    'frame0':[], 'frame1':[P], 'frame2':[P], 'frame3':[P], 'frame4':[P],
    '12':[P], '13':['frame1'], '15':[P], '14':[P]*4, 'axle':['bearing'],
    '3':['rack_guide'], 'rod':['crank','slide'], '21':[P], '22':['pivot_cap'],
    'railway1':[B], '48':[P]*4, '42':['railway1'], '41':['railway1'],
    '43':['railway1'], '44':['railway1'], 'railway0':['railway1'],
    's2':['s1'], 's5':['s4'], 's63':['s6'], 's62':['s1'], 's56':['s57'],
    's58':['s57'], 's60':[B], 's61':[B], C:[P],
    's50':[B], 's52':[B], 's53':[B], 's54':[B],
    'platform_top':['14'], 'rack_guide':[P], 'pivot_cap':[P],
}
for k in 'road rail hub crank shaft0 shaft1 6 18 2'.split():PATHS[k]=[C]
for size in ('','1','2','4','5'):
    for k in ('gear','pulley'):PATHS[k+size]=[C]
    PATHS['belt'+size]=['pulley'+size]*2
PATHS.update({"5":[B,P,P],"shaft2":[B,P],"2":[C,C],"6":[C,C],"s57":["s20"],"s60":["e18"]})


NOTES={
 'frame0':'6×6 ends at y4 and 28. Seat each end 4 deep. Anchor to a foundation or a second retained structure.',
 'frame1':'Two passive anchors at x±12. Upward 6×6 seat at (0,14,0). Invert for the underside of a board.',
 'frame2':'6×6 mouths at (10,16,0) and (0,26,0). Fixed right angle.',
 'frame3':'Same as elbow plus (0,6,0). Lock all axes.',
 'frame4':'Uprights fixed. Side socket at (10,16,0) swivels about Y.',
 '15':'6×6 mouths at (±10,16,0) and (0,16±10,0). All fixed.',
 '12':'Elbow seat positions. Pin at (0,16,0) hinges about Z.',
 '13':'Lower 6×6 tenon y13..17 fits a structural shoe. Upper socket takes a pillar. Free joint, no electrical input.',
 '14':'Four A pillars seat to Y20. Mate platform_top on the y26 thrust face.',
 'axle':'4×4 along Z at (0,16,0). Locate in a supported journal or paired drive sockets. Transfers torque only.',
 'bearing':'6×6 clearance along Z at (0,16,0). Use a captive carrier for any driven load.',
 '18':'2×2 motor side at z−5, 4×4 output at z7. Retain body independently on carrier.',
 '6':'Two 4×4 mouths at z±15. Use a retained carrier on each articulated side.',
 'shaft0':'Both shaft ends meet at z0 in a retained sleeve.',
 '3':'Slide the 9-wide lower flange along X inside rack_guide. Limit travel to ±18.',
 'rod':'Retain both eyes on shoulder pins, centres 36 apart. No shaft support.',
 'crank':'Rear bearing carries crank. Offset pin at x8 drives rod.',
 'slide':'Two mechanical snaps at x±12 hold the guide. Retain rod on the carriage pin.',
 '21':'6×6 top seat. Use trapped journals at (±18,20,±11) to carry train wheels.',
 '22':'Retain the 6×6 opening on pivot_cap at (0,20,0). Permanent magnet, passive release.',
 '23':'Mount beyond the last sleeper, buffer facing the centreline.',
 '29':'Two upper studs at (−11,38,0) and (1,38,0) under the chassis. Fork carries the wheel.',
 'kart1':'Retain both strip sockets on the vehicle board edge.',
 'railway1':'A post with F foot. Bottom sockets at x±12, y7. Support sleeper underside at y51.',
 'railway0':'Stand under centre pair of ties. Local underside y4. Preserve 39 px gauge.',
 '41':'Stand under the central sleeper, tangent to curve. Local underside y4.',
 '42':'Support the common bearer pair at X ±6.',
 '43':'Stand under a through pair of sleepers away from the frog. Local underside y4.',
 '44':'Mount the flat trestle feet on stand caps at y0. Keep the inclined railheads continuous.',
}
for k in ('road','rail','hub','2','shaft1','gear','pulley'):
    NOTES[k]='Seat on a captive carrier at the local Z axis through (0,20,0).'
NOTES['rail']+=' On bogies use the journal inserts, flanges inward.'
NOTES['belt']='Seat on two retained pulleys of matching diameter. Remove or slacken if either support is lost.'

def studs(m):
    for e in m['elements']:
        if [b-a for a,b in zip(e['from'],e['to'])]==[3,1,3]:
            x,y,z=e['from']
            yield (x+1.5,y,z+1.5)

def build(models,register,physics,platform):
    # The earlier catalog includes two demonstration pulleys on each belt and
    # an example section on the track stand. Never ship them as welded parts.
    for suffix in ('','1','2','4','5'):
        d=models['pulley'+suffix]
        b=models['belt'+suffix]
        for k in ('elements','quads'):
            assert len(b[k])>=2*len(d[k])>0
            del b[k][-2*len(d[k]):]
    assert len(models['railway1']['elements'])==72
    del models['railway1']['elements'][36:]
    models['14']=platform('frame')
    models['platform_top']=platform('top_3')
    register('platform_top','D rotating deck',[],
             '4×4 input at y16, depth 8. Four load studs (±6,31,±6). Captive on frame even with drive removed.')
    # Billet cut from the original blue foot. Texture dimensions are rebaked on export.
    def box(m,x,y,z,w,h,d,metal=False):
        donor=models['frame0']['elements'][0] if metal else models['frame1']['elements'][15]
        e=deepcopy(donor)
        e.update({'from':[x-w/2,y,z-d/2],'to':[x+w/2,y+h,z+d/2]})
        m['elements'].append(e)
    def seat(m,y,up):
        box(m,0,y-1 if up else y+4,0,8,1,8)
        for s in (-1,1):
            box(m,0,y,s*3.5,8,4,1)
            box(m,s*3.5,y,0,1,4,6)
    def fresh(key):
        m=models[key]=deepcopy(models['frame0'])
        m['elements']=[]
        return m
    g=fresh('rack_guide')
    seat(g,8,False)
    del g['elements'][0]  # Replace the narrow seat floor with the saddle.
    box(g,0,12,0,12,1,13)
    for s in (-1,1):
        box(g,0,13,5.5*s,12,4,2)
        box(g,0,15,3*s,12,2,3,True)
    register('rack_guide','Rack saddle',[],'6×6 downward socket y8..12. Twin lips trap rack 3 while its web slides.')
    c=fresh('pivot_cap')
    seat(c,23,True)
    box(c,0,17,0,4,5,4,True)
    box(c,0,16,0,8,1,8)
    register('pivot_cap','Drawbar retainer',[],'6×6 seat y23..27. Captive internal pivot between shoulder plates, no torque port.')
    # The old 25° posed pin was the same width as a shaft. Use a neutral
    # structural socket on the crown, keeping the selected octagonal ball.
    ball=models['13']
    assert len(ball['quads'])==370
    del ball['quads'][-6:]
    box(ball,0,27,0,4,3,4,True)
    seat(ball,31,True)
    for k,name in physics.items():
        if k in NOTES: register(k,name,[],NOTES[k])
    for key in ('gear','pulley','belt'):
        for n,scale in [(1,1),(2,2),(4,4),(5,5)]:
            register(key+str(n),physics[key]+' '+str((8 if key=='gear' else 12)*scale),[],NOTES[key])

def validate(parts):
    # Directed dependency graph. A self-supporting loop is never a foundation.
    rules={B:[P],**{k:v['requires'] for k,v in parts.items()}}
    alternatives={B:[['frame1'],['platform_top']],**{k:v['alternativeSupports'] for k,v in parts.items() if 'alternativeSupports' in v}}
    def options(k):return [rules[k],*alternatives.get(k,[])]
    def grounded(k,chain=()):
        assert k not in chain,chain
        assert k!='axle' or not chain,chain
        if k==P:return True
        assert all(options(k)),k
        return all(grounded(dep,(*chain,k)) for hosts in options(k) for dep in hosts)
    for k in parts:assert grounded(k)
    assert rules['14']==[P]*4 and rules['platform_top']==['14']
    assert all('axle' not in hosts for hosts in rules.values())
    # A placement validator must count different mates and reject detached cycles.
    def valid(nodes,anchors):
        reached=set(anchors)
        assert all(nodes[n][0]==P for n in anchors)
        for _ in nodes:
            for n,(key,parents) in enumerate(nodes):
                if n in reached or key==P:continue
                if len(set(parents))!=len(parents) or not set(parents)<=reached:continue
                if any(sorted(nodes[i][0] for i in parents)==sorted(rule) for rule in options(key)):reached.add(n)
        return len(reached)==len(nodes)
    fixture=[(P,[])]*4+[('14',[0,1,2,3]),('platform_top',[4])]
    assert valid(fixture,range(4)) and not valid(fixture,range(3))
    assert not valid(fixture[:4]+[('14',[0,1,2,2])],range(4))
    assert valid([(P,[]),(C,[0]),('gear',[1])],[0])
    assert not valid([(P,[]),(B,[0]),('bearing',[1]),('axle',[2]),('gear',[3])],[0])
    assert not valid([(B,[1]),('frame1',[0])],[])

    # Full D fixture including the lower servo, drive and supported upper board.
    stack=fixture+[(B,[5]),(B,[0]),('f5',[7]),('axle',[8,5])]
    assert valid(stack,range(4)) and valid(stack[:-1],range(4))
    assert not valid(stack[:-1],range(3))
    assert not valid([(P,[]),(C,[0]),('road',[1])],[0])
    assert valid([(P,[]),(C,[0]),('hub',[1]),('road',[2])],[0])
    assert valid([(P,[]),('21',[0]),('hub',[1]),('rail',[2])],[0])
    assert not valid([(P,[]),(C,[0]),('pulley',[1]),('belt',[2])],[0])

    assert valid([(P,[]),(B,[0]),('ball_foot',[1]),('13',[2])],[0])
    assert not valid([(P,[]),('frame1',[0]),('13',[1])],[0])
    seats=parts['21']['hubSeats']
    assert len({tuple(a['at']) for a in seats})==4 and all(a['capacity']==1 for a in seats)
    for k,seat in [('2','journal_8'),('6','journal_9')]:
        assert valid([(P,[]),(P,[]),(seat,[0]),(seat,[1]),(k,[2,3])],[0,1])
        assert not valid([(P,[]),(P,[]),(C,[0]),(C,[1]),(k,[2,3])],[0,1])
