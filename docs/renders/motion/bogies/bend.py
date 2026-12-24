"""Bench traverse, moving the supplied wheel and pivot groups on the loop's first bend."""
import numpy as np
import json
from math import pi, sin, cos
from verify import solve, tangent, path, OUT, META, R, ASSETS
from family import paint,save,ART,P,M
import curve

def bake():
    # Make separate render objects from the very same half-open registry ranges.
    key='bg_6l_drive'
    info=META[key]
    model=json.loads((ART/(key+'.json')).read_text())
    for g in info['groups']:
        fragment=dict(connectors=[],movables=[])
        for f in ('elements','quads'):
            fragment[f]=model[f][slice(*g[f])]
        save(fragment,'test_'+g['id'])
    b=paint('bend')
    curve.SECTIONS=(((7,22.5),),)
    curve.draw(b,0)
    b.finish()
    # Keep the completed family atlas separate from this temporary track.
    atlas=json.loads((OUT/'sprites.json').read_text())
    atlas.update({key:rows for rows,key in P.assemble.SPRITES.items()})
    (OUT/'sprites.json').write_text(json.dumps(atlas))
    from zipfile import ZipFile
    with ZipFile(M.parent/"interfaces/CircuitsLib-interfaces.zip") as z:
        z.extract("models/parts/view_railway0.json",ASSETS)
    route=[('view_railway0',x,-R,0) for x in (-72,0,72,144)]
    for k in range(5):
        angle=(k+.5)*pi/8
        dist=R*cos(pi/16)
        route.append(('bend',180+dist*sin(angle),-dist*cos(angle),angle))
    (OUT/'rail.tsv').write_text(''.join('%s\t%f\t%f\t%f\n'%row for row in route))
    # Trace a front mount with a second pivot 120 px behind it.
    s=360+40-132*np.cos(np.linspace(0,2*pi,120*16+1))
    c,u,axes=solve(s,info['axlesX'])
    rear=s-120
    for _ in range(13):
        d=solve(rear,info['axlesX'])[0]
        rear+=abs(c-d)-120
    assert max(abs(abs(c-d)-120))<1e-6
    cols=[c.real,c.imag,np.angle(u),np.angle(c-d)]
    for t,dz in axes:
        a=path(t,R)
        v=tangent(t)
        cols.extend((a.real,a.imag,np.angle(v)))
        for side in (-19.5,19.5):
            w=a+1j*side*v
            direction=v[1:]+v[:-1]
            step=(np.diff(w)*np.conj(direction/abs(direction))).real
            cols.append(np.r_[0,np.cumsum(step)]/16)
    poses=np.stack(cols,axis=1)[::16]
    assert np.max(abs(poses[0]-poses[-1]))<1e-7
    np.savetxt(OUT/'bend.tsv',poses[:-1],fmt='%.8f',delimiter='\t')

if __name__=='__main__':bake()
