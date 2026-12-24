"""Decode both exports and check replay continuity, carriage frames and wheel angles."""
from pathlib import Path
import subprocess,sys
import numpy as np
from route import N,FRAMES,OUT

def check_motion():
    poses=np.loadtxt(OUT/'motion.tsv')
    assert poses.shape==(FRAMES+1,10*N-3)
    for i in range(N):
        s=0 if i==0 else 10*i-3
        v=poses[:,s:s+(7 if i==0 else 10)]
        for k in ([0,1,7,8] if i else [0,1]):
            assert abs(v[-1,k]-v[0,k])<1e-7
        for k in ([2,3,4,5,6,9] if i else [2,3,4,5,6]):
            assert abs(np.exp(1j*v[0,k])-np.exp(1j*v[-1,k]))<1e-7
        assert np.all((np.diff(v[:,3:7],axis=0)>0)&(np.diff(v[:,3:7],axis=0)<.6))
    print('All car, wheel and link poses close at the extra sample.')

def check_video(encoder,ext,count,name='lap'):
    path=Path(__file__).with_name(name+'.'+ext)
    raw=subprocess.check_output([encoder,'-v','error','-xerror','-i',str(path),
        '-vf','scale=320:200','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-'])
    data=np.frombuffer(raw,np.uint8).reshape(-1,200,320,3)
    assert len(data)==count
    # Follow the high-red side paint, independent of the route solver.
    r,g,b=data.transpose(3,0,1,2)
    paint=(r>126)&(g<104)&(b<95)
    mass=paint.sum(axis=(1,2))
    assert min(mass)>20
    x=paint.sum(axis=1)@np.arange(320)/mass
    y=paint.sum(axis=2)@np.arange(200)/mass
    if name=='bogies':
        assert x.min()>160
        assert not paint[:,:3].any() and not paint[:,-3:].any()
    else:
        sweep=np.unwrap(np.angle((x-160)+1j*(y-100)))
        assert abs(sweep[-1]-sweep[0]-2*np.pi)<.15
    change=np.mean(np.abs(data.astype('int16')-np.roll(data,1,axis=0)),axis=(1,2,3))
    assert min(change)>.01 and change[0]<2*np.percentile(change,95)
    if ext=='gif':assert b'NETSCAPE2.0\x03\x01\x00\x00' in path.read_bytes()[:1024]
    print(name,ext,len(data),'frames. Seam RGB delta %.3f, 95th percentile %.3f.'%(change[0],np.percentile(change,95)))

if __name__=='__main__':
    if sys.argv[2:]==['twin']:
        from twin import FRAMES as count
        for name in ('bogies','two'):
            check_video(sys.argv[1],'gif',count//2,name)
        check_video(sys.argv[1],'mp4',count,'bogies')
    else:
        check_motion()
        check_video(sys.argv[1],'mp4',FRAMES)
        check_video(sys.argv[1],'gif',FRAMES*2//3)
