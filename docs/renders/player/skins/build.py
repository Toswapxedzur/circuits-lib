"""Draw the eight D4 atlases, bind them to the original model and render the sheets."""
from pathlib import Path
from math import radians
import io, json, struct, subprocess, sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import numpy as np
from PIL import Image, ImageDraw, ImageFont

out=Path(__file__).resolve().parent
sys.path.insert(0,str(out.parent))
import player
from outfits import paint, styles

body=player.longer
work=player.work/'skins'
work.mkdir(exist_ok=True)
# D4 mesh order. Each net has the top and bottom sitting above the four sides.
anchors=[(0,0),(0,22),(42,0),(42,18),(0,40),(20,40)]
def net(origin,size):
    x,y=origin
    w,h,d=size
    return {'right':(x+d+w,y+d,d,h),'left':(x,y+d,d,h),
            'top':(x+d,y,w,d),'bottom':(x+d+w,y,w,d),
            'front':(x+d,y+d,w,h),'back':(x+d+w+d,y+d,w,h)}

layout=[net(o,part[3]) for o,part in zip(anchors,body.parts())]
rects=np.array([rect for part in layout for rect in part.values()])
def texture(style):
    atlas=Image.new('RGBA',(64,64))
    for i,faces in enumerate(layout):
        for side,(x,y,w,h) in faces.items():
            tile=paint(style,i,side,w,h)
            assert tile.size==(w,h)
            atlas.paste(tile,(x,y))
    atlas.save(out/(style.key+'.png'))

def verify_atlas(atlas):
    used=np.zeros((64,64),bool)
    for x,y,w,h in rects:
        assert not used[y:y+h,x:x+w].any()
        used[y:y+h,x:x+w]=True
    assert atlas.size==(64,64) and (np.array(atlas.convert('RGBA'))[:,:,3][used]==255).all()

def unpack(data):
    magic,v,total,js,kind=struct.unpack_from('<4sIII4s',data)
    assert (magic,v,total,kind)==(b'glTF',2,len(data),b'JSON')
    doc=json.loads(data[20:20+js])
    blob=bytearray(data[28+js:])
    assert struct.unpack_from('<I4s',data,20+js)==(len(blob),b'BIN\0')
    return doc,blob

def values(doc,buf,idx):
    a=doc['accessors'][idx]
    view=doc['bufferViews'][a['bufferView']]
    return np.frombuffer(buf,'<f4',a['count']*int(a['type'][-1]),view['byteOffset']).reshape(a['count'],-1)

def glb(style):
    doc,buf=unpack((out.parent/'D4.glb').read_bytes())
    doc['asset']['generator']='CircuitsLib D4 wardrobe'
    doc['nodes'][0]['name']=style.key+' '+style.name
    def append(data):
        idx=len(doc['bufferViews'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(data)))
        buf.extend(data)
        buf.extend(bytes(-len(buf)%4))
        return idx
    for i,mesh in enumerate(doc['meshes']):
        prim=mesh['primitives'][0]
        att=prim['attributes']
        p=values(doc,buf,att['POSITION']).copy()
        assert np.array_equal(np.ptp(p,axis=0),list(body.parts())[i][3])
        v=p-(p.min(axis=0)+p.max(axis=0))/2
        uv=[]
        for j,(x,y,w,h) in enumerate(layout[i].values()):
            corners=set()
            for a,b,c in v[4*j:4*j+4]:
                u,t=((-c,-b),(c,-b),(a,c),(a,-c),(a,-b),(-a,-b))[j]
                corners.add((u,t))
                uv.append(((x+w/2+u)/64,(y+h/2+t)/64))
            assert corners=={(u*w/2,t*h/2) for u in (-1,1) for t in (-1,1)}
        view=append(np.array(uv,dtype='<f4').tobytes())
        att['TEXCOORD_0']=len(doc['accessors'])
        doc['accessors'].append(dict(bufferView=view,count=24,type='VEC2',componentType=5126))
        prim['material']=0
    png=(out/(style.key+'.png')).read_bytes()
    verify_atlas(Image.open(io.BytesIO(png)))
    doc['images']=[dict(bufferView=append(png),mimeType='image/png')]
    doc['samplers']=[dict(magFilter=9728,minFilter=9728,wrapS=33071,wrapT=33071)]
    doc['textures']=[dict(source=0,sampler=0)]
    doc['materials']=[dict(name=style.name,pbrMetallicRoughness=dict(
        baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=1))]
    doc['buffers'][0]['byteLength']=len(buf)
    js=json.dumps(doc,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    packed=struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(buf),len(js),b'JSON')+js
    packed+=struct.pack('<I4s',len(buf),b'BIN\0')+buf
    file=out/(style.key+'.glb')
    file.write_bytes(packed)
    doc,buf=unpack(file.read_bytes())
    img=doc['bufferViews'][doc['images'][0]['bufferView']]
    offset=img['byteOffset']
    assert png==buf[offset:offset+img['byteLength']]
    return np.asarray(Image.open(io.BytesIO(png)).convert('RGB'))

