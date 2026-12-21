"""Import the selected F panels and H lens tubes from the staged square study."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path('docs/renders/square').resolve()))
import studies

source = Path('display/build/square')
out = Path(__file__).resolve().parents[1] / 'art'
atlas = json.loads((source/'sprites.json').read_text())
badges = (source/'badges.txt').read_text().splitlines()
models, sprites, labels, tiles = {}, {}, {}, {}


def load(name):
    return json.loads((source/'assets/models/parts'/(name+'.json')).read_text())


def save(model, name, pixels=atlas):
    assert name not in models and not model['quads']
    model['id'] = name
    for element in model['elements']:
        for face, key in element['faces'].items():
            rows = tuple(pixels[key])
            if rows not in tiles:
                tiles[rows] = 'square_' + str(len(tiles))
                sprites[tiles[rows]] = rows
            element['faces'][face] = tiles[rows]
    models[name] = model
    return name


def panel(width):
    # Bake the two glints and shaded edges in neutral grey. The live material
    # supplies colour and alpha, so no preview tint or opacity is applied twice.
    name = f'panel_insert_{width}'
    pane = studies.preview.Study(name)
    assemble = studies.preview.assemble
    studies.panels.draw(pane, studies.PANEL, width, studies.pivot(width, False),
                        assemble, color='#B4B4B4', opacity=1, reflectivity=.5)
    glass, = pane.data['elements']
    glass.update(translucent=True, aperture=True)
    return save(pane.data, name, {key: rows for rows, key in assemble.SPRITES.items()})


def tube(width, power):
    index = power + 3
    model = load(f'power{index}_{studies.BARREL}_{width}')
    # Keep both painted windows. One aperture represents the optical plane
    # at the middle of the bore, regardless of which way the beam enters.
    back, front = [e for e in model['elements'] if e['translucent']]
    front['aperture'] = True
    back['visualOnly'] = True
    name = save(model, f'tube_insert_{width}_{power}')

    # Check the actual atlas crop, including the shortest (nine-row) roof.
    roof = model['elements'][0]['faces']
    rows = sprites[roof['up']][::-1]
    start = ((width + 1)//2 - 2)*8
    badge = ''.join(row[start:start+40] for row in rows[-6:-1])
    assert badge == badges[index]
    mark = badge[:8] + badge[-8:] * 2
    for face in ('north', 'south'):
        assert mark in sprites[roof[face]][0]
    return name


def stand(mode, kind, title, width, insert):
    lens = mode == 'lens'
    study = 'convex_7' if lens else 'clear_5'
    base = load(f'{mode}_{study}_{width}')
    name = f'{kind}_{width}'
    frame, optic = base['movables']
    frame.update(part=save(load(frame['part']), name+'_frame'), channel='standFrame')
    optic.update(part=insert, channel='standInsert')
    for binding in (frame, optic):
        binding['pivot'] = [0, studies.pivot(width, lens), 0]

    # The study reserves the whole sweep in visual. Snap spacing and stack
    # height come only from the plate, including its underside sockets.
    for side, extreme in [('from', min), ('to', max)]:
        base['collision'][side] = [extreme(e[side][i] for e in base['elements']) for i in range(3)]
    assert base['collision']['to'] == [16.5 if width <= 12 else 22.5, 5, 10.5]
    save(base, name)
    labels[name] = f'{title} · {width} px'


def dump(kind, data):
    rows = [json.dumps(k)+':'+json.dumps(v, separators=(',', ':')) for k, v in data.items()]
    (out/f'square-{kind}.json').write_text('{\n'+',\n'.join(rows)+'\n}\n')


assert len(set(badges)) == 7
for width in studies.WIDTHS:
    glass = panel(width)
    stand('pan', 'panel_h', 'Horizontal panel', width, glass)
    stand('tilt', 'panel_v', 'Vertical panel', width, glass)
    stand('both', 'panel_dual', 'Dual-axis panel', width, glass)
    powers = {p: tube(width, p) for p in range(-3, 4)}
    stand('lens', 'tube', 'Lens tube', width, powers[2])

out.mkdir(exist_ok=True)
dump('models', models)
dump('sprites', sprites)
dump('labels', labels)
print(len(labels), 'square stands,', len(models), 'models,', len(sprites), 'sprites')
