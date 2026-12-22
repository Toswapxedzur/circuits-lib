"""Render-only railway models. Nothing in this package changes the runtime."""
from pathlib import Path
from math import cos, pi
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from studies import Study, preview, connected, separate
sys.path[:0]=[str(HERE),str(HERE.parent/'octagon'),str(HERE.parent/'frame'),str(HERE.parents[1]/'baseboard')]
import rims,drive,caps,column,foot,plain
import stands,track

WORK=Path('display/build/railway')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)


def shifted(parts,x=0,y=0,z=0):
    return [preview.model.translated(e,x,y,z) for e in parts]


def templates():
    # Owner selections from 054e5f0 and the wheel selections in fac3790.
    mount=Study('base_F','blue')
    mount.data['connectors']=[]
    foot.draw(mount,5)
    mount.finish()
    post=Study('pillar_A')
    column.draw(post,0)
    post.finish()
    def add(b,z):
        b.data['elements']+=shifted(mount.data['elements'],y=4,z=z)
        b.data['elements']+=shifted(post.data['elements'],y=10,z=z)
    # Reuse the selected strip's left socket at each custom base anchor.
    ring=[e for e in mount.data['elements'] if e['from'][1]<0 and e['to'][0]<0]
    assert len(ring)==4
    return add,shifted(ring,x=12,y=4)


def wheelset():
    # The second wheel faces outwards. Both flanges face the centreline.
    axle=Study('wheelset')
    drive.draw(axle,0)
    axle.data['elements']=shifted(axle.data['elements'],y=4)
    wheel=Study('end')
    rims.draw(wheel,0,True)
    caps.draw(wheel,7)
    wheel.finish()
    for s in (-1,1):
        for e in shifted(wheel.data['elements'],z=track.HEAD):
            if s<0:
                e['from'][2],e['to'][2]=-e['to'][2],-e['from'][2]
                f=e['faces']
                f['south'],f['north']=f['north'],f['south']
            axle.data['elements'].append(e)
        for q in wheel.data['quads']:
            corners=[[x,y,s*(z+track.HEAD)] for x,y,z in q['corners']]
            if s<0: corners=[corners[i] for i in (1,0,3,2)]
            axle.data['quads'].append(dict(q,corners=corners))
    axle.finish()
    return axle.data


def checks(tracks,piers,wheel):
    assert len({str(t) for t in tracks})==len({str(t) for t in piers})==8
    assert track.HEAD-1.5==18
    assert min(y for q in wheel['quads'] for x,y,z in q['corners'])==6
    board=Study('test_plate')
    studs=plain.tile(board,3,5,False,-18,-30,'cloud')
    for i,(p,y) in enumerate(piers):
        at_board=shifted(p,y=3)
        assert separate(board.data['elements'],at_board)
        assert connected(board.data['elements']+at_board)
        for e in at_board:
            if e['from'][1]<7:
                assert any(abs(x-(e['from'][0]+e['to'][0])/2)<=2 and
                           abs(z-(e['from'][2]+e['to'][2])/2)<=2 for x,z in studs)
    for i,t in enumerate(tracks):
        assert connected(t),('track',i)
        assert min(e['from'][0] for e in t)==-36 and max(e['to'][0] for e in t)==36
        assert separate(t,shifted(t,x=72)) and connected(t+shifted(t,x=72))
        # The deeper 14 px flange occupies z=15..17. Its corners describe
        # a circle of radius 14/cos(pi/8) at the proposed axle height.
        for e in t:
            x,y,z=e['from']
            a,h,c=e['to']
            if any(z<u and c>l for l,u in ((15,17),(-17,-15))):
                assert h<26-14/cos(pi/8),(i,e)
            if h==14: assert (z,c) in ((-21,-18),(18,21))
        for j,(p,y) in enumerate(piers):
            on_top=shifted(t,y=y-4)
            assert separate(p,on_top) and connected(p+on_top),(i,j)
            for side in (-1,1):
                assert any(e['from'][1]==y and e['from'][0]<9 and e['to'][0]>-9 and
                    e['from'][2]<19.5*side<e['to'][2] for e in on_top),(i,j)
    print('8 tracks × 8 stands. Both seats in contact, joins aligned and flanges clear.')


def scene(tracks,piers,i,j,name,detail=False):
    b=Study(name)
    segments=(0,) if detail else (-36,36)
    p,y=piers[j]
    if not detail:
        plain.tile(b,13,5,False,-78,-30,'cloud')
    for x in segments:
        b.data['elements']+=shifted(p,x,3)
        b.data['elements']+=shifted(tracks[i],x,3+y-4)
    b.finish()


if __name__=='__main__':
    tracks,piers=[],[]
    post,ring=templates()
    anchors=((),(),(-12,0,12),(-24,0,24),(-24,24),(-24,24),(-24,-12),(-24,-12,0,12,24))
    for i in range(8):
        b=Study('track_'+str(i))
        track.draw(b,i)
        b.finish()
        tracks.append(b.data['elements'])
        p=Study('stand_'+str(i))
        height=stands.draw(p,i,post)
        for z in anchors[i]:
            p.data['elements']+=shifted(ring,z=z)
        p.finish()
        assert connected(p.data['elements']),('stand',i)
        piers.append((p.data['elements'],height))
    wheel=wheelset()
    checks(tracks,piers,wheel)
    for i in range(8):
        for j in range(8):
            scene(tracks,piers,i,j,f'pair_{i}_{j}',True)

    study=Study('selected_track')
    track.draw(study,0,rectangular_concrete=True)
    study.finish()
    selected=study.data['elements']
    def geometry(elements):
        return [(e['from'],e['to']) for e in elements]
    assert geometry(selected)==geometry(tracks[0])
    ties=[(a,c) for a,c in geometry(selected) if a[1]==4]
    assert ties==[([x-3,4,-26],[x+3,8,26]) for x in track.TIES]
    scene([selected],piers,0,0,'line')
    scene([selected],piers,0,0,'detail',True)
    preview.write_preview(WORK,['\t'.join(names) for names in (track.NAMES,stands.NAMES)])
