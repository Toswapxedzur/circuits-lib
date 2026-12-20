"""Assemble the editable above-board models, using the same BC3b drawing and metal as selection/."""
import json
import os
import sys
import importlib
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'collection'))
import assemble
import boards

WORK = Path('display/build/sensors')
SIMPLE = os.getenv('SENSOR_REVISION')=='simple'
if SIMPLE:
    WORK = WORK/'simple'
OUT = WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
assemble.ART = OUT
RAMPS = {
    'steel':'334359 536582 758AA5 9EB1C7 B7CFE0 D6E6F4 F6FDFF',
    'iron':'172137 222E44 34455D 50627A 697E97 98AFC8 D0E0EF',
    'copper':'602B23 8D422B BA582B DB7737 EF9957 FFBE7D FFDFAC',
    'gold':'84461B B56E20 D99321 F1B72C FFCE46 FFE578 FFF5BD',
    'cream':'987055 C39570 DBB788 EDCFA4 F5E0BB FFF0D3 FFFAEF',
    'white':'76839C 929FB6 A9B8CC CDD6E5 E1E8F2 F2F6FB FFFFFF',
    'black':'0D1221 151C2C 212A3C 30394F 424F65 5E708A 8696A9',
    'blue':'101E60 182E91 214BB7 2366D9 258BEF 59B6FF B3E6FF',
    'teal':'073C4C 085665 0A767F 169B9D 2ABAB8 5EDCCF BEFFF1',
    'red':'611628 94212C B72D2A DA372F F65537 FF8560 FFB38A',
    'amber':'912E0E BD4711 DC5A18 F87B1D FF9B27 FFC151 FFED98',
    'green':'0C3A37 115344 117050 108257 1B9F65 37C88A 96EABB',
    'glass':'3D8DA890 459FBB68 5EBADA52 7FD5E632 A5EEF94C C6F5FF84 F3FFFFCE',
}
FAMILIES = {'photo':('Photoresistors','yellow'), 'thermo':('Thermistors','yellow'),
            'reed':('Reed switches','lime'), 'touch':('Touch sensors','lime')}