def samples(w,h,scale,yaw,tilt,ss,mode):
    params=[(w*ss,h*ss,scale*ss,radians(yaw),radians(tilt)),*player.pose(body,mode)]
    lines='\n'.join(' '.join(map(str,row)) for row in params).encode()
    cache=work/(str(abs(int(yaw)))+'-'+mode+'.raw')
    # Lighting is shared across all eight outfits.
    import hashlib
    key=cache.with_suffix('.source')
    digest=hashlib.sha256(lines+(out.parent/'studio.cpp').read_bytes()).hexdigest()
    if not (cache.exists() and key.exists() and key.read_text()==digest):
        with cache.open('wb') as stream:
            subprocess.run([str(work/'studio'),'atlas'],input=lines,stdout=stream,check=True)
        key.write_text(digest)
    light,face,u,v=np.fromfile(cache,np.uint8).reshape(h*ss,w*ss,4).transpose(2,0,1)
    hit=face!=255
    x,y,rw,rh=rects[face[hit]].T
    assert (u[hit]<rw).all() and (v[hit]<rh).all()
    xx,yy=x+u[hit],y+v[hit]
    surface=(light[hit,None].astype(float)/215)**.77
    background=np.clip(light.astype(float)[:,:,None]+[5,4,1],0,255).astype(np.uint8)
    def draw(tex):
        rgb=background.copy()
        rgb[hit]=np.clip(tex[yy,xx]*surface,0,255)
        return Image.fromarray(rgb).resize((w,h),Image.Resampling.LANCZOS)
    return draw

def sheet(textures,name,yaw,tilt,scale=14,mode='stand'):
    w,h=380,558
    draw=samples(w,h,scale,yaw,tilt,3,mode)
    sheet=Image.new('RGB',(w*4+48,1216),(246,245,242))
    d=ImageDraw.Draw(sheet)
    face='/System/Library/Fonts/Avenir Next.ttc'
    bold=ImageFont.truetype(face,27,index=0)
    font=ImageFont.truetype(face,24,index=5)
    for i,style in enumerate(styles):
        x=24+(i%4)*w
        y=600*(i//4)
        sheet.paste(draw(textures[i]),(x,y))
        text=style.name
        mid=x+w//2
        x0=mid-(d.textlength(text,font=font)+38)/2
        d.text((x0,y+546),style.key,font=bold,anchor='lm',fill='#282923')
        d.text((x0+37,y+546),text,font=font,anchor='lm',fill='#4D4E49')
    sheet.save(out/(name+'.png'))

if __name__=='__main__':
    subprocess.run(['clang++','-std=c++17','-O3',str(out.parent/'studio.cpp'),
                    '-o',str(work/'studio')],check=True)
    if '--repack' not in sys.argv:
        for style in styles:texture(style)
    textures=[glb(style) for style in styles]
    sheet(textures,'lineup',23,8)
    sheet(textures,'back',-158,7)
    sheet(textures,'front',0,0)
    with ZipFile(out/'D4-skins.zip','w') as bundle:
        for style in styles:
            for ext in ('.glb','.png'):
                path=out/(style.key+ext)
                bundle.writestr(ZipInfo(path.name),path.read_bytes(),compress_type=ZIP_DEFLATED)
    print('D4 • eight textures, eight models and three comparison sheets')
