"""Bake the selected cloud strokes and a weather station for the ocean scene."""
from pathlib import Path
import json
import sys

renders=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(renders/'baseboard'))
from plain import tile,preview,cloud
sys.path.insert(0,str(renders/'motion/field'))
import wind, pressure

work=Path('display/build/ground')
out=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=work/'assets/models/parts'
out.mkdir(parents=True,exist_ok=True)


def sea():
    # Reuse the same run lengths, lean and stepped contours as the board.
    # Wrap strokes themselves so both ends of a long bank connect at a seam.
    size=672
    field=[[0]*size for _ in range(size)]
    for j in range(size//7):
        for i in range(size//14):
            for z,l,r,ink in cloud.strokes(i,j):
                for x in range(l,r):
                    field[z%size][x%size]=ink
    # Tone offsets only. Keep the alpha uniform across the entire tile.
    assert {t for row in field for t in row}==set(range(-3,4))
    (work/'cloud.bin').write_bytes(bytes(t+3 for row in field for t in row))


def hardware(name,v,model,paint,faces):
    for metal in (0,1):
        def stamp(i,f,rows,palette):
            if (model['elements'][i]['from'][1]==4)==bool(metal):
                paint(i,f,rows,palette)
        preview.compose.boards.hardware(model,metal,stamp)


def mount(part,x,z):
    for e in part['elements']:
        station.data['elements'].append(preview.model.translated(e,x,7,z))


sea()
board=preview.Study('ground_board')
tile(board,7,5,False,-42,-30,'cloud')
board.finish()
station=preview.Study('weather_station')
station.data['elements']=list(board.data['elements'])
source=Path('display/src/main/resources/models/parts/solar_panel.json')
preview.assemble.draw('solar_panel',2,json.loads(source.read_text()),hardware)
solar=json.loads((out/'C_solar_panel.json').read_text())
assert not solar['quads']
mount(solar,24,-6)
for art,key,v,z in [(wind,'wind',5,-6),(pressure,'pressure',0,18)]:
    module=preview.Study(key+'_a','radio:teal')
    pose=art.draw(module,v)
    if art is wind:
        index,pin,axis=pose
        assert (pin,axis)==((0,16.5,-1),'Z')
        rotor=preview.Study('wind_rotor')
        rotor.data['elements']=module.data['elements'][index:]
        del module.data['elements'][index:]
        rotor.finish()
    mount(module.data,-12,z)
station.finish()
preview.write_preview(work,[])

# Feed the two preview-only uniforms through the existing board renderer.
# Both replacements are compiled in the isolated preview classpath.
engine=Path('display/src/main/java/com/minecart/display/render/engine')
renderer=(engine/'EngineRenderer.java').read_text()
bind='shader.setUniformf("u_lightDir", lightDir.x, lightDir.y, lightDir.z);'
assert renderer.count(bind)==1
(work/'EngineRenderer.java').write_text(renderer.replace(bind,bind+
    '\n        shader.setUniformf("u_weather",Ground.weather,Ground.cover);'))
shader=work/'InstancedShader.java'
fragment=shader.read_text()
# At sunset adjacent shadow samples on the same flat plate can occlude
# each other. Scale the comparison bias with the grazing angle.
bias='u_shadowBias * (2.0 - ndl)'
assert fragment.count(bias)==1
fragment=fragment.replace(bias,
    'u_shadowBias * max(2.0 - ndl, 0.65 / max(abs(dot(N,u_lightDir)),0.05))')
lighting='gl_FragColor = vec4(texel.rgb * shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38)), texel.a);'
assert fragment.count(lighting)==1
shader.write_text(fragment.replace('uniform vec3 u_ambient;',
    'uniform vec2 u_weather; uniform vec3 u_ambient;').replace(lighting,"""
            float sunset = max(0.0, 1.0-abs(u_weather.x-1.0));
            float mist = max(0.0, 1.0-abs(u_weather.x-2.0));
            if(u_weather.x==4.0)mist=0.87;
            if(u_weather.x==5.0)mist=0.62;
            float ambient = abs(N.y)<0.5 ? 0.74 : 0.46;
            float soft = mix(ambient, 0.94, max(mist, 0.41*u_weather.y));
            vec3 rgb = texel.rgb * shade(N, v_worldPos, mix(sf,1.0,soft));
            vec3 tint = mix(vec3(1.0),vec3(1.09,0.93,0.91),sunset);
            tint = mix(tint,vec3(0.94,0.98,1.01),mist);
            vec3 bounce = mix(vec3(0.47,0.81,1.0),vec3(0.76,0.61,0.96),sunset);
            rgb = rgb*tint + bounce*(0.045+0.045*mist)*(1.0-rgb);
            rgb += vec3(1.0,0.75,0.42)*max(0.0,dot(N,u_lightDir))*sf*
                   (1.0-mist)*(0.07+0.11*sunset)*(1.0-u_weather.y*0.65);
            if(u_weather.x==3.0){
                rgb*=vec3(.56,.68,.91);
                rgb+=vec3(.052,.117,.194)*max(0.,dot(N,u_lightDir))*sf;
            }else if(u_weather.x==4.0)rgb*=vec3(.815,.914,.95);
            else if(u_weather.x==5.0)rgb=mix(rgb,vec3(.91,.92,1.),.068);
            gl_FragColor = vec4(rgb,texel.a);
"""))
