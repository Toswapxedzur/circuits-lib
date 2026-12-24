"""Rebake material faces, assign stable resource names and render the connection sheets."""
from build import *
from math import dist

populate()
def encode(d):return json.dumps(d,ensure_ascii=False,separators=(',',':')).encode()
sprites={}
def store(rows):
    name='ci_'+hashlib.sha256(''.join(rows).encode()+str(len(rows)).encode()).hexdigest()[:16]
    assert sprites.setdefault(name,rows)==rows
    return name

def texels(e,f):
    axes={'east':(2,1),'west':(2,1),'up':(0,2),'down':(0,2),'south':(0,1),'north':(0,1)}
    return [max(1,round(e['to'][i]-e['from'][i])) for i in axes[f]]

def resize(e,f):
    src=atlas[e['faces'][f]]
    w,h=texels(e,f)
    a,b=len(src[0])//8,len(src)
    if (w,h)==(a,b):return
    # Preserve the two original edge details and extend interior material at
    # native texel density. Avoid stretching highlights on long mounting strips.
    def index(i,d,s):return i if i<s//2 else s-d+i if i>=d-s//2 else i%s
    def row(r):
        return ''.join(r[8*j:8*j+8] for j in (index(i,w,a) for i in range(w)))
    rows=[row(src[index(i,h,b)]) for i in range(h)]
    assert all(len(r)==8*w for r in rows)
    name='tile'+str(len(atlas))
    atlas[name]=rows
    e['faces'][f]=name

written=set()
def write(key,m,paint):
    if m['id'] in written:return
    written.add(m['id'])
    for child in m.get('movables',[]):
        write(key,deepcopy(original['models'][child['part']]),paint)
    for e in m['elements']:
        for f in e['faces']:resize(e,f)
    if paint:surface.repaint(m,atlas,store)
    else:
        for t,f in surface.face_refs(m):t[f]=store(tuple(atlas[t[f]]))
    (ASSETS/(m['id']+'.json')).write_bytes(encode(m))

def export(k):
    m=models[k]
    d,s,eye,poses=original['items'].get(k,('','','',[]))
    if not eye:eye=[45,58,100]
    if k.startswith('support_'):eye=[119,52,85]
    eye={'support_carrier':[54,45,100],'support_bogie':[64,65,100],
         '5':[32,166,100],'shaft2':[27,128,100],'48':[18,96,100],
         'e20':[18,160,100],'39':[28,62,100],'14':[46,48,100],'73':[16,125,100],
         'f4':[34,96,100],'f5':[34,96,100],'32':[54,61,100]}.get(k,eye)
    m['id']='view_'+k
    if not m.get('movables'):carrier.finish(m,k)
    write(k,m,d!='grounded' and k not in ['14','platform_top'])
    v=m['visual']
    scale=max(1,min(24,int(676/dist(v['from'],v['to']))))
    render=k in physics or k.startswith('support_') or k in extra
    views.append([k,scale,*eye,len(m['connectors']),'draw' if render else 'check',
                  *[x for p in poses for x in p]])

extra=set('shelf clip_s50 clip_s61 s20 e20 s52 s53 s54 s6 s63 rack_guide pivot_cap platform_top s23 s37 relay s35 s31 baseboth12'.split())
for key in sorted(parts):export(key)
(OUT/'sprites.json').write_bytes(encode(sprites))
(OUT/'views.tsv').write_text(''.join('\t'.join(map(str,r))+'\n' for r in views))
(OUT/'files.txt').write_text('\n'.join(['models/parts/'+k+'.json' for k in sorted(written)]+
                                     ['textures/parts/'+k+'.png' for k in sorted(sprites)]))
print(len(written),'models and',len(sprites),'textures')
(HERE/'interfaces.json').write_text(json.dumps(parts,indent=2,ensure_ascii=False)+'\n')

# Render subassemblies for the inventory without baking mating parts into
# the standalone resources. These views never enter the resource manifest.
for key,submodels,eye in [
    ('fitted_ball',[('13',0,-3,0),('ball_foot',0,0,0)],(54,62,100)),
    ('fitted14',[('14',0,0,0),('platform_top',0,0,0)]+
      [('frame0',a,-8,b) for a in (-12,12) for b in (-12,12)],(46,65,100)),
    ('throw',[('27',12,0,-60),('shelf',12,0,-60),('frame0',12,-34,-60),
              ('frame1',12,-40,-60),('42',0,0,0),('railway1',0,-47,0)],(-64,96,-104)),
    ('incline',[('44',0,0,0),('railway1',0,-51,0)],(52,48,100)),
    ('counter',[('28',0,0,0)],(54,77,100)),
    ('saddle',[('rack_guide',0,0,0),('frame0',0,-16,0),('3',0,0,0)],(52,52,100)),
    ('drawbar',[('22',0,0,0),('pivot_cap',0,0,0),('frame0',0,19,0)],(52,52,100)),
    ('clip',[('clip_s61',0,0,0),('s61',0,0,0),('frame0',0,-25,0)],(49,49,100)),
]:
    sample=carrier.empty()
    for model,x,y,z in submodels:carrier.place(sample,models[model],x,y,z)
    for i,e in enumerate(sample['elements']):
        assert not any(controls.intersects(e,f['from'],f['to']) for f in sample['elements'][:i]),(key,i)
    carrier.finish(sample,'view_'+key)
    (ASSETS/('view_'+key+'.json')).write_bytes(encode(sample))
    v=sample['visual']
    with (OUT/'views.tsv').open('a') as stream:
        print(key,int(678/dist(v['from'],v['to'])),*eye,0,'draw',sep='\t',file=stream)
