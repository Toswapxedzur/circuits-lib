"""Regenerate the A–H artwork in isolation, with a shared winding texture library."""
from importlib import import_module
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'6688'))
import model
from model import Part, assemble, compose
sys.path.insert(0,str(HERE))

WORK = Path('display/build/magnetics')
OUT = model.OUT = compose.OUT = assemble.ART = WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)

FAMILIES = {
    'relay': ('Relays', 'panel:red', '2 × 3', '5 snaps'),
    'magnet': ('Electromagnets', 'teal', '1 × 3', '2 snaps'),
    'solenoid': ('Solenoids', 'white', '1 × 3', '2 snaps'),
}

ENAMEL = {
    'copper':'5C2921 873820 B95127 DF712E F19249 FFBB72 FFE1A6',
    'amber':'704021 97521D C36B1F E88929 FFA93E FFCD71 FFE8AE',
    'russet':'481F24 712B28 A53F2B C6552B E2713D F89757 FFCC92',
}


class Study(Part):
    def coil(self,x,y,z,w,h,d,axis='x',tone='copper'):
        """A single continuous winding. The axial grooves follow the spool direction.
        Reflect a broad band along the barrel so the ridges read as one material."""
        assert axis in ('x','y','z')
        faces = {'up':('xz',w,d),'down':('xz',w,d),
                 'north':('xy',w,h),'south':('xy',w,h),
                 'east':('zy',d,h),'west':('zy',d,h)}

        def colour(face,axes,i,j,wide,high):
            if face=='down':
                return '1'
            if axis not in axes:
                # End winding, visible around the iron shaft or under the flange.
                ring=min(i,j,wide-1-i,high-1-j)
                return str((4 if face=='up' else 2) + int(i+j<(wide+high)//3) - ring%2)
            # i,j are model pixels measured from the top left of each face.
            turn,across,size=(i,j,high) if axes[0]==axis else (j,i,wide)
            if face=='up':
                band=(4,5,6,5,4,4,3)
            elif face=='south':
                band=(4,5,5,4,3,3,2)
            elif face=='east':
                band=(3,3,4,3,2,2,1)
            else:
                band=(3,4,4,3,3,2,2)
            shade=band[min(6,int(7*(across+.5)/size))]
            return str(max(0,shade-(2 if turn%2 else 0)))

        art={face:[''.join(colour(face,axes,i,j,a,b) for i in range(a)) for j in range(b)]
             for face,(axes,a,b) in faces.items()}
        self.box(x,y,z,w,h,d,ENAMEL[tone],**art)


def geometry(b):
    return ([(e['from'],e['to']) for e in b.data['elements']],
            [q['corners'] for q in b.data['quads']])


def family(key, spec, paired, study=Study):
    title,base,size,snaps=spec
    names=[]
    silhouettes=set()
    for n,letter in enumerate('ABCDEFGH'):
        module=import_module(key+('_a' if n<4 else '_e'))
        assert len(module.NAMES)==4
        v=n%4
        names.append(module.NAMES[v])
        poses=[]
        for state in (('rest','active') if paired else ('rest',)):
            b=study(key+'_'+letter,base,11)
            b.data['id']=f'{key}_{letter}_{state}'
            first=len(b.data['elements'])
            module.draw(b,v,state=='active')
            for e in b.data['elements'][first:]:
                for corner in ('from','to'):
                    x,y,z=e[corner]
                    assert y%1==0 and x%1==z%1==.5,(b.data['id'],corner,e)
            b.finish()
            poses.append(b)
        shape=str(geometry(poses[0]))
        assert shape not in silhouettes,(key,letter)
        silhouettes.add(shape)
        if len(poses)==2:
            assert geometry(poses[0])!=geometry(poses[1]),(key,letter,'missing second pose')
            # Hold the same camera centre during a state change.
            for edge,op in [('from',min),('to',max)]:
                bound=list(map(op,zip(*(b.data['visual'][edge] for b in poses))))
                for b in poses:
                    b.data['visual'][edge]=bound
            for b in poses:
                b.write()
        print(key,letter,names[-1],len(poses),'poses')
    assert len(set(names))==8
    return '\t'.join([key,title,size,snaps,*names])


def write_preview(work, lines):
    (work/'index.tsv').write_text('\n'.join(lines))
    (work/'sprites.json').write_text(json.dumps({key:rows for rows,key in assemble.SPRITES.items()}))
    src=Path('display/src/main/java/com/minecart/display/render/engine/InstancedShader.java').read_text()
    find='texel.rgb * shade(N, v_worldPos, sf)'
    assert src.count(find)==1
    (work/'InstancedShader.java').write_text(src.replace(find,
        'texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38))'))


if __name__=='__main__':
    keys = sys.argv[1:] or [*FAMILIES, 'pivot']
    lines = [family(key, FAMILIES[key], key!='magnet') for key in keys if key != 'pivot']
    if 'pivot' in keys:
        import pivot
        lines.append(pivot.generate(Study, OUT))
        # The two selections use the original drawings, staged in the same atlas.
        for key, letter, module, v in [('relay','A','relay_a',0), ('solenoid','H','solenoid_e',3)]:
            b = Study(key+'_'+letter, FAMILIES[key][1], 11)
            import_module(module).draw(b, v, False)
            b.finish()
    write_preview(WORK, lines)
