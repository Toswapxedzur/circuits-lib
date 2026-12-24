"""Import the selected control and support archive, from a checkout or a local copy."""
import base64
import hashlib
import io
import json
from pathlib import Path
from subprocess import check_output
import sys
from zipfile import ZipFile

WEB = Path(__file__).resolve().parents[1]
REVISION = '16553e6c33f8d5eb103eb166c6ecc8fab4d93b6d'
ARCHIVE = 'docs/renders/interfaces/CircuitsLib-interfaces.zip'
SHA = '45db797bef06a4c2dc634acaa0c10f9ed030e260e05a8660424289f43f3ac923'
raw = (Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1
       else check_output(['git', 'show', REVISION + ':' + ARCHIVE], cwd=WEB))
if hashlib.sha256(raw).hexdigest() != SHA:
    raise ValueError('Motion archive revision mismatch')
archive = ZipFile(io.BytesIO(raw))
index = json.loads(archive.read('interfaces.json'))
kit = {'motion_' + k: v for k, v in index.items() if v.get('physics') and k not in
       ('f0', 'f1', 'f2', 'f3', 'f4', 'f5')}
assert len(kit) == 54
models = {}
sprites = {}
zero = (0, 0, 0)
offsets = {
    'f4': (0, 0, -6), 'f5': (0, 0, -6),  # original servo connector frames
    'crank': (0, -4, 0), '13': index['13']['offsetOnFoot'], '29': (5, -34, 0),
    'railway1': (0, -7, 0), '48': (0, 40, 0),
    '32': (0, 1, 0), '23': (0, 40, 0), '28': (6, 40, 0),
}
# The support examples include a pillar. The editor fits each pillar separately.
# See carrier.md for the journal faces and shaft socket stops.
rotors = {'gear': 11, 'pulley': 11, 'shaft1': 11, 'crank': 11,
          'shaft0': 18.5, '18': 15.5, '2': 24, '6': 24}


def empty(name):
    return dict(id=name, elements=[], quads=[], movables=[], connectors=[])


def read(key, offset=zero, reverse=False):
    src = index[key]['model']
    part = json.loads(archive.read('models/parts/' + src + '.json'))
    assert part['id'] == src and not part['movables']

    def transform(p):
        x, y, z = p
        if reverse:
            x, z = -x, -z
        return [a+b for a, b in zip((x, y, z), offset)]

    for e in part['elements']:
        edges = list(zip(transform(e['from']), transform(e['to'])))
        e['from'], e['to'] = [[f(v) for v in edges] for f in (min, max)]
        if reverse:
            faces = e['faces']
            for a, b in [('east', 'west'), ('north', 'south')]:
                faces[a], faces[b] = faces[b], faces[a]
    for q in part['quads']:
        q['corners'] = list(map(transform, q['corners']))
        q.pop('w', None)
        q.pop('h', None)
    return part


def append(out, part):
    for kind in ('elements', 'quads'):
        out[kind].extend(part[kind])


def group(role, axis, pivot, elements=(), quads=()):
    return dict(role=role, axis=axis, pivot=pivot, elements=elements, quads=quads)


def everything(part, role='spin', axis='Z', pivot=(0, 20, 0)):
    return group(role, axis, pivot, [(0, len(part['elements']))], [(0, len(part['quads']))])


def split(out, part, groups, offset=zero, servo=False):
    # Each of the handoff's half-open ranges references the uncut model.
    # Give each moving face exactly one transform, including its collider.
    used = {'elements': set(), 'quads': set()}
    for g in groups:
        role = g['role']
        i = len(out['movables'])
        child = '$head_' + out['id'] + (f'_{i}' if i else '')
        head = models[child] = empty(child)
        for kind, seen in used.items():
            for start, stop in g[kind]:
                assert 0 <= start <= stop <= len(part[kind])
                assert not seen.intersection(range(start, stop))
                seen.update(range(start, stop))
                head[kind].extend(part[kind][start:stop])
        pivot = [u + v for u, v in zip(g['pivot'], offset)]
        axis = [int(a == g['axis']) for a in 'XYZ']
        method, channel = 'rotate', 'spin'
        if role == 'swivel':
            channel = 'swivel'
        elif role == 'output' and not servo:
            channel = 'clutchOut'
        elif role in ('rear pad', 'front pad'):
            method, channel, axis = 'translate', 'brake', [0, 0, 1 if role == 'rear pad' else -1]
        elif role in ('throw', 'rod', 'eye', 'switch'):
            method, channel = 'translate', 'extend'
            axis = [a * {'eye': -12, 'switch': -2}.get(role, -6) for a in axis]
        elif role == 'travel':
            method, channel = 'translate', 'travel'
        elif role == 'telescope':
            method, channel = 'scale', 'telescope'
            axis = [-1, 0, 0] if g['axis'] == 'X' else [0, 0, -6/13]
        out['movables'].append(dict(part=child, at=zero, bindingType=method, channel=channel,
                                     axis=axis, pivot=pivot, degPerUnit=1 if servo else 360))
    for kind, seen in used.items():
        out[kind].extend(piece for n, piece in enumerate(part[kind]) if n not in seen)


