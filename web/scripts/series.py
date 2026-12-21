"""Package the handoff's full selection, preserving face order, RGBA and bindings."""
import json
import sys
from pathlib import Path

build = Path('display/build')
picks = build / '6688/picks'
out = Path(__file__).resolve().parents[1] / 'art'
out.mkdir(exist_ok=True)
models, sprites, labels = {}, {}, {}
tiles = {}


def load(path):
    return json.loads(path.read_text())


def tile(rows):
    key = tuple(rows)
    if key not in tiles:
        name = 'art_' + str(len(tiles))
        tiles[key] = name
        sprites[name] = rows
    return tiles[key]


def take(group, source, name):
    if name in models:
        return
    atlas = atlases[group]
    m = load(group/'assets/models/parts'/(source+'.json'))
    m['id'] = name
    for field in ('quads', 'movables', 'elements'):
        m.setdefault(field, [])
    for element in m['elements']:
        for face, token in element['faces'].items():
            element['faces'][face] = tile(atlas[token])
    for quad in m['quads']:
        quad['sprite'] = tile(atlas[quad['sprite']])
    for moving in m['movables']:
        child = moving['part']
        moving['part'] = 'motor_rotor' if child == 'selection_D_fan' else child
        take(group, child, moving['part'])
    models[name] = m


def register(m):
    # Preview extents include tall details. Only the plate sets socket height.
    # Five-snap audio cases and the radio have drawn sites but no circuit pinout.
    if m['id'] in ('radio', 'recording', 'music', 'alarm', 'space', 'amp'):
        points = [(-12, 6), (0, 6), (12, 6)]
        if m['id'] != 'radio':
            points += [(-12, -6), (12, -6)]
        m['connectors'] = [dict(at=[x, 0, z], terminal=i) for i, (x, z) in enumerate(points)]
    if m['connectors']:
        if m['id'] != 'battery_cell':
            m['collision']['to'][1] = 5
        if m['id'] in ('generator', 'fan', 'slowmotor', 'spotlight'):
            plate = 'battery' if m['id'] == 'generator' else 'resistor'
            m['collision'] = load(Path('display/src/main/resources/models/parts', plate+'.json'))['collision']
    else:
        # Loose accessories were drawn on a preview plinth. Rest them on the
        # board's one-unit posts without inventing electrical terminals.
        dy = 1 - m['collision']['from'][1]
        for b in [*m['elements'], m['collision'], m['visual']]:
            for edge in ('from', 'to'):
                b[edge][1] += dy
        for quad in m['quads']:
            for p in quad['corners']:
                p[1] += dy


atlases = {g: load(g/'sprites.json') for g in [picks, build/'dials', build/'instruments']}
renames = dict(dynamo_D='generator', D_fan='motor_rotor', reference_laser='laser',
               large_8='digit', reed_B='reed', touch_B='touch', photo_A='photo',
               strip4_V='voltmeter', strip4_A='ammeter', snap='wire_1',
               lit_A_led='lit_led', lit_B_lamp='lit_lamp')
for row in (picks/'series.tsv').read_text().splitlines():
    for cell in row.split('\t'):
        key, source, label = cell.split('|')
        name = renames.get(key, key[2:] if key[1] == '_' else key)
        take(picks, source, name)
        if name != 'motor_rotor' and not name.startswith('lit_'):
            register(models[name])
            labels[name] = label.split(' ·')[0]
assert len(labels) == 61
for n in range(10):
    take(build/'instruments', 'large_'+str(n), 'digit_'+str(n))
for kind in 'AV':
    for n in range(9):
        key = f'strip{n}_{kind}'
        take(build/'dials', key, key)

# Wire #1 uses A's end caps. Extend its matching finish across #2–7.
sys.path.insert(0, str(Path('docs/renders/selection').resolve()))
import selected
for name in ['tee_blue', *(f'wire_{n}' for n in range(2, 8))]:
    letter = 'B' if name == 'tee_blue' else 'A'
    selected.save(name, letter, load(Path('display/src/main/resources/models/parts', name+'.json')), False)
    atlases[selected.WORK] = {v:k for k,v in selected.assemble.SPRITES.items()}
    take(selected.WORK, letter+'_'+name, name)
    labels[name] = 'Tee' if name == 'tee_blue' else 'Wire #' + name[-1]


def dump(name, data):
    # One record per line for reviewable updates to individual drawings and tiles.
    lines = [json.dumps(k)+':'+json.dumps(v, separators=(',', ':')) for k,v in data.items()]
    (out/name).write_text('{\n'+',\n'.join(lines)+'\n}\n')


dump('models.json', models)
dump('sprites.json', sprites)
dump('selection.json', dict(revision=sys.argv[1], labels=labels))
print(len(models), 'models and poses,', len(sprites), 'unique sprites')
