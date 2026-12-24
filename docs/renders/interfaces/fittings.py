"""Hardware for mounting accessories and trackside modules."""
import carrier,controls,support

def apply(m,parts,register):
    def add(key,name,note,hosts):
        m[key]=carrier.empty()
        support.PATHS[key]=hosts
        register(key,name,[],note)
        return m[key]
    def block(model,*dims):
        model['elements'].append(controls.block(m['frame1']['elements'][15],*dims))
    # The fitted double-ended drives must be built from the actual shorter
    # and longer journals. Keep the posts on the four-pitch grid.
    for key,face,span in [('2',8,32),('6',9,30)]:
        seat='journal_'+str(face)
        m[seat]=carrier.carrier(m,False,face=face)
        carrier.check_bore(m[seat])
        assert max(p[2] for q in m[seat]['quads'] for p in q['corners'])==face
        assert 2*face+span==48 and m[key]['visual']['to'][2]*2==span
        support.PATHS[seat]=['frame0']
        register(seat,'Pillar bearing '+str(face),[],f'Captive journal. Z axis through (0,20,0), nose Z {face}.')
        parts[key].update(requires=[seat,seat],carrierCentres=[[0,20,0],[0,20,48]],rotorCentre=[0,20,24])
        parts[seat]['noseZ']=face
    parts['support_carrier']['noseZ']=8.5
    # A board-backed copy of F keeps its mouth free for the joint tenon.
    from copy import deepcopy
    m['ball_foot']=deepcopy(m['frame1'])
    support.PATHS['ball_foot']=['board']
    register('ball_foot','Ball joint shoe',[],'Fix both sockets to an already supported board. Reserve the top mouth for 13.')
    parts['ball_foot']['mechanicalSnaps']=[[-12,4,0],[12,4,0]]
    parts['13'].update(requires=['ball_foot'],offsetOnFoot=[0,-3,0])
    assembly=carrier.empty()
    carrier.place(assembly,m['13'],y=-3)
    assert assembly['elements'][0]['from'][1]==10
    assert not any(controls.intersects(e,t['from'],t['to']) for e in assembly['elements'] for t in m['ball_foot']['elements'])
    # A split motor shelf. Studs end at y0. Mates with an A post on a foot at y−40.
    shelf=add('shelf','Point motor shelf','Register the two passive top studs under motor 27. Seat the pillar from y−10 to −6.', ['frame0'])
    block(shelf,0,-2,0,33,1,9)
    block(shelf,0,-6,0,10,4,8)
    carrier.place(shelf,dict(elements=m['frame1']['elements'][17:23]),y=-20)
    for x in (-12,12):
        block(shelf,x,-1,0,3,1,3)
    parts['shelf']['mechanicalSnaps']=[[-12,-1,0],[12,-1,0]]
    motor=m['27']
    # Replace the two overlapping pins with a single flush shoulder at z−37.
    # Stroke is towards the motor. The bolt and rod faces stay mated.
    rail=m['42']
    assert [10,8,-37] in rail['quads'][-12]['corners']
    del rail['quads'][-6:]
    arm=motor['elements']
    arm[16]['to'][2]-=2
    for e in arm[17:19]:
        for field in ('from','to'):e[field][2]-=2
    arm[18]['from'][2]=22
    arm[18]['to'][2]=23
    assert arm[17]['to'][2]-60==-37
    assert arm[17]['from'][1]<6<arm[17]['to'][1] and arm[17]['from'][0]<0<arm[17]['to'][0]
    assert not any(controls.intersects(e,t['from'],t['to']) for t in shelf['elements'] for e in arm)
    parts['27'].update(requires=['shelf'],usage='Coil pulls the shoulder 6 px toward the motor. Return spring restores the branch. Retain to 42 at Z −37, X 12.')
    parts['42']['usage']='Centre stand under x±6 ties. Shelf and motor origin (12,0,−60). Link shoulder to throw rod at (12,6.5,−37). Lock under train.'
    parts['42']['actuator']={'key':'27','at':[12,0,-60],'shelf':'shelf','direction':[0,0,-1],'travel':6}
    # The inclined trestles must land on *both* pads of stand A.
    for e in m['44']['elements'][::2]:
        e['from'][2],e['to'][2]=-22,22
    for pad in m['railway1']['elements'][34:36]:
        assert min(pad['to'][2],22)-max(pad['from'][2],-22)==7
    parts['44']['usage']='Lock middle foot to both stand pads at Y0. Each pad overlaps the foot by 7 px. Optional end stands at X ±48.'
    # Complete the insert with the far rail at the same height and gauge.
    counter=m['28']
    seg=counter['elements'][21:27]
    carrier.place(counter,dict(elements=seg[3:]),z=39)
    for x in (-6,6):block(counter,x,4,17.5,3,4,33) # clear all three lead columns
    parts['28']['usage']='Replace 36 px of straight track. Rail centres z−7.5 and +31.5. Mount on a pillar-backed board with socket datum y0. Left then right gives a positive pulse.'
    assert seg[5]['from'][1]==counter['elements'][33]['from'][1]
    # Operate the handheld probe loose, or dock it in the same insulated clip
    # as the magnet. Neither accessory creates a structural connection via wire.
    for key,w in [('s50',5),('s61',21)]:
        clip=add('clip_'+key,'Probe clip' if w==5 else 'Magnet clip',
            'Local coordinates match the accessory. Seat a 6×6 pillar at y−1..3. Capture the body between the cheeks.', ['frame0'])
        block(clip,0,3,0,8,1,w+2)
        for s in (-1,1):
            block(clip,3.5*s,-1,0,1,4,6)
            block(clip,0,-1,3.5*s,8,4,1)
            block(clip,0,4,s*(w+1)/2,6,3,1)
        parts[key]['requires']=['clip_'+key]
        parts[key]['usage']+=' Retain in the matching insulated clip when placed.'
        assert not any(controls.intersects(e,t['from'],t['to']) for e in m[key]['elements'] for t in clip['elements'])
    # Replace the four plain clearance holes in A with captive running journals.
    bogie=carrier.empty()
    carrier.place(bogie,dict(elements=m['21']['elements'][16:]))
    block(bogie,0,23,0,6,1,6)
    for x,z in ((x,z) for x in (-18,18) for z in (-11,11)):
        end=carrier.empty()
        carrier.insert(end,-3,3,False)
        carrier.place(end,carrier.sleeve(m,6,6))
        carrier.place(bogie,end,x=x,z=z,reverse=z<0)
    m['21']=bogie
    parts['axle']['alternativeSupports']=[['support_carrier'],['21'],['5'],['shaft2'],
                                          ['f4','platform_top'],['f5','platform_top']]
    parts['hub']['alternativeSupports']=[['21']]
    parts['21']['hubSeats']=[dict(at=[x,20,s*17],axis=[0,0,s],capacity=1,
                                 journal=i) for i,(x,s) in enumerate(
                                     [(-18,-1),(-18,1),(18,-1),(18,1)])]
    parts['axle']['alternativeSupports']+=[['journal_8'],['journal_9']]
    parts['rail']['alternativeMount']='A journal on bogie 21 replaces the carrier. Fit hub H between journal and wheel.'
    # Keep the four A pillars separate from the deck frame.
    m['14']['elements']=[e for e in m['14']['elements'] if
        [b-a for a,b in zip(e['from'],e['to'])] not in ([6,4,6],[6,16,6])]
    assert len(m['14']['elements'])==30
    parts['14']['usage']='Four separate A pillars enter at (±12,16,±12), seating to y20. Retain platform_top on the y26 thrust face.'
    for key in ('support_worm','support_universal'):parts[key]['requires']=['frame0']*2
    for key in ('road','rail'):parts[key]['requires']=['hub']
    # Narrow optical yokes can obstruct even stationary leads in neutral pose.
    for key,p in parts.items():
        if key.startswith(('tube','panel','mirror','setting','concave','base')):
            for pin in p['contacts']:pin['wideTop']=False
            p['usage']+=' Feed from below to clear the full sweep.'
        if key in ('s52','s53','s54') or key.startswith('fibre'):
            p['usage']+=' Each end clips to a supported host. Both hosts may share a board.'
        if key.startswith('power'):
            p.update(requires=['tube12'],usage='Replace the 12 px optical insert on the retained tube yoke. Keep both pivots.')
