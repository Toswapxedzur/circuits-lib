"""Compose the selected face art and draw the two powered emitters."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'collection'))
import assemble
import boards
import tees

WORK = Path('display/build/selection')
OUT = WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
assemble.ART = OUT
CHOICES = {
    'solar_panel':'C', 'speaker':'D', 'battery':'B', 'battery_cell':'B',
    'motor':'B', 'fan':'D', 'ic':'B', 'base_yellow':'B',
    'resistor':'C', 'diode':'A', 'transistor_npn':'B', 'transistor_pnp':'B',
    'switch':'A', 'press':'A', 'varres_bar':'A', 'varres_tee':'A', 'varres_clock':'D',
    'slider':'A', 'button':'A', 'pointer':'D',
    'capacitor_big':'D','capacitor_medium':'B','capacitor_small':'A',
    'cap_body_0':'D','cap_body_1':'B','cap_body_2':'A',
    'lamp':'ABCD', 'led':'A'
}


def combine(name,v,model,paint,faces):
    if name=='varres_tee':
        tees.draw(name,1,model,paint)
        boards.printed(name,model,faces,assemble.STOCK[name])
    if not model['connectors']:
        return
    # Use B only on the male studs. The negative-Y fence and recessed floor are A.
    for metal in (0,1):
        def hardware(i,f,rows,palette):
            if (model['elements'][i]['from'][1]==4)==bool(metal):
                paint(i,f,rows,palette)
        boards.hardware(model,metal,hardware)


def powered(name,v,model,paint,faces):
    combine(name,v,model,paint,faces)
    if name=='lamp':
        # Light below the lip, with a bright centre and amber light reflected in the lining.
        gold = 'ff921d72 ffb32872 ffd85072 ffe88372 fff6ad72 fffddf72 fffff872'
        film = [
            '0123210 1355431 2566542 2566652 1455542 1234431 0112210',
            '0123210 1353531 2456542 3566653 2456542 1343431 0122210',
            '0111110 1234321 1355531 1456541 1355531 1234321 0111110',
            '0122331 1245542 2356652 2466542 2555431 1344321 0112210',
        ][v].split()
        paint(19,'up',film,gold)
        paint(19,'down',film,gold)
        for i,face in enumerate(['east','west','south','north'],15):
            paint(i,face,['1233321','2455542','3566653','3566653','2455542','1233321','0111110'],
                  'f09a29 ffb132 ffd04c ffe571 fff292 fffbc1 fffff0')
    elif name=='led':
        # The hot die is separate from the transparent 7x7 lens. Keep its original alpha.
        die='e81214 ff291b ff5528 ff853e ffb45b ffe3a2 fffbed'
        glass='c3122072 e7111972 ff1a1772 ff372572 ff5d4672 ff978372 fff5ea72'
        front=['23332','34543','45654','35653','23432','01110']
        crown=['23432','45654','46664','35653','23432']
        for f in model['elements'][16]['faces']:
            paint(16,f,crown if f in ('up','down') else front,die)
        for f in model['elements'][17]['faces']:
            if f in ('up','down'):
                lens=['2455432','5643321','4533331','3333331','2333331','1222221','0111110']
            elif f in ('south','north'):
                lens=['2344432','4543321','3433321','2333321','1222221','1111110','0111000']
            else:
                lens=['2344432','1222332','1222321','1222221','1122211','0111110','0001100']
            paint(17,f,lens,glass)


def save(name,letter,source,lit):
    key = letter+'_'+name
    assemble.draw(name,'ABCD'.index(letter),source,powered if lit else combine)
    path = OUT/(key+'.json')
    study = json.loads(path.read_text())
    if name=='motor':
        study['movables'][0]['part']='D_fan'
    if lit:
        study['id']='lit_'+key
        path = OUT/(study['id']+'.json')
    path.write_text(json.dumps(study))


for name,letters in CHOICES.items():
    source = json.loads(Path('display/src/main/resources/models/parts',name+'.json').read_text())
    for letter in letters:
        if name in ('lamp','led'):
            save(name,letter,source,True)
        save(name,letter,source,False)
(WORK/'sprites.json').write_text(json.dumps({key:rows for rows,key in assemble.SPRITES.items()}))

# Compile this local shader only into the preview classpath. The stock renderer
# lights surfaces from outside. Its point light alone cannot illuminate the die
# facing away from the source inside it. Shade the powered core and film directly.
engine = Path('display/src/main/java/com/minecart/display/render/engine')
shader = (engine/'InstancedShader.java').read_text()
old = 'gl_FragColor = vec4(texel.rgb * shade(N, v_worldPos, sf), texel.a);'
new = """
            float fill = abs(N.y) < 0.5 ? 0.72 : 0.38;
            vec3 rgb = texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, fill));
            if (u_numLights == 1) {
                vec3 p = v_worldPos - u_lightPos[0];
                float edge = max(abs(p.x), abs(p.z));
                if (u_lightColor2[0].g < 0.3) {
                    // A red transparent lens over the white-hot centre of a solid die.
                    if (p.y >= -3.001 && edge < 3.51) {
                        if (texel.a < 0.8) {
                            rgb = texel.rgb;
                            texel.a *= 0.95 - 0.59 * smoothstep(0.07,0.24,texel.g) * (1.0-smoothstep(0.26,0.72,texel.g));
                        } else if (edge < 2.51 && p.y > -2.99) {
                            float heat = smoothstep(0.36, 0.87, texel.g);
                            rgb = texel.rgb + vec3(0.10,0.17,0.32) * heat;
                        }
                    }
                } else if (edge < 3.51 && p.y > -4.99) {
                    // Warm-white film and reflected light on the inward-facing walls.
                    if (texel.a < 0.8) {
                        rgb = texel.rgb;
                        texel.a = 0.91;
                    } else if (dot(N, p) < 0.0) {
                        rgb = texel.rgb;
                    } else {
                        float rim = smoothstep(-1.4,2.0,p.y);
                        rgb += vec3(0.14,0.06,0.005) * rim;
                    }
                }
            }
            gl_FragColor = vec4(rgb, texel.a);
"""
assert shader.count(old)==1
(WORK/'InstancedShader.java').write_text(shader.replace(old,new))