# Tall rail units use captive terminal risers. Keep the kit artwork at
# rail-head Y54 and route each elevated contact to one board-grid socket.
socket = json.loads((WEB / 'art/models.json').read_text())['wire_1']['elements']


def riser(out, key, c):
    x, y, z = c['at']
    dx, dz = (6, 6) if key == '28' else (0, 0)
    u, v = x - dx, z - dz
    c['at'] = [u, 0, v]
    elements = out['elements']

    def piece(e, a, b):
        elements.append(dict(e, **{'from': a, 'to': b}))

    # Preserve the lower wire socket and the upper insulated cap and post.
    def cap(boxes, offset):
        for e in boxes:
            piece(e, *[[a+b for a, b in zip(point, offset)] for point in (e['from'], e['to'])])

    cap(socket[:3] + socket[4:], (u, 0, v))
    cap(socket[:4], (x, y-5, z))

    if y == 40:
        # The turntable rim reaches beneath the counter on either side
        # at Y18..31. Route the three leads through one central pillar,
        # with branches above and below the rim.
        if key == '28' and x != 6:
            middle = x + (3 if x < 6 else -3)
            for low, high in [(11, 15), (32, 35)]:
                piece(socket[2], [middle-6, low, z-3], [middle+6, high, z+3])
        else:
            append(out, read('frame0', (x, 7, z)))
        # An offset shoe puts the axle-counter rails on the track centreline.
        piece(socket[2], [u-3, 4, v-3], [u+3, 7, z+3])
        piece(socket[2], [u-3, 7, z-3], [x+3, 11, z+3])
    else:
        assert y == 12
        piece(socket[2], [u-3, 4, v-3], [u+3, 7, v+3])


