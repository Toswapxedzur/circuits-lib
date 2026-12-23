"""Block silhouettes. One definition feeds both the clay studies and glTF."""
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, replace
import json
from math import radians, sin, cos
from pathlib import Path
import struct
import subprocess
from PIL import Image, ImageDraw, ImageFont

out=Path(__file__).resolve().parent
work=out.parents[2]/'display/build/player'
work.mkdir(parents=True,exist_ok=True)

@dataclass(frozen=True)
class Shape:
    letter:str
    head:tuple
    torso:int
    arm:int
    leg:int
    width:int=4  # arm width
    depth:int=4  # body and limb depth
    chest:int=8  # torso width, centred on the legs

    @property
    def height(self):
        return self.head[1]+self.torso+self.leg

    def parts(self):
        y=self.leg+self.torso
        yield 'Head',(0,y,0),(0,self.head[1]/2,0),self.head
        yield 'Torso',(0,self.leg,0),(0,self.torso/2,0),(self.chest,self.torso,self.depth)
        for side,sign in [('Left',1),('Right',-1)]:
            yield side+' arm',(sign*(self.chest+self.width)/2,y-2,0),(0,2-self.arm/2,0),(self.width,self.arm,self.depth)
            yield side+' leg',(sign*2,self.leg,0),(0,-self.leg/2,0),(4,self.leg,self.depth)

shapes=[
    Shape('A',(9,9,9),11,11,11),
    Shape('B',(9,9,9),10,10,10),
    Shape('C',(10,9,9),10,10,11,3),
    Shape('D',(10,10,10),10,10,10,4,5)
]
base=shapes[-1]
revisions=[base,replace(base,letter='D1',chest=9),
           replace(base,letter='D2',torso=11),
           replace(base,letter='D3',chest=9,torso=11)]
longer=replace(base,letter='D4',arm=base.arm+1,leg=base.leg+1)

def model(shape):
    # Local coordinates carry each pivot. No material, skin, UV or colour data.
    blob=bytearray()
    doc=dict(asset={'version':'2.0','generator':'CircuitsLib player study'},
             scene=0,scenes=[dict(nodes=[0])],nodes=[dict(name='Player '+shape.letter,children=[])],
             meshes=[],accessors=[],bufferViews=[])
    def store(rows,kind,fmt):
        start=len(blob)
        for row in rows:
            blob.extend(struct.pack('<'+fmt,*row))
        view=len(doc['bufferViews'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=len(blob)-start))
        data=dict(bufferView=view,count=len(rows),type=kind,componentType=5126 if kind=='VEC3' else 5123)
        if kind=='VEC3':
            data.update(min=list(map(min,zip(*rows))),max=list(map(max,zip(*rows))))
        doc['accessors'].append(data)
        return len(doc['accessors'])-1

    indices=store([(4*f+i,) for f in range(6) for i in (0,1,2,0,2,3)],'SCALAR','H')
    bounds=[]
    for name,pivot,offset,size in shape.parts():
        pos,norm=[],[]
        for axis in range(3):
            for sign in (1,-1):
                for u,v in ((-1,-1),(1,-1),(1,1),(-1,1)):
                    q=[0,0,0]
                    q[axis]=sign
                    norm.append(q.copy())
                    q[(axis+1)%3]=u
                    q[(axis+2)%3]=v*sign
                    pos.append([o+t*s/2 for o,t,s in zip(offset,q,size)])
        p=store(pos,'VEC3','fff')
        n=store(norm,'VEC3','fff')
        mesh=len(doc['meshes'])
        doc['meshes'].append(dict(name=name,primitives=[dict(attributes=dict(POSITION=p,NORMAL=n),indices=indices)]))
        doc['nodes'][0]['children'].append(len(doc['nodes']))
        doc['nodes'].append(dict(name=name,translation=pivot,mesh=mesh))
        data=doc['accessors'][p]
        bounds.append([(t+lo,t+hi) for t,lo,hi in zip(pivot,data['min'],data['max'])])
    assert min(b[1][0] for b in bounds)==0 and max(b[1][1] for b in bounds)==shape.height
    for i,a in enumerate(bounds):
        for b in bounds[:i]:
            assert any(max(x[0],y[0])>=min(x[1],y[1]) for x,y in zip(a,b))
    doc['buffers']=[dict(byteLength=len(blob))]
    meta=json.dumps(doc,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    header=struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(blob),len(meta),b'JSON')
    data=header+meta+struct.pack('<I4s',len(blob),b'BIN\0')+blob
    (out/(shape.letter+'.glb')).write_bytes(data)

# Orthographic views. Every shape in a row uses the same baseline and scale.
views={'clay':(388,628,15.4,31,12),'front':(388,450,11.65,0,0),
       'profile':(388,450,11.65,90,0),'stride':(388,548,14,41,0)}

