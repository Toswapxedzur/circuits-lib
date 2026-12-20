"""Build only the requested 6688 selections and the third vibration-switch round."""
import json
import sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
import model
from model import Part, assemble, compose
sys.path.insert(0,str(HERE.parent))
import accessories, cables, circuits, drive, fans, fittings, optics, spring, transducers, variants
import revisions as rev
sys.path.append(str(HERE.parents[1]/'crank-laser'))
import laser_cases

WORK = model.WORK/'picks'
model.OUT = assemble.ART = compose.OUT = WORK/'assets/models/parts'
model.OUT.mkdir(parents=True,exist_ok=True)

PAGES = [
    ('vibration','Vibration switch',2,[
        ('A','Black sleeve'),('B','Silver end caps'),('C','Crimped seams'),('D','Folded contacts')]),
    ('revised','Motors, light and controls',3,[
        ('slowmotor','Low-speed motor  ·  A'),('fan','Fan  ·  Plain white'),('rotor','Rotor  ·  A without ring'),
        ('spotlight','Spotlight  ·  B enlarged'),('tilt','Tilt switch  ·  Sealed'),('mic','Microphone  ·  Upright'),
        ('audio','Audio cable  ·  B, clear split'),('snap','Wire  ·  #1 and #2'),('radio','FM radio  ·  C')]),
    ('selected','Optics, leads and accessories',3,[
        ('tree','Fiber-optic tree  ·  A'),('holder','Tree holder  ·  A'),('guide','Light guide  ·  A'),
        ('adapters','Fiber adapters  ·  A'),('fiber','Optical fiber  ·  A'),('jumper','Jumper leads  ·  A'),
        ('wire','Metal wire  ·  A'),('cover','Battery cover  ·  A'),('hooks','Metal hooks  ·  B'),
        ('magnet','Magnet  ·  A'),('probe','Maze probe  ·  A'),('ir','IR receiver  ·  B'),
        ('photodiode','Photodiode  ·  A'),('piezo','Piezo sounder  ·  B'),('press','Push button  ·  existing A')]),
    ('shared','Shared cases and ratings',4,[(k,m.PARTS[k][0]) for m in (circuits,variants)
                                         for k in m.PARTS if k!='radio'])
]


def choice(key):
    if key in 'ABCD' and len(key)==1:
        b = Part('shake_'+key,'green',11)
        rev.vibration(b,'ABCD'.index(key))
        return b
    if key=='press':
        b = Part('chosen_press')
        rev.button(b)
        return b
    module, = [m for m in (accessories,cables,circuits,drive,fans,fittings,optics,spring,transducers,variants)
               if key in m.PARTS]
    label,base,stop = module.PARTS[key]
    b = Part('chosen_'+key,base,stop)
    custom = dict(spotlight=rev.spotlight,tilt=rev.tilt,mic=rev.microphone,
                  audio=lambda b:cables.audio(b,1,clear=True),snap=rev.wire,
                  fan=lambda b:fans.fan(b,2,blades=0,plain=True),rotor=lambda b:fans.rotor(b,0,ring=False))
    if key in custom:
        custom[key](b)
    else:
        module.draw(b,key,dict(radio=2,hooks=1,ir=1,piezo=1).get(key,0))
    return b


def main():
    # Selected E/G laser at rest, as a scale reference for the larger spotlight.
    laser = Part('reference_laser','white',6)
    for sign in (-1,1):
        laser.print_on_board(sign*8,0,['xxxxx'],{'x':'8094B2'})
    laser_cases.fork(laser,'green',1)
    laser_cases.hood(laser,laser_cases.RUBY,8)
    laser.finish()
    rows = []
    for page,title,cols,items in PAGES:
        for key,label in items:
            b = choice(key)
            if key=="press":
                # Existing stock frame has intersecting corner bars. Keep the approved geometry intact.
                b.write()
                w,h = 35,17
            else:
                w,h = b.finish()
            if key=='snap':
                assert len(b.data['elements'])==9
            scale = int(min(24,(1720/cols-52)/w, (265 if page=='selected' else 322)/h))
            if key in ('slowmotor','fan','rotor','spotlight','tilt','mic','audio','radio','snap'):
                scale = 13
            if page=='vibration':
                scale = 22
            rows.append('\t'.join([page,title,str(cols),b.data['id'],label,str(scale)]))
    (WORK/'index.tsv').write_text('\n'.join(rows))
    (WORK/'sprites.json').write_text(json.dumps({key:rows for rows,key in assemble.SPRITES.items()}))
    src = Path('display/src/main/java/com/minecart/display/render/engine/InstancedShader.java').read_text()
    find = 'texel.rgb * shade(N, v_worldPos, sf)'
    assert src.count(find)==1
    (WORK/'InstancedShader.java').write_text(src.replace(find,
        'texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38))'))
    print(len(rows),'drawings')


if __name__=='__main__':
    main()
