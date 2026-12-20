"""Compose a new set of preview-only assets. One horizontal scale per comparison row."""
import importlib
import json
import sys
from pathlib import Path
from model import Part, WORK, assemble
sys.path.insert(0, str(Path(__file__).resolve().parent))

MODULES = 'drive fans stars vehicle stands grid optics cables accessories fittings spring transducers circuits variants pairings'
SHEETS = [
    ('motion','Motors and motion','slowmotor fan rotor car'),
    ('projection','Light and projection','spotlight projector dome clearrod'),
    ('supports','Stands and baseboard','standtop standshaft standbase grid'),
    ('optics','Fiber optics','tree holder guide adapters'),
    ('leads','Cables and leads','jumper audio wire fiber'),
    ('fittings','Small parts','snap cover hooks magnet'),
    ('switches','Switches and probe','key vibration tilt probe'),
    ('sensors','Light and sound','ir photodiode mic piezo'),
    ('cases','FM radio and shared designs','radio music alarm space recording amp rgb film20 film100'),
    ('pairings','Storage and assemblies','storage support plume mounted'),
]


def generate():
    modules = {}
    for file in MODULES.split():
        module = importlib.import_module(file)
        for key in module.PARTS:
            assert key not in modules
            modules[key] = module
    assert sorted(modules)==sorted(k for _,_,row in SHEETS for k in row.split())
    lines = []
    for page,(group,title,keys) in enumerate(SHEETS,1):
        if sys.argv[1:] and group not in sys.argv[1:]:
            continue
        for key in keys.split():
            module = modules[key]
            label,base,stop = module.PARTS[key]
            sizes,forms = [],set()
            for v,letter in enumerate('A' if group=='cases' and key!='radio' else 'ABCD'):
                b = Part(key+'_'+letter,base,stop)
                module.draw(b,key,v)
                sizes.append(b.finish())
                forms.add(str([(e['from'],e['to']) for e in b.data['elements']])+
                          str([q['corners'] for q in b.data['quads']]))
            assert len(forms)==len(sizes),key
            w,h = map(max,zip(*sizes))
            scale = int(min(402/w,256/h,24))
            print(key,len(forms),scale)
            lines.append('\t'.join([str(page),group,title,key,label,str(scale)]))
    (WORK/'index.tsv').write_text('\n'.join(lines))
    (WORK/'sprites.json').write_text(json.dumps({key:rows for rows,key in assemble.SPRITES.items()}))
    src = Path('display/src/main/java/com/minecart/display/render/engine/InstancedShader.java').read_text()
    find = 'texel.rgb * shade(N, v_worldPos, sf)'
    assert src.count(find)==1
    (WORK/'InstancedShader.java').write_text(src.replace(find,
        'texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38))'))


if __name__=='__main__':
    generate()
