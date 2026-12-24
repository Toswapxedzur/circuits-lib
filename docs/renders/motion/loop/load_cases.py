"""Relative stiffness only. Ideal straight frame members, rigid sockets and deck."""
import numpy as np
from scene import tower
from check import contacts

def skew(v):
    x,y,z=v
    return np.array([[0,-z,y],[z,0,-x],[-y,x,0]])

def beam(d):
    # Euler–Bernoulli bending in both transverse planes. Express strain as
    # endpoint differences to avoid choosing a transverse axis at verticals.
    L=np.linalg.norm(d)
    n=d/L
    eye=np.eye(3)
    axial=np.outer(n,n)
    cross=eye-axial
    change=np.hstack((-eye,skew(d)/2,eye,skew(d)/2))
    turn=np.hstack((np.zeros((3,3)),-eye,np.zeros((3,3)),eye))
    A,I,J,G=6**2,6**4/12,.1406*6**4,1/2.6
    k=change.T@(A/L*axial+12*I/L**3*cross)@change+turn.T@(I/L*cross+G*J/L*axial)@turn
    assert (np.linalg.eigvalsh(k)>1e-8).sum()==6
    return k

def run():
    parts=tower()
    graph=contacts(parts)
    posts=[i for i,p in enumerate(parts) if p[0]=='view_frame0']
    roots=[i for i,p in enumerate(parts) if p[0]=='view_frame1' and p[2]<0]
    heads=[i for i,p in enumerate(parts) if p[0]=='view_frame1' and p[2]>0]
    joints=[i for i,p in enumerate(parts) if p[0] in ('view_frame2','view_frame3')]
    center=np.array([0,150,0])
    pos={i:np.array(p[1:4]) for i,p in enumerate(parts)}
    nodes=roots+joints+[-1]
    size=6*len(nodes)
    fixed=6*len(roots)
    def mapping(i):
        slot=nodes.index(-1 if i in heads else i)*6
        row=np.eye(6)
        if i in heads:row[:3,3:]=-skew(pos[i]-center)
        return slot+np.arange(6),row
    stiffness=np.zeros((size,size))
    blocks=[]
    for i in posts:
        a,b=sorted(graph[i])
        assert np.allclose(np.cross(pos[i]-pos[a],pos[b]-pos[a]),0)
        sa,ta=mapping(a)
        sb,tb=mapping(b)
        T=np.zeros((12,12))
        T[:6,:6],T[6:,6:]=ta,tb
        ij=np.ix_(np.r_[sa,sb],np.r_[sa,sb])
        block=T.T@beam(pos[b]-pos[a])@T
        stiffness[ij]+=block
        blocks.append((ij,block))
    # Unit loads through the middle and four corner studs along X, Y and Z.
    forces=[]
    for offset in [(0,0,0),(-30,0,-30),(30,0,-30),(-30,0,30),(30,0,30)]:
        for force in -np.eye(3):
            forces.append(np.r_[force,np.cross(offset,force)])
    F=np.zeros((size,len(forces)))
    F[-6:]=np.array(forces).T
    def solve(K):
        k=K[fixed:,fixed:]
        np.linalg.cholesky(k)
        u=np.zeros_like(F)
        u[fixed:]=np.linalg.solve(k,F[fixed:])
        residual=K@u-F
        reactions=residual[:fixed].reshape(-1,6,len(forces))
        assert abs(residual[fixed:]).max()<1e-7
        total=reactions.sum(axis=0)+F[-6:]
        for i,root in enumerate(roots):total[3:]+=skew(pos[root]-center)@reactions[i,:3]
        assert abs(total).max()<1e-7
        return (F*u).sum(axis=0),reactions
    original,r=solve(stiffness)
    inner,outer=([r[j,1,1] for j,i in enumerate(roots) if abs(parts[i][3])==z] for z in (54,90))
    for feet in (inner,outer):assert len(feet)==4 and np.allclose(feet,feet[0])
    assert inner[0]>0>outer[0]
    print('Centred unit load, each inner foot %+.4f, each outer foot %+.4f (hold-down).'%(inner[0],outer[0]))
    ratios=[]
    for ij,block in blocks:
        cut=stiffness.copy()
        cut[ij]-=block
        compliance,_=solve(cut)
        ratios.append(compliance/original)
    assert np.min(ratios)>1-1e-7
    missing=stiffness.copy()
    for i,(ij,block) in zip(posts,blocks):
        if parts[i][2]==126:missing[ij]-=block
    assert np.allclose(missing[-6:],0,atol=1e-8)
    print(len(forces)*(len(posts)+1),'normalized static cases pass.')
    print('Largest relative compliance after one post removal %.3fx.'%np.max(ratios))

if __name__=='__main__':run()
