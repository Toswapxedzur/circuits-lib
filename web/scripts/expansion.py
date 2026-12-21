"""Import the selected artwork from the staged outputs of import-expansion.sh."""
import json
from pathlib import Path

build = Path('display/build')
out = Path(__file__).resolve().parents[1] / 'art'
models, sprites, labels = {}, {}, {}
tiles = {}


def load(path):
    return json.loads(path.read_text())


atlases = {group: load(build/group/'sprites.json')
           for group in ('magnetics', 'power', 'crossing', 'expansion')}


def tile(rows):
    # Each generator has a local sprite namespace. Intern by actual RGBA rows.
    key = tuple(rows)
    if key not in tiles:
        name = 'expansion_' + str(len(tiles))
        tiles[key] = name
        sprites[name] = rows
    return tiles[key]


def take(group, source, name):
    atlas = atlases[group]
    m = load(build/group/'assets/models/parts'/(source+'.json'))
    assert m['id'] == source and name not in models
    m['id'] = name
    for field in ('quads', 'movables', 'elements'):
        m.setdefault(field, [])
    for element in m['elements']:
        for face, token in element['faces'].items():
            element['faces'][face] = tile(atlas[token])
    for quad in m['quads']:
        quad['sprite'] = tile(atlas[quad['sprite']])
    for binding in m['movables']:
        child = '$head_' + name
        take(group, binding['part'], child)
        binding['part'] = child
        if name == 'electromagnet':
            binding['channel'] = 'tilt'
    models[name] = m
    return m


# Match the panel drawing order. The relay's rear pair is the coil. Transformer
# windings run front to back. The bridge has + at rear left and − at front right.
front = [(-12, 6), (0, 6), (12, 6)]
rear = [(-12, -6), (12, -6)]
panels = {
    'relay': front + rear,
    **dict.fromkeys(('motion', 'servo_b', 'servo_f', 'counter'), front),
    **dict.fromkeys(('transformer', 'signal', 'selector', 'bridge', 'fork', 'range', 'scope'),
                    [front[0], front[2]] + rear),
}


def register(m, name):
    # Study collision boxes include overhang and the head's entire sweep.
    # Mounting uses only the plate. Keep the full sweep in the visual bounds.
    plate = m['elements'][0]
    m['collision']['from'] = [plate['from'][0], -1, plate['from'][2]]
    m['collision']['to'] = [plate['to'][0], 5, plate['to'][2]]
    if name in panels:
        m['connectors'] = [dict(at=[x, 0, z], terminal=i)
                           for i, (x, z) in enumerate(panels[name])]
    else:
        assert len(m['connectors']) == 2, name
    for pin in m['connectors']:
        x, _, z = pin['at']
        assert any(b['from'] == [x-1.5, 4, z-1.5] and b['to'] == [x+1.5, 5, z+1.5]
                   for b in m['elements']), (name, pin)


def part(group, source, name, label, active=None):
    labels[name] = label
    register(take(group, source, name), name)
    if active:
        register(take(group, active, '$on_'+name), name)


part('magnetics', 'relay_A_rest', 'relay', 'Relay', 'relay_A_active')
part('magnetics', 'pivot_C', 'electromagnet', 'Electromagnet')
part('magnetics', 'solenoid_H_rest', 'solenoid', 'Solenoid', 'solenoid_H_active')
part('power', 'transformer_pick', 'transformer', 'Transformer')
part('power', 'fuse_pick_rest', 'fuse', 'Fuse', 'fuse_pick_active')
part('power', 'breaker_pick_rest', 'breaker', 'Circuit breaker', 'breaker_pick_active')
part('crossing', 'signal_G_-1', 'signal', 'Traffic light')
for state, colour in enumerate(('red', 'amber', 'green')):
    register(take('crossing', f'signal_G_{state}', f'${colour}_signal'), 'signal')
part('crossing', 'gate_H_0', 'gate', 'Lifting barrier')
part('crossing', 'bell_C_0', 'bell', 'Electric bell', 'bell_C_1')

# The picks index includes the modified knife and solid bridge, both servo
# drawings and the selected endpoint poses. Avoid shadowing the hand generator.
for row in (build/'expansion/index.tsv').read_text().splitlines():
    selection, title, letter, source, _, paired = row.split('\t')
    assert selection == 'picks'
    name = source.split('_')[0]
    label = title.split('  ')[1]
    if name == 'servo':
        name += '_' + letter.lower()
        label += ' ' + letter
    if name == 'generator':
        name = 'wave'
    part('expansion', source+'0', name, label, source+'1' if paired == '1' else None)


def rotary(name, axis, pivot, elements, quads, degrees=1):
    child = '$head_' + name
    models[child] = dict(id=child, elements=elements, quads=quads, movables=[])
    models[name]['movables'] = [dict(part=child, at=[0, 0, 0], bindingType='rotate',
                                     channel='spin', axis=axis, pivot=pivot, degPerUnit=degrees)]


# Split at the spline, preserving the hole cutouts. The two selected quarter
# turns are in opposite directions. Check every box against the drawn endpoint.
for name, y, sign in [('servo_b', 18, 1), ('servo_f', 17, -1)]:
    body = models[name]['elements']
    arm = [e for e in body if e['from'][1] >= y]
    models[name]['elements'] = [e for e in body if e['from'][1] < y]
    rotary(name, [0, sign, 0], [2, y, -3], arm, [])
    endpoint = models['$on_'+name]['elements']
    assert len(body) == len(endpoint) and arm
    for a, b in zip(body, endpoint):
        if a['from'][1] < y:
            assert a == b
            continue
        points = [[2 + sign*(z+3), h, -3 - sign*(x-2)] for x, h, z in (a['from'], a['to'])]
        assert list(map(min, *points)) == b['from'] and list(map(max, *points)) == b['to']

compass = models['compass']
assert len(compass['quads']) == 18
rotary('compass', [0, -1, 0], [0, 8, 0], [], compass['quads'])
compass['quads'] = []

# The drum and flanges share a shaft. Leave the cheeks, cable and hook in
# their drawn positions. Like other motor shafts, the drive reports turns.
winch = models['winch']
frame = winch['elements']
assert len(frame) == 27 and frame[15]['from'] == [-4.5, 10, -3.5]
drum = (15, 16, 19)
rotary('winch', [1, 0, 0], [0, 13, -.5], [frame[i] for i in drum], [], 360)
winch['elements'] = [e for i, e in enumerate(frame) if i not in drum]


def dump(name, data):
    lines = [json.dumps(k)+':'+json.dumps(v, separators=(',', ':')) for k, v in data.items()]
    (out/f'expansion-{name}.json').write_text('{\n'+',\n'.join(lines)+'\n}\n')


assert len(labels) == 31
dump('models', models)
dump('sprites', sprites)
dump('labels', labels)
print(len(labels), 'expansion parts,', len(models), 'models and poses,', len(sprites), 'sprites')
