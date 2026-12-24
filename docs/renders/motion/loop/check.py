"""Contact tests on final meshes, in model pixels. No forces or torque paths inferred."""
import numpy as np
from math import cos,sin
from itertools import combinations,product
from scene import read,tower,route,LINK

def boxes(part):
    key,x,y,z,a,b,p=part
    a,b=np.deg2rad([a,b])
    mat=np.rint([[cos(a)*cos(b),-cos(a)*sin(b),sin(a)],
                 [sin(b),cos(b),0],[-sin(a)*cos(b),sin(a)*sin(b),cos(a)]])
    data=read(key)
    xyz=np.array([[e['from'],e['to']] for e in data['elements']])
    t=(xyz-[0,p,0])@mat.T+[x,y,z]
    return np.sort(t,axis=1)

def contacts(parts):
    solids=[boxes(p) for p in parts]
    graph={i:set() for i in range(len(parts))}
    for i,j in combinations(graph,2):
        a,b=solids[i],solids[j]
        size=np.minimum(a[:,None,1],b[:,1])-np.maximum(a[:,None,0],b[:,0])
        if np.any(np.all(size>0,axis=2)):
            k,l=np.argwhere(np.all(size>0,axis=2))[0]
            raise ValueError((parts[i],parts[j],a[k],b[l]))
        if np.any(np.all(size>=0,axis=2)&((size>0).sum(axis=2)==2)):
            graph[i].add(j)
            graph[j].add(i)
    return graph

def reachable(graph,start,cut=()):
    seen=set(start)-set(cut)
    todo=list(seen)
    while todo:
        for i in graph[todo.pop()]-seen-set(cut):
            seen.add(i)
            todo.append(i)
    return seen

def gantry():
    parts=tower()
    graph=contacts(parts)
    def group(key,h=None):
        return {i for i,p in enumerate(parts) if p[0]==key and (h==None or p[2]==h)}
    posts=group('view_frame0')
    roots=group('root')
    deck=group('deck').pop()
    assert len(reachable(graph,roots))==len(parts)
    assert len(roots)==2 and len(group('view_frame1',-40))==8
    for i in posts:assert len(graph[i])==2,(parts[i],graph[i])
    for i in group('view_frame2'):assert len(graph[i]&posts)==2
    for i in group('view_frame3'):assert len(graph[i]&posts)==3
    for i in group('view_frame1'):assert len(graph[i]&posts)==1
    for root in roots:assert len(graph[root])==4
    assert len(graph[deck]&group('view_frame1'))==4
    for p in posts|roots:assert deck in reachable(graph,roots,{p})
    for row in (-18,18,54,90,126):
        assert deck not in reachable(graph,roots,group('view_frame0',row))
    # A fixed lock is required at all socket joints. Mere self-contact cannot anchor a loop.
    assert deck not in reachable(graph,roots,roots)
    assert deck not in reachable(graph,roots,posts)
    print(len(parts),'gantry instances,',len(posts),'pillars,',sum(map(len,graph.values()))//2,'face contacts')
    print(len(posts)+len(roots),'single post or root cuts preserve a route. 7 complete cuts disconnect deck.')
    # Every point of the overhead frame in the train envelope is above the roof.
    low=1e6
    for p in parts:
        a=boxes(p)
        for lo,hi in a:
            if lo[2]<26 and hi[2]>-26:low=min(lo[1],low)
    roof=6+max(read(m)['visual']['to'][1] for m in ('cab','coach'))
    assert low>roof
    print('Underpass',low-roof,'px vertical clearance in 52 px corridor.')

def carriage():
    for key in ('coach','cab'):
        parts=[('view_bogie',0,0,0,0,0,0),('view_frame0',0,20,0,0,0,0),
               ('view_frame1',0,58,0,0,180,0),('floor',0,55,0,0,0,0),(key,0,0,0,0,0,0)]
        # Even the unused end couplers and roof details must touch the shell.
        signs=[-1,1] if key=="coach" else [-1]
        bars=[("link",s*(24+LINK/2),0,0,0,0,0) for s in signs]
        solids=np.concatenate([boxes(p) for p in parts[-2:]+bars])
        size=np.minimum(solids[:,None,1],solids[:,1])-np.maximum(solids[:,None,0],solids[:,0])
        adjacent=np.all(size>=0,axis=2)&((size>0).sum(axis=2)==2)
        component={i:set(np.flatnonzero(row)) for i,row in enumerate(adjacent)}
        assert len(reachable(component,{0}))==len(solids),set(component)-reachable(component,{0})
        graph=contacts(parts)
        assert graph=={0:{1},1:{0,2},2:{1,3},3:{2,4},4:{3}},graph
        assert 4 not in reachable(graph,{0},{1})
    print('Both shells seat on a board, inverted foot, pillar and bogie. Cutting the pillar separates each body.')

def track():
    g=contacts([('pad',0,-47,0,0,0,0),('view_railway1',0,-47,0,0,0,0),('view_railway0',0,0,0,0,0,0)])
    assert g=={0:{1},1:{0,2},2:{1}}
    pieces=route()
    seams=[]
    for key,x,z,a,dr in pieces:
        model=read(key)
        # Read the wheel-running surfaces from painted vertices, not the ideal centreline.
        if key=='arc':
            verts=[p for q in model['quads'] for p in q['corners']]
            # A central tie aligns with the two rail seats of stand A.
            bottom={(round(u,6),round(v+dr,6)) for u,y,v in verts if y==4 and abs(u)<3.001}
            assert bottom==set(product((-3,3),(-26,26))),bottom
            pads=boxes(('view_railway1',0,-47,0,0,0,0))
            supports=[(lo,hi) for lo,hi in pads if hi[1]==4]
            assert len(supports)==2
            for lo,hi in supports:
                assert lo[0]<=-3 and hi[0]>=3 and -26<=lo[2]<hi[2]<=26
        else:
            verts=[p for e in model['elements'] for p in product(*zip(e['from'],e['to']))]
        heads={complex(u,v) for u,y,v in verts if y==14}
        ends=[]
        for d in (-1,1):
            # Extremal two distinct vertices on each side.
            pts=[]
            for side in [-1,1]:
                pts+=sorted(sorted([p for p in heads if side*p.imag>0],key=lambda p:d*p.real)[-2:],key=lambda p:p.imag)
            assert len(pts)==4 and max(abs(abs(pts[i]-pts[i+1])-3) for i in (0,2))<1e-5
            ends.append(np.array(pts)*np.exp(1j*a)+complex(x,z))
        seams.append(ends)
    residual=max(max(abs(left[1]-right[0])) for left,right in zip(seams,seams[1:]+seams[:1]))
    assert residual<1e-5,residual
    print(len(pieces),'seams with four aligned rail edges each. Max error %.2g px.'%residual)

if __name__=='__main__':
    gantry()
    carriage()
    track()
