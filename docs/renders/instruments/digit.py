"""Single-digit LED package studies for the white two-post strip."""

NAMES = ['Ceramic block', 'Inset amber', 'Wide bars', 'Pin mount',
         'Slanted lens', 'Spring clips', 'Pocket bezel', 'Panel mount']
STOPS = [5, 6, 8, 6, 6, 7, 5, 7]

LENS = '080B13 101420 181F2C 232C3B 344055 4D5C70 697B90'
RED = 'FF2B25 FF5841 FF9981'
AMBER = 'FF8020 FFBB32 FFE78C'
GREEN = '14D985 4CFFAE B1FFD7'
CYAN = '16CBF0 59F4FF B8FFFF'

# r, h and p are the edge, body and hot centre of the five live segments.
# The two unpowered segments retain the same diffuser pattern in both states.
def lens(art, colour, on, margin=1):
    dark = '343945 414754 494F5C'
    ink = dict(zip('rhp', (colour if on else dark).split()))
    ink.update(zip('dmt', dark.split()))
    rows = art.split()
    width = len(rows[0]) + margin * 2
    face = ['3' * (width // 3) + '2' * (width - width // 3)]
    for j, row in enumerate(rows):
        assert len(row) == width - margin * 2
        left = ('2' if j < 3 else '1') + '1' * (margin - 1)
        face.append(left + row.replace('.', '1') + '1' * (margin - 1) + '0')
    face.append('0' * width)
    ink.update(zip('ABCD', LENS.split()))
    return [row.translate(str.maketrans('0123', 'ABCD')) for row in face], ink


def draw(b, v, on):
    if v == 0:
        # Pale moulded body with a flush black mask.
        b.box(0, 4, 0, 11, 4, 16, 'white',
              south='55555444443 54444444443 44444444433 33333333332',
              up=lens("""
                ..hppph..
                ..rrrrr..
                md.....hr
                td.....pr
                md.....hr
                .d.....r.
                ..hhhhh..
                ..rrrrr..
                .h.....d.
                hr.....md
                pr.....td
                hr.....md
                ..hhhhh..
                ..rrrrr..
              """, RED, on))

    elif v == 1:
        # A shallow well with one raised lip on each edge.
        b.box(0, 4, 0, 13, 2, 15, 'iron')
        b.box(0, 6, 0, 13, 1, 13, LENS,
              up=lens("""
                ...hppphr..
                .m.......h.
                .m.......p.
                .m.......h.
                .d.......r.
                ..hppphr...
                .r......d..
                .h......m..
                .p......m..
                .h......m..
                ..hhhhhr...
              """, AMBER, on))
        for s in (-1, 1):
            b.box(6*s, 7, 0, 1, 1, 15, 'iron')
            b.box(0, 7, 7*s, 11, 1, 1, 'iron')
            b.box(0, 6, 7*s, 13, 1, 1, 'iron')

    elif v == 2:
        # Wide, low surface-mount display with two bent metal terminals.
        for s in (-1, 1):
            b.box(8.5*s, 4, 0, 0, 1, 3, 'steel')
            b.box(8*s, 5, 0, 1, 0, 3, 'steel')
        b.box(0, 4, 0, 15, 2, 13, LENS, south='333333222222221 222222222222211',
              up=lens("""
                ..hhppphh..
                .m.rrrrr.h.
                tm.......pr
                md.......hr
                .d.......r.
                ..hhppphh..
                .h.......m.
                pr.......tm
                hr.......md
                .r.rrrrr.d.
                ..hhhhhhh..
              """, RED, on, margin=2))

    elif v == 3:
        # Narrow plug-in package. The sheet leads turn down into the board.
        for s in (-1, 1):
            for z in (-3, 0, 3):
                b.box(6.5*s, 4, z, 0, 3, 1, 'steel')
                b.box(5.5*s, 7, z, 2, 0, 1, 'steel')
        b.box(0, 6, 0, 9, 3, 13, LENS,
              south='443333332 332222222 222222211',
              up=lens("""
                .hpphh.
                m.....h
                t.....p
                m.....h
                d.....r
                .hhphh.
                h.....m
                p.....t
                h.....m
                r.....d
                .hhhhr.
              """, CYAN, on))

    elif v == 4:
        # Stepped italic bars under a smoked face on a red carrier.
        b.box(0, 4, 0, 13, 2, 16, 'red', south='4444433333332 3333322222221')
        b.box(0, 6, 0, 13, 2, 16, LENS, south='3322222222221 2222211111111',
              up=lens("""
                ....hppphr.
                ....rhhhh..
                ..tm.....hr
                ..md.....pr
                .md.....hr.
                .d.......r.
                ...hppph...
                ..rhhhh....
                .h......m..
                .pr.....md.
                .hr.....md.
                hr.....md..
                ..hhhhh....
                .rrrrr.....
              """, RED, on))

    elif v == 5:
        b.box(0, 4, 0, 13, 4, 13, LENS,
              south='4333333333322 3332222222221 3222222222221 2221111111111',
              up=lens("""
                ..hppph..
                .d.....h.
                tm.....pr
                md.....hr
                .d.....r.
                ..hhphh..
                .h.....m.
                pr.....tm
                hr.....md
                .r.....d.
                ..hhhhr..
              """, GREEN, on, margin=2))
        for s in (-1, 1):
            b.box(7*s, 4, 0, 1, 4, 5, 'gold')
            b.box(6.5*s, 8, 0, 2, 1, 5, 'gold', south='43')

    elif v == 6:
        b.box(0, 4, 0, 11, 2, 13, 'white', south='55554444443 44443333332')
        b.box(0, 6, 0, 9, 1, 11, LENS, south='332222221',
              up=lens("""
                .hpphr.
                m.....h
                m.....p
                d.....r
                .hhphr.
                h.....m
                p.....m
                r.....d
                .hhhhr.
              """, RED, on))

    else:
        # A wide overhanging panel flange with recessed mounting screws.
        b.box(0, 4, 0, 15, 3, 9, LENS, south='333332222222221 222222222222221 221111111111111')
        flange = ['55555555444444443', '54444444444444443', '44444444444444443',
                  '44444444444444443', '44444444444444443', '44444444444444443',
                  '46244444444444623', '43144444444444313', '44444444444444443',
                  '44444444444444443', '44444444444444443', '44444444444444443',
                  '44444444444444443', '44444444444444433', '33333333333333333']
        b.box(0, 7, 0, 17, 1, 15, 'iron', up=flange, south='33333333333333332')
        b.box(0, 8, 0, 11, 1, 15, LENS, south='33222222221',
              up=lens("""
                ..hppph..
                ...rrr...
                tm.....pr
                tm.....pr
                md.....hr
                .d.....r.
                ..hhphh..
                .h.....m.
                pr.....tm
                pr.....tm
                hr.....md
                ...hhh...
                ..rrrrr..
              """, AMBER, on))
