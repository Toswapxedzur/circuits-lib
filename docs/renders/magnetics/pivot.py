"""The fork stays on the strip. A single moving part carries the entire magnet."""
import itertools
import json
import math

NAMES = ('Square bar', 'Porcelain spool', 'Broad blade', 'Flared shoes',
         'Twin bobbins', 'E-core', 'Wound bridge', 'Side-facing fork')


def fork(b, width, y):
    # The same 3-pixel axle and slotted end caps as the selected laser.
    # Slim cheeks leave the snap at each end free on the wider versions.
    h = width // 2
    cheek = 1 if width >= 13 else 2
    outer = h + 1 + cheek
    b.box(0, 4, 0, outer*2+1, 1, 5, 'teal')
    for s in (-1, 1):
        b.box(s*(outer+.5-cheek/2), 5, 0, cheek, y-2, 5, 'teal',
              south=['5'*cheek, '4'*cheek]+['3'*cheek]*(y-6)+['2'*cheek]*2)
        b.box(s*(h+1), y-1, 0, 1, 3, 3, 'iron')
        b.box(s*(outer+1), y-1, 0, 1, 3, 3, 'steel',
              east='554 211 332', west='554 211 332')


def bar(b, y):
    b.coil(0, y-3, 0, 7, 7, 9, axis='z')
    for s in (-1, 1):
        b.box(0, y-3, s*5, 7, 7, 1, 'black')
        b.box(0, y-2, s*7, 5, 5, 3, 'steel',
              south='66554 55444 45443 44333 33332')


def porcelain(b, y):
    b.coil(0, y-3, -1, 7, 7, 9, axis='z', tone='amber')
    for z in (-6, 4):
        b.box(0, y-4, z, 9, 9, 1, 'cream')
    b.box(0, y-2, 6, 5, 5, 3, 'steel')
    b.box(0, y-3, -7, 7, 7, 1, 'iron')


def blade(b, y):
    b.coil(0, y-3, 0, 13, 7, 7, axis='z', tone='russet')
    for s in (-1, 1):
        b.box(0, y-1, s*5, 11, 3, 3, 'steel',
              south='66555544443 55544444333 44433333332')


def flared(b, y):
    b.coil(0, y-3, 0, 7, 7, 7, axis='z', tone='amber')
    for s in (-1, 1):
        b.box(0, y-2, s*4.5, 5, 5, 2, 'iron')
        b.box(0, y-4, s*6.5, 9, 9, 2, 'steel',
              south='666555544 655544443 554444443 544444333 444443333 '
                    '444433332 433333332 333333322 333222222')


def twin(b, y):
    b.box(0, y-2, -5.5, 13, 5, 2, 'iron')
    for x in (-4, 4):
        for z in (-4, 4):
            b.box(x, y-3, z, 5, 7, 1, 'black')
        b.coil(x, y-2, 0, 5, 5, 7, axis='z')
        b.box(x, y-1, 5.5, 3, 3, 2, 'steel', south='665 554 433')


def e_core(b, y):
    b.box(0, y-2, -5.5, 13, 5, 2, 'iron')
    for x in (-5.5, 5.5):
        b.box(x, y-2, .5, 2, 5, 10, 'iron', south='65 54 44 33 32')
    for z in (-4, 4):
        b.box(0, y-4, z, 9, 9, 1, 'black')
    b.coil(0, y-3, 0, 7, 7, 7, axis='z', tone='amber')
    b.box(0, y-2, 5, 5, 5, 1, 'steel')


def bridge(b, y):
    b.coil(0, y-3, -2, 7, 7, 7)
    for s in (-1, 1):
        b.box(4*s, y-4, -2, 1, 9, 9, 'black')
        b.box(5.5*s, y-2, 0, 2, 5, 9, 'iron')
        b.box(4.5*s, y-2, 5.5, 4, 5, 2, 'steel',
              south='6654 5544 4443 4333 3332')


def fork_head(b, y):
    b.box(0, y-2, -4.5, 13, 5, 2, 'iron')
    b.coil(-3, y-3, 0, 7, 7, 7, axis='z', tone='russet')
    b.box(-3, y-3, 4, 7, 7, 1, 'black')
    b.box(4.5, y-2, .5, 4, 5, 8, 'iron')
    for x in (-3.5, 4.5):
        b.box(x, y-2, 5.5, 4, 5, 2, 'steel')


def generate(Study, out):
    heads = (bar, porcelain, blade, flared, twin, e_core, bridge, fork_head)
    for idx, draw in enumerate(heads):
        letter = 'ABCDEFGH'[idx]
        width = (7, 9, 13, 9, 13, 13, 13, 13)[idx]
        y = (14, 14, 12, 14, 12, 12, 13, 12)[idx]
        b = Study('pivot_'+letter, 'teal', 6)
        fork(b, width, y)
        m = b.data
        first = len(m['elements'])
        draw(b, y)
        if width == 9:
            for x in (-4, 4):
                b.box(x, y-1, 0, 1, 3, 3, 'iron')
        b.finish()
        head = m['elements'][first:]
        m['elements'] = m['elements'][:first]
        pivot = y+.5
        # Each corner follows a circle in YZ. Prove clearance at every angle.
        r = max(math.hypot(a-pivot, z) for e in head
                for a,z in itertools.product(*zip(e['from'][1:], e['to'][1:])))
        for e in head:
            for x, a, z in (e['from'], e['to']):
                assert x%1 == z%1 == .5 and a%1 == 0
        for e in m['elements']:
            left, bottom, back = e['from']
            right, top, front = e['to']
            for p in head:
                if left >= p['to'][0] or right <= p['from'][0]:
                    continue
                radius = max(math.hypot(a-pivot, z) for a,z in
                             itertools.product(*zip(p['from'][1:], p['to'][1:])))
                assert top < pivot-radius, (letter, e, p)
        name = 'pole_'+letter
        (out/(name+'.json')).write_text(json.dumps(dict(id=name, elements=head)))
        m['movables'] = [dict(part=name, at=[0,0,0], bindingType='rotate', channel='spin',
                              axis=[-1,0,0], pivot=[0,pivot,0], degPerUnit=1)]
        for key in ('visual', 'collision'):
            m[key]['from'][2] = -math.ceil(r)
            m[key]['to'][2] = math.ceil(r)
            m[key]['to'][1] = math.ceil(pivot+r)
        b.write()
        print(letter, NAMES[idx], 'axle', pivot, 'clearance', round(pivot-r-5, 2))
    return '\t'.join(['pivot', *NAMES])
