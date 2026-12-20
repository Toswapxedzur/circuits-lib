"""A–H registered on the BC3b base. Verify physical dimensions against atlas sizes."""
from pathlib import Path
import json,math,sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'sensors'))
import compose
from compose import assemble
import classic,linear,badge,strip

WORK=Path('display/build/dials')
compose.OUT=assemble.ART=WORK/'assets/models/parts'
compose.OUT.mkdir(parents=True,exist_ok=True)
choices=[(classic,0),(linear,0),(badge,0),(classic,1),(classic,2),(linear,1),(badge,1),(classic,3)]


def check(m,sprites):
    sheets=[]
    for e in m['elements']:
        dx,dy,dz=[b-a for a,b in zip(e['from'],e['to'])]
        assert all(t==int(t) for t in (dx,dy,dz))
        for f,name in e['faces'].items():
            w,h=(dx,dz) if f in ('up','down') else (dy,dz) if f in ('east','west') else (dx,dy)
            sheets.append((name,w,h))
    for q in m['quads']:
        a,b,c,d=q['corners']
        assert math.isclose(math.dist(a,b),q['w']) and math.isclose(math.dist(c,d),q['w'])
        assert math.isclose(math.dist(b,c),q['h']) and math.isclose(math.dist(a,d),q['h'])
        sheets.append((q['sprite'],q['w'],q['h']))
    for name,w,h in sheets:
        assert len(sprites[name])==h and all(len(r)==w*8 for r in sprites[name]),(name,w,h)
    return len(sheets)


def generate():
    models=[]
    labels=[]
    for letter,(module,i) in zip('ABCDEFGH',choices):
        labels.append(module.NAMES[i])
        for kind in 'VA':
            b=compose.Model('azure',f'dial{letter}_{kind}',module.STOPS[i])
            module.draw(b,i,kind)
            b.write()
            models.append(b.data)
        a,b=models[-2:]
        assert a['connectors']==b['connectors']
        assert [(e['from'],e['to']) for e in a['elements']]==[(e['from'],e['to']) for e in b['elements']]
        assert a['quads'][0]['corners']==b['quads'][0]['corners']
        assert any(x['faces']!=y['faces'] for x,y in zip(a['elements'],b['elements']))
    strip.generate(compose,models)
    sprites={key:rows for rows,key in assemble.SPRITES.items()}
    print(len(models),'meters,',sum(check(m,sprites) for m in models),'surfaces checked at 1:1')
    (WORK/'labels.txt').write_text('\n'.join(labels))
    (WORK/'sprites.json').write_text(json.dumps(sprites))
    path=Path('display/src/main/java/com/minecart/display/render/engine/InstancedShader.java')
    old='texel.rgb * shade(N, v_worldPos, sf)'
    glsl=path.read_text()
    assert glsl.count(old)==1
    (WORK/'InstancedShader.java').write_text(glsl.replace(old,
        'texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38))'))


if __name__=='__main__':
    generate()
