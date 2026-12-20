"""Generate one self-contained set of models and texture references for preview only."""
import json
from pathlib import Path
import sys
from importlib import import_module

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'sensors'))
import compose
from compose import Model,assemble
from simple import photo,reed,touch

WORK=Path('display/build/instruments')
compose.OUT=assemble.ART=WORK/'assets/models/parts'
compose.OUT.mkdir(parents=True,exist_ok=True)


def selected():
    # Keep the ceramic tile and winding. The two ends now go straight down.
    b=Model('yellow','photo_A',5)
    for x in (-5,5):
        b.box(x,4,0,1,2,0,'steel',south='5 3',north='5 3')
    b.box(0,6,0,13,2,9,'cream',up=('''
        6666655555554
        55hhh55rrr554
        55h5r55r5r554
        55h5r55r5r554
        5hh5r55r5rdd4
        5555r55r55554
        5455r55r55444
        5444rddr44443
        4444444444433
    ''',photo.RUST),south='4445544443333 3333332222221')
    b.write()
    for name,module in [('reed',reed),('touch',touch)]:
        b=Model('lime',name+'_B',module.STOPS[1])
        module.draw(b,1)
        b.write()


def instruments(family):
    module=import_module(family)
    assert len(set(module.NAMES))==len(module.NAMES)==8
    for v,letter in enumerate('ABCDEFGH'):
        for state in ('V','A') if family=='meters' else ('on','off'):
            b=Model('azure' if family=='meters' else 'white',family+letter+'_'+state,module.STOPS[v])
            if family!='meters':
                # A cool trace stays legible against the white output boards.
                length=11-module.STOPS[v]
                for side in (-1,1):
                    b.print_on_board(side*(10+module.STOPS[v])/2,0,['x'*length],{'x':'8094B2'})
            module.draw(b,v,state if family=='meters' else state=='on')
            b.write()
    return '\t'.join([family,*module.NAMES])


if __name__=='__main__':
    selected()
    groups=sys.argv[1:] or ['meters','digit','bars']
    index=[instruments(name) for name in groups if name!='sensors']
    if 'digit' in groups:
        import small_digit,large_digit
        small_digit.generate()
        large_digit.generate()
    (WORK/'index.tsv').write_text('\n'.join(index))
    (WORK/'sprites.json').write_text(json.dumps({key:rows for rows,key in assemble.SPRITES.items()}))
    path=Path('display/src/main/java/com/minecart/display/render/engine/InstancedShader.java')
    old='texel.rgb * shade(N, v_worldPos, sf)'
    glsl=path.read_text()
    assert glsl.count(old)==1
    (WORK/'InstancedShader.java').write_text(glsl.replace(old,
        'texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38))'))
