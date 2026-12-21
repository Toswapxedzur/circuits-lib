"""Owner's E/B transformer, low A fuse and unchanged A breaker."""
import breaker_a


def transformer(b):
    # E's front and rear yokes and lengthwise turns, B's two winding sizes.
    for sign in (-1, 1):
        b.box(0, 7, sign*7, 15, 3, 3, 'iron',
              up='555666555444443 444554443333333 333443333222222',
              south='344443333333322 233333322222222 222222222111111')
        # Bare core shows between the short winding and each return bar.
        b.box(-6, 7, sign*4.5, 3, 3, 2, 'iron')
    for x, w, d, tone in [(-6, 5, 7, 'amber'), (4, 9, 11, 'russet')]:
        b.box(x, 4, 0, w, 1, d, 'black')
        b.coil(x, 5, 0, w, 7, d, axis='z', tone=tone)


def fuse(b, blown):
    # The board meets the glass at y=4. Omit the hidden bottom pane to avoid
    # coplanar faces. The two spring fingers still wrap each silver ferrule.
    b.box(0, 9, 0, 9, 0, 5, 'glass', up='666554444 333333333 333333333 333333333 444444444')
    b.box(0, 4, 2.5, 9, 5, 0, 'glass', south=['4'*9]+['3'*9]*3+['2'*9])
    b.box(0, 4, -2.5, 9, 5, 0, 'glass', south=['1'*9]*5)
    for sign in (-1, 1):
        b.box(sign*5.5, 4, 0, 2, 5, 5, 'steel', up='66 55 54 44 33', south='44 33 33 22 12')
        for z in (-3, 3):
            b.box(sign*6, 4, z, 1, 4, 1, 'gold', south='5 4 3 2')
        # Two double-sided strips meet edge to edge, following the reed leads.
        b.box(sign*7.5, 6, 0, 2, 1, 0, 'steel', south='55')
        b.box(sign*9, 4, 0, 1, 3, 0, 'steel', south='5 4 3')
        b.print_on_board(sign*9.5, 0, ['ww'], {'w':'F8FAEF'})
        if blown:
            b.box(sign*3.5, 6, 0, 2, 1, 0, 'black', south='11')
    if not blown:
        b.box(0, 6, 0, 9, 1, 0, 'steel', south='555555544')


def generate(Part):
    b = Part('transformer_pick', 'corners:red', 11)
    transformer(b)
    b.finish()
    for key, base in [('fuse','orange'), ('breaker','lime')]:
        pair = []
        for state in ('rest', 'active'):
            b = Part(key+'_pick', base, 11)
            b.data['id'] += '_'+state
            if key == 'fuse':
                fuse(b, state=='active')
            else:
                breaker_a.draw(b, 0, state=='active')
            b.finish()
            pair.append(b)
        for bound, fn in [('from', min), ('to', max)]:
            shared = list(map(fn, zip(*(p.data['visual'][bound] for p in pair))))
            for p in pair:
                p.data['visual'][bound] = shared
        for p in pair:
            p.write()
    return 'power-picks'
