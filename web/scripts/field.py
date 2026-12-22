"""Bake the six selected handoff models from import-field.sh, including movable meshes."""
import json
from math import hypot
from pathlib import Path

build = Path('display/build/field')
out = Path(__file__).resolve().parents[1] / 'art'
atlas = json.loads((build/'sprites.json').read_text())
index = {row.split('\t')[0]: row.split('\t')[11:] for row in (build/'index.tsv').read_text().splitlines()}
sprites, models, labels = {}, {}, {}


def load(source, name):
    model = json.loads((build/'assets/models/parts'/f'{source}.json').read_text())
    assert model['id'] == source
    model['id'] = name
    model.setdefault('quads', [])
    for box in model['elements']:
        for face, key in box['faces'].items():
            token = 'field_' + key
            sprites[token] = atlas[key]
            box['faces'][face] = token
    return model


def register(group, choice, name, title):
    i = ord(choice) - ord('A')
    source = f'{group}_{i}'
    labels[name] = title
    model = models[name] = load(source, name)
    pins = [(-12, 6), (0, 6), (12, 6)]
    if group == 'colour':
        pins.extend([(-12, -6), (12, -6)])
    for x, z in pins:
        assert any(e['from'] == [x-1.5, 4, z-1.5] and e['to'] == [x+1.5, 5, z+1.5]
                   for e in model['elements'])
    model['connectors'] = [dict(terminal=j, at=[x, 0, z]) for j, (x, z) in enumerate(pins)]
    model['collision']['to'][1] = 5
    if index[group]:
        x, y, z, axis = index[group][i].split(',')
        pivot = list(map(float, (x, y, z)))
        fixed = load(source+'base', name)
        child = '$head_'+name
        moving = load(source+'rotor', child)['elements']
        assert model['elements'] == fixed['elements'] + moving
        models[child] = dict(id=child, elements=moving, movables=[], quads=[])
        model['elements'] = fixed['elements']
        model['movables'] = [dict(part=child, at=[0, 0, 0], bindingType='rotate', channel='spin',
                                   axis=[0, int(axis == 'Y'), int(axis == 'Z')], pivot=pivot, degPerUnit=1)]
        # Bounds for selection and framing include the entire swept arm.
        a, b = (0, 2) if axis == 'Y' else (0, 1)
        radius = max(hypot(e[s][a]-pivot[a], e[t][b]-pivot[b])
                     for e in moving for s in ('from','to') for t in ('from','to'))
        for k in (a, b):
            box = model['visual']
            box['from'][k] = min(box['from'][k], pivot[k]-radius)
            box['to'][k] = max(box['to'][k], pivot[k]+radius)


register('colour', 'A', 'color_sensor', 'Light color sensor')
register('rangefinder', 'A', 'rangefinder', 'Optical distance sensor')
register('wind', 'F', 'anemometer', 'Wind speed sensor')
register('pressure', 'A', 'barometer', 'Air pressure sensor')
register('compact', 'B', 'servo_compact', 'Compact servo')
register('torque', 'F', 'servo_heavy', 'Heavy-duty servo')
for name, data in [('models', models), ('sprites', sprites), ('labels', labels)]:
    lines = [json.dumps(k)+':'+json.dumps(v, separators=(',', ':')) for k, v in data.items()]
    (out/f'field-{name}.json').write_text('{\n'+',\n'.join(lines)+'\n}\n')
