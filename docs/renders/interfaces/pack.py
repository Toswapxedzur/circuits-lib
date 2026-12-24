"""Deliver only declared resources. Round-trip the ZIP independently of the generator."""
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from struct import unpack
import json,sys
import support
HERE=Path(__file__).resolve().parent
OUT=HERE.parents[2]/'display/build/interfaces'
bundle=HERE/'CircuitsLib-interfaces.zip'
def write():
    p=json.loads((HERE/'interfaces.json').read_text())
    rows=['# Contact and mount index','',
        'Coordinates are X,Z in model pixels. Positive Z faces the viewer. Contacts appear in terminal order from zero. A down arrow means to wire underneath. The JSON also records Y, socket positions and structural seats. The last column lists the minimum supporting assemblies for the illustrated installation. Repetition requires separate seats.','']
    for title,keys in [('Physics',[k for k,v in p.items() if v.get('physics')]),
                       ('Circuits',[k for k,v in p.items() if not v.get('physics') and v['contacts']]),
                       ('Accessories, variants and fittings',[k for k,v in p.items() if not v.get('physics') and not v['contacts'] and not v.get('example')])]:
        rows.extend(['## '+title,'','| ID | Part | Contacts | Support |','|---|---|---|---|'])
        for k in keys:
            v=p[k]
            contacts=' · '.join('%s (%g,%g)%s'%(a['signal'],a['stud'][0],a['stud'][2],'' if a['wideTop'] else ' ↓') for a in v['contacts'])
            mounts=', '.join(v['requires']) or 'Anchor'
            rows.append('| %s | %s | %s | %s |'%(k,v['name'],contacts or '—',mounts))
        rows.append('')
    (HERE/'index.md').write_text('\n'.join(rows))
    with ZipFile(bundle,'w') as z:
        def add(src,name):
            item=ZipInfo(name)
            item.external_attr=0o100644<<16
            z.writestr(item,src.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=7)
        for key in ('interfaces.json','index.md','README.md','carrier.md','controls.png','supports.png','circuits.png','mounts.png'):
            add(HERE/key,key)
        for f in sorted(HERE.glob('*.py')):add(f,f.name)
        for f in (OUT/'files.txt').read_text().splitlines():add(OUT/'assets'/f,f)

def check():
    with ZipFile(bundle) as z:
        assert z.testzip() is None
        ids=set(z.namelist())
        assert len(ids)==len(z.namelist())
        p=json.loads(z.read('interfaces.json'))
        assert p==json.loads((HERE/'interfaces.json').read_text())
        support.validate(p)
        loaded=set()
        def model(k):
            f='models/parts/'+k+'.json'
            b=json.loads(z.read(f))
            assert b['id']==k
            loaded.add(f)
            for child in b.get('movables',[]):model(child['part'])
            for e in b['elements']:
                for face,s in e['faces'].items():
                    u,v={'east':(2,1),'west':(2,1),'up':(0,2),'down':(0,2),'north':(0,1),'south':(0,1)}[face]
                    sprite(s,*[max(1,round(e['to'][j]-e['from'][j])) for j in (u,v)])
            for q in b.get('quads',[]):sprite(q['sprite'],q['w'],q['h'])
            return b
        dims={}
        def sprite(s,w,h):
            if s not in dims:
                f='textures/parts/'+s+'.png'
                a=z.read(f)
                assert a[:4]==b'\x89PNG'
                dims[s]=unpack('>II',a[16:24])
                loaded.add(f)
            assert dims[s]==(w,h),(s,dims[s],w,h)
        for k,v in p.items():
            b=model(v['model'])
            if k=='s2':
                assert b['connectors']==v['holderPads']
                continue
            assert len(b['connectors'])==len(v['contacts']),k
            for i,(c,pin) in enumerate(zip(b['connectors'],v['contacts'])):
                x,y,r=pin['stud']
                assert c['terminal']==i==pin['terminal']
                assert (c['at'][0],c['at'][2])==(x,r)
                assert sum(e['from']==[x-1.5,y,r-1.5] and e['to']==[x+1.5,y+1,r+1.5] for e in b['elements'])==1
                if pin['socket']:
                    assert c['at']==pin['socket']
                    h=c['at'][1]
                    assert any(e['from']==[x-1.5,h,r-1.5] and e['to']==[x+1.5,h,r+1.5] for e in b['elements'])
        assert loaded=={f for f in ids if '/' in f}
        print('Verified',len(p),'entries,',len(loaded)-len(dims),'models,',len(dims),'textures.')
if __name__=='__main__':
    if '--check' not in sys.argv:write()
    check()