def register(key, name, supported=False):
    out = models[name] = empty(name)
    entry = index[key]
    offset = offsets.get(key, zero)
    if supported:
        offset = (0, 0, rotors.get(key, 11))
    part = read(key, offset, key == '18')
    groups = list(entry.get('motionGroups', []))
    if key in ('road', 'rail', 'hub', 'axle', 'crank') or supported:
        groups = [everything(part, pivot=(0, 16 if key == 'axle' else 20, 0))]
    if key == 'frame4':
        groups = [group('spin', 'Y', (0, 16, 0), [(19, 36)])]
    if key == '12':
        groups = [group('spin', 'Z', (0, 16, 0), [(10, 20)])]
    if key == '13':
        append(out, read('ball_foot'))
        groups = [group('spin', 'Z', (0, 22, 0), [(1, 7)])]
    if key == '14':
        split(out, read('platform_top'), index['platform_top']['motionGroups'])
    if key == '22':
        append(out, read('pivot_cap'))
        groups = [everything(part, axis='Y')]
    if key == '3':
        append(out, read('rack_guide'))
        # Four-pixel socket extension aligns the rack with a second-storey gear.
        out['elements'].extend(read('rack_guide', (0, -4, 0))['elements'][:4])
        out['elements'].append(read('frame0', (0, 4, 0))['elements'][1])
        groups = [everything(part, role='travel', axis='X')]
    if key == 'slide':
        groups = [group('travel', 'X', (0, 16, 0), [(22, 33)])]
    if key == '29':
        groups = [group('spin', 'Z', (0, 20, 0), [(0, 7)], [(0, 488)]),
                  group('swivel', 'Y', (-5, 34, 0), [(7, 9)], [(488, 684)])]
    if key == '78':
        groups = [group('spin', 'Y', (0, 16, -4), [(23, 32)])]
    if key == '34':
        groups = [group('switch', 'Z', (0, 6, 9), [(19, 20), (21, 24)])]
    if key == '27':
        append(out, read('shelf'))
        groups.append(group('telescope', 'Z', (0, 6, 6), [(16, 17)]))
    if key == '39':
        groups.append(group('telescope', 'X', (8, 12, -6), [(26, 27)]))
    servo = key in ('f4', 'f5')
    split(out, part, groups, offset, servo)
    if supported:
        journal = {'2': 'journal_8', '6': 'journal_9'}.get(key, 'support_carrier')
        split(out, read(journal), index[journal]['motionGroups'])
        if key in ('2', '6'):
            second = (0, 0, 48)
            split(out, read(journal, second, True), index[journal]['motionGroups'], second)
    if entry['contacts']:
        for p in entry['contacts']:
            at = [u+v for u, v in zip(p['socket'], offset)]
            assert p['terminal'] == len(out['connectors'])
            out['connectors'].append(dict(terminal=p['terminal'], at=at))
    else:
        anchors = index['ball_foot'] if key == '13' else entry
        for x, y, z in anchors.get('mechanicalSnaps', []):
            dx, dy, dz = offset if key != '13' else zero
            out['connectors'].append(dict(terminal=len(out['connectors']), at=[x+dx, y+dy-4, z+dz]))
    if key == '32':
        # Repeat the bottom plate under the encoder. Its shaft is one
        # pixel higher, but the original socket rims still meet the board.
        shim = read(key)['elements'][0]
        out['elements'].append(shim)
        for e in out['elements'][:-1]:
            if e['to'][1] <= 1:
                e['from'][1] -= 1
                e['to'][1] -= 1
    if key == '48':
        for mouth in entry['pillarMouths']:
            x, _, z = mouth['at']
            append(out, read('frame1', (x, 0, z)))
            append(out, read('frame0', (x, 6, z)))
    if key in ('23', '28', '48'):
        out['studs'] = [v for c in out['connectors'] for v in c['at'][::2]]
    height = 5
    for c in out['connectors']:
        x, y, z = c['at']
        assert any(e['from'] == [x-1.5, y+4, z-1.5] and e['to'] == [x+1.5, y+5, z+1.5]
                   for e in out['elements']), (key, c)
        if key == '32':
            assert y == 1
            c['at'][1] = 0
            height = y+5
        elif y:
            assert key in ('23', '28', '48')
            height = y+5
            riser(out, key, c)
    points = []
    for piece in [out] + [models[m['part']] for m in out['movables']]:
        for e in piece['elements']:
            points.extend((e['from'], e['to']))
            for token in e['faces'].values():
                if token.startswith('ci_'):
                    sprites[token] = None
        for q in piece['quads']:
            points.extend(q['corners'])
            sprites[q['sprite']] = None
    bounds = list(zip(*points))
    out['visual'] = {k: [f(v) for v in bounds] for k, f in [('from', min), ('to', max)]}
    out['collision'] = {k: list(v) for k, v in out['visual'].items()}
    if out['connectors']:
        out['collision']['to'][1] = height  # snap plane, independent of raised geometry


for name in kit:
    key = name[len('motion_'):]
    register(key, name, key in rotors)
register('hub', '$motion_hub_carrier', True)
register('crank', '$motion_crank_bearing')
register('f4', 'servo_compact')
register('f5', 'servo_heavy')

# Use the PNG decoder already pinned in the kit's lockfile.
pngs = {k: base64.b64encode(archive.read('textures/parts/' + k + '.png')).decode() for k in sprites}
decoder = '''
const {PNG}=require('pngjs'), fs=require('node:fs')
const images=JSON.parse(fs.readFileSync(0,'utf8'))
for (const [key, bytes] of Object.entries(images)) {
 const {data,width,height}=PNG.sync.read(Buffer.from(bytes,'base64'))
 images[key]=Array.from({length:height},(_,i)=>data.toString('hex',i*width*4,(i+1)*width*4))
}
process.stdout.write(JSON.stringify(images))
'''
sprites = json.loads(check_output(['node', '-e', decoder], input=json.dumps(pngs).encode(), cwd=WEB))


def save(path, data):
    lines = [json.dumps(k)+':'+json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in data.items()]
    (WEB / path).write_text('{\n'+',\n'.join(lines)+'\n}\n')


save('src/motionKit.json', kit)
save('art/motion-models.json', models)
save('art/motion-sprites.json', sprites)