def default(mat,f,x,y,w,h):
    if f=='down':
        return 1
    if f=='up':
        if mat=='glass':
            if y==0 and x<w//2: return 6
            return 4 if not x or y==h-1 else 3
        if mat in ('gold','steel','iron','copper'):
            if y==0 and x<(w+1)//2: return 6
            t = x+(y//2)
            if w>=4 and w//4<=t<=w//2: return 5
            return 3 if x==w-1 or y==h-1 else 4
        if y==0 and x<(w+1)//2: return 5
        if x==w-1 or y==h-1: return 3
        return 4
    if mat=='glass':
        return 1 if x==0 or x==w-1 else 2 if y==h-1 else 3
    if f=='east': return 1 if y==h-1 else 2
    if f=='north' or f=='west': return 3
    if y==0 and x<w//3: return 4
    if x==w-1: return 2
    return 2 if y==h-1 and h>1 else 3


def rgba(c):
    if len(c)==6: c+='ff'
    assert len(c)==8
    int(c,16)
    return c.upper()


class Model:
    # Standard two-post strip. Larger studies declare their own drawing envelope.
    limits=(9.5,8.5,20)

    def __init__(self,colour,id,trace_end=None):
        name='base_'+colour
        source=json.loads(Path('display/src/main/resources/models/parts',name+'.json').read_text())
        def finish(name,v,model,paint,faces):
            # Short printed traces stop beneath the package or the two feet.
            family,letter=id.split('_')
            stop=trace_end if trace_end is not None else {'photo':[4,7,2,5,4,2,8,6], 'thermo':[2,3,8,8,6,8,6,6],
                  'reed':[8,7,6,6,8,7,7,7], 'touch':[8,6,6,7,8,8,7,7]}[family][ord(letter)-65]
            trace='CE2826FF' if colour=='yellow' else 'F8FAEFFF'
            for sign in (-1,1):
                for k in range(stop,11):
                    faces['1']['up'][4][16+sign*k]=trace
            if trace_end is None and id in ('thermo_D','thermo_F'):
                # Both wires enter at the left of the probe. The return is under the board.
                faces['1']['up'][3][8]=trace
                faces['1']['up'][5][8]=trace
                faces['1']['up'][4][8]=boards.COLOURS['yellow']['2']+'FF'
                faces['1']['up'][3][7]=trace

            def cap(i,f,rows,ramp):
                if model['elements'][i]['from'][1]==4:
                    paint(i,f,rows,ramp)
            boards.hardware(model,1,cap)
        assemble.draw(name,0,source,finish)
        self.data=json.loads((OUT/('A_'+name+'.json')).read_text())
        self.data['id']=id

    def box(self,x,y,z,w,h,d,material,**faces):
        assert all(isinstance(n,int) and n>=0 for n in (w,h,d)),(w,h,d)
        assert (w,h,d).count(0)<=1
        low=[x-w/2,y,z-d/2]
        high=[x+w/2,y+h,z+d/2]
        max_x,max_z,max_y=self.limits
        assert y>=4 and abs(x)+w/2<=max_x and abs(z)+d/2<=max_z and y+h<=max_y,(low,high)
        ramp=RAMPS.get(material,material).split()
        assert len(ramp)==7,material
        transparent=any(rgba(t)[6:]!='FF' for t in ramp)
        planes={'up':(w,d),'down':(w,d),'south':(w,h),'north':(w,h),'east':(d,h),'west':(d,h)}
        # A single zero extent is a real double-sided sheet in PartMesh.
        planes={key:size for key,size in planes.items() if 0 not in size}
        assert not faces.keys()-planes.keys(),(self.data['id'],faces.keys(),planes.keys())
        sprites={}
        for f,(a,b) in planes.items():
            colours=dict(zip('0123456',ramp))
            pattern=faces.get(f,['.'*a]*b)
            if isinstance(pattern,tuple) and len(pattern)==2 and isinstance(pattern[1],dict):
                pattern,extra=pattern
                colours.update(extra)
            if isinstance(pattern,str): pattern=pattern.split()
            assert len(pattern)==b and all(len(r)==a for r in pattern),(self.data['id'],f,a,b,pattern)
            pixels=[[rgba(colours[t] if t!='.' else ramp[default(material,f,i,j,a,b)])
                     for i,t in enumerate(row)] for j,row in enumerate(pattern)]
            sprites[f]=assemble.sprite(pixels,f)
        self.data['elements'].append({'from':low,'to':high,'faces':sprites,'tint':False,'translucent':transparent})
        for key in ('visual','collision'):
            bounds=self.data[key]
            bounds['from']=list(map(min,bounds['from'],low))
            bounds['to']=list(map(max,bounds['to'],high))

    def print_on_board(self,x,z,rows,ink):
        # Flush printed contacts share the board sprite so there is no depth tie.
        host=self.data['elements'][1]['faces']
        w,h=len(rows[0]),len(rows)
        left,back=int(16.5+x-w/2),int(4.5+z-h/2)
        assert 0<=left<=33-w and 0<=back<=9-h
        sprite=next(src for src,key in assemble.SPRITES.items() if key==host['up'])
        art=[[row[i:i+8] for i in range(0,len(row),8)] for row in sprite[::-1]]
        for j,row in enumerate(rows):
            assert len(row)==w
            for i,k in enumerate(row):
                if k!='.':
                    art[back+j][left+i]=rgba(ink[k])
        host['up']=assemble.sprite(art,'up')

    def write(self):
        (OUT/(self.data['id']+'.json')).write_text(json.dumps(self.data))


def main():
    index=[]
    for name in sys.argv[1:] or FAMILIES:
        title,colour=FAMILIES[name]
        module=importlib.import_module(('simple.' if SIMPLE else '')+name)
        assert len(set(module.NAMES))==len(module.NAMES)==8
        forms=set()
        for v,letter in enumerate('ABCDEFGH'):
            b=Model(colour,name+'_'+letter,module.STOPS[v] if SIMPLE else None)
            module.draw(b,v)
            forms.add(str([(box['from'],box['to']) for box in b.data['elements']]))
            b.write()
        print(title,len(forms),'different constructions')
        index.append('\t'.join([name,title,*module.NAMES]))
    (WORK/'index.tsv').write_text('\n'.join(index))
    (WORK/'sprites.json').write_text(json.dumps({key:rows for rows,key in assemble.SPRITES.items()}))
    # The same shadow fill as the unpowered parts in the selection sheets.
    src=Path('display/src/main/java/com/minecart/display/render/engine/InstancedShader.java').read_text()
    find='texel.rgb * shade(N, v_worldPos, sf)'
    assert src.count(find)==1
    (WORK/'InstancedShader.java').write_text(src.replace(find,
        'texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38))'))


if __name__=='__main__':
    main()
