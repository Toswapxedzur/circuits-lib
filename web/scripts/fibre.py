"""Import the clear C fittings and one articulated 4 px link per jacket width."""
import json
import sys
from pathlib import Path

source = Path('display/build/fibre')
out = Path(__file__).resolve().parents[1] / 'art'
atlas = json.loads((source / 'sprites.json').read_text())
models, tiles = {}, {}
choice = int((source / 'example.txt').read_text())
assert choice == 2 and (source / 'names.txt').read_text().splitlines()[choice] == 'Ribbed grip'


def read(name):
    return json.loads((source / 'assets/models/parts' / (name + '.json')).read_text())


def tile(name, flip=False):
    rows = tuple(atlas[name])
    # A half turn about Y also rotates the upper and lower face UVs.
    if flip:
        rows = tuple(''.join(row[i-8:i] for i in range(len(row), 0, -8)) for row in rows[::-1])
    return tiles.setdefault(rows, 'fibre_' + str(len(tiles)))


def fitting(name, key, centre, turn=False):
    model = read(name)
    model['id'] = key
    assert not model['quads'] and not model['connectors']
    opposite = dict(east='west', west='east', north='south', south='north')
    for box in model['elements']:
        assert box['translucent']
        box['faces'] = {
            opposite.get(face, face) if turn else face: tile(token, turn and face in ('up', 'down'))
            for face, token in box['faces'].items()
        }
    for box in [*model['elements'], model['visual'], model['collision']]:
        a, b = box['from'], box['to']
        for p in a, b:
            p[1] -= centre
        if turn:
            a[0], b[0] = -b[0], -a[0]
            a[2], b[2] = 3 - b[2], 3 - a[2]
    models[key] = model


# All C grips share the same tooling, including the 5 x 5 x 2 plug tip.
assert all(read(f'plug{choice}_{w}')['elements'] == read(f'plug{choice}_1')['elements'] for w in (2, 3, 4))
fitting(f'plug{choice}_1', '$fibrePlug', 12)
for kind in ('laser', 'spot', 'led', 'lamp', 'eye'):
    fitting(f'cap_{kind}12', '$fibre_' + kind, 20)
for size in (6, 8, 10, 12, 16, 20, 24):
    fitting(f'cap_tube{size}', f'$fibre_tube{size}', 20)
# The freestanding head rests on the board posts. Its open face points +Z.
fitting('cap_free12', 'collimator', 20 - 4.5, turn=True)
window, = [b for b in models['collimator']['elements'] if b['from'][2] == b['to'][2]]
assert window['from'] == [-2.5, 2, 2] and window['to'] == [2.5, 7, 2]
window['aperture'] = True

# Reuse the study's exact straight section in local +Z. Only its end poses
# move in the game. The original U crosses the jacket and V marks the seam.
sys.path.insert(0, str(Path('docs/renders/fibre').resolve()))
from links import sections

for width in (1, 2, 3, 4):
    key = '$fibreLink' + str(width)
    rings, _ = sections([(0, 0, 0), (0, 0, 4), (0, 0, 8)], width)
    quads = read(f'lead{choice}_{width}')['quads'][:4]
    for j, quad in enumerate(quads):
        k = (j + 1) % 4
        quad.update(corners=[rings[0][j], rings[0][k], rings[1][k], rings[1][j]],
                    sprite=tile(quad['sprite']), translucent=True)
    models[key] = dict(id=key, elements=[], quads=quads, movables=[])


def dump(name, data):
    lines = [json.dumps(k) + ':' + json.dumps(v, separators=(',', ':')) for k, v in data.items()]
    (out / f'fibre-{name}.json').write_text('{\n' + ',\n'.join(lines) + '\n}\n')


dump('models', models)
dump('sprites', {name: rows for rows, name in tiles.items()})
dump('labels', {'collimator': 'Collimator'})