def pose(shape,mode):
    for name,p,o,size in shape.parts():
        angle=0
        if mode=='stride' and ' ' in name:
            arm=name.endswith('arm')
            angle=radians((1 if name.startswith('Left') else -1)*(-22 if arm else 23))
            # Keep the raised top edge exactly touching the shoulder or hip
            # plane as a rigid limb swings. Translation is preview-only.
            top=(o[1]+size[1]/2)*cos(angle)+size[2]/2*abs(sin(angle))
            plane=shape.leg+(shape.torso if arm else 0)
            p=(p[0],plane-top,p[2])
            assert abs(p[1]+top-plane)<1e-6
        yield (*p,*o,*(s/2 for s in size),angle)

def render(task):
    shape,mode=task
    w,h,scale,yaw,elevation=views[mode]
    ss=3 if mode=='clay' else 2
    lines=[(w*ss,h*ss,scale*ss,radians(yaw),radians(elevation))]
    lines.extend(pose(shape,mode))
    params='\n'.join(' '.join(map(str,line)) for line in lines)
    pixels=subprocess.check_output([str(work/'studio')],input=params.encode())
    img=Image.frombytes('L',(w*ss,h*ss),pixels)
    return img.resize((w,h),Image.Resampling.LANCZOS)

def text(draw,x,y,s,size,weight=2,ink=44,anchor='lm'):
    font=ImageFont.truetype('/System/Library/Fonts/Avenir Next.ttc',size,index=weight)
    draw.text((x,y),s,font=font,fill=ink,anchor=anchor)

def sheet(renders,main):
    image=Image.new('L',(1600,836 if main else 1020),241)
    d=ImageDraw.Draw(image)
    for i,shape in enumerate(shapes):
        x=24+388*i
        mid=x+194
        if main:
            image.paste(renders[shape,'clay'],(x,78))
            text(d,mid,57,shape.letter,36,0,anchor='mm')
            d.line((x+44,688,x+344,688),fill=196,width=2)
            label=' × '.join(map(str,shape.head))
            text(d,mid,726,'Head  '+label,23,anchor='mm')
            text(d,mid,765,f'Torso {shape.torso}    Arm {shape.arm}    Leg {shape.leg}',19,5,87,'mm')
            text(d,mid,797,f'{shape.height} px tall',18,5,98,'mm')
        else:
            for mode,y in [('front',60),('profile',495)]:
                image.paste(renders[shape,mode],(x,y))
            text(d,mid,40,shape.letter,30,0,anchor='mm')
            d.line((x,446,x+388,446),fill=174)
            d.line((x,881,x+388,881),fill=174)
            text(d,mid,938,f'Shoulders  {shape.chest+2*shape.width} px',22,anchor='mm')
            text(d,mid,975,f'Body depth  {shape.depth} px',21,5,80,'mm')
    image.save(out/('shapes.png' if main else 'orthographic.png'))

def walking(renders):
    image=Image.new('L',(1600,590),241)
    d=ImageDraw.Draw(image)
    for i,shape in enumerate(shapes):
        x=24+i*388
        image.paste(renders[shape,'stride'],(x,55))
        text(d,x+194,40,shape.letter,30,0,anchor='mm')
    d.line((36,525,1564,525),fill=177)
    image.save(out/'stride.png')

def torso_sheet(renders):
    image=Image.new('L',(1600,1192),241)
    d=ImageDraw.Draw(image)
    for i,(shape,label) in enumerate(zip(revisions,('Original','Wider','Taller','Wider and taller'))):
        x=24+i*388
        mid=x+194
        image.paste(renders[shape,'clay'],(x,72))
        image.paste(renders[shape,'front'],(x,757))
        text(d,mid,53,shape.letter,36,0,anchor='mm')
        text(d,mid,681,label,26,2,anchor='mm')
        text(d,mid,720,f'Torso  {shape.chest} × {shape.torso} × {shape.depth}',22,5,83,'mm')
        d.line((x,1143,x+387,1143),fill=174)
    image.save(out/'torso.png')

def limb_sheet(renders):
    image=Image.new('L',(1600,750),241)
    d=ImageDraw.Draw(image)
    for i,mode in enumerate(('straight','clay')):
        for j,s in enumerate((base,longer)):
            x=24+(2*i+j)*388
            image.paste(renders[s,mode],(x,76))
            text(d,x+194,56,s.letter,34,0,anchor='mm')
            text(d,x+194,692,f'Arms {s.arm} px    Legs {s.leg} px',23,2,anchor='mm')
    d.line((60,615,763,615),fill=173)
    d.line((800,40,800,705),fill=209)
    image.save(out/'limbs.png')

if __name__=='__main__':
    subprocess.run(['clang++','-std=c++17','-O3',str(out/'studio.cpp'),'-o',str(work/'studio')],check=True)
    for s in shapes+revisions[1:]+[longer]:model(s)
    tasks=[(s,v) for v in views for s in shapes]
    tasks.extend((s,v) for s in revisions[1:] for v in ('clay','front'))
    views['straight']=(*views['clay'][:3],0,0)
    tasks.extend([(base,'straight'),(longer,'straight'),(longer,'clay')])
    with ThreadPoolExecutor(3) as pool:
        renders=dict(zip(tasks,pool.map(render,tasks)))
    sheet(renders,True)
    sheet(renders,False)
    walking(renders)
    torso_sheet(renders)
    limb_sheet(renders)
    print('Eight six-part GLBs and five grayscale sheets.')
