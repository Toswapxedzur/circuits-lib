"""A wide fan above a brass nameplate and a compact side-labelled meter."""
from face import stamp, pointer

NAMES = ['Brass plate', 'Side badge']
STOPS = [8, 7]
COVER = '51708A35 7D9EB42C 99BECC22 BEE9FF08 CBEFFF16 E1FAFF3B F8FFFF65'


def draw(b, v, kind):
    if v == 0:
        # The lower apron and nameplate form one flush surface. Two small
        # slotted fasteners flank the plate, clear of the scale.
        b.box(0, 4, 0, 17, 3, 17, 'black',
              south='44444433333333332 33333333333333322 22222222222221111')
        b.box(0, 7, 5, 17, 3, 7, 'black', up=stamp("""
            44444hhhhhgg44443
            44444g@ggggg44443
            44444ggggggg44443
            44su4ggggggg4su43
            44ut4ggggggg4ut43
            44444ggggggg44433
            33333gggggll33332
        """, kind, dict(h='FFE79B', g='F4C761', l='DA9E48',
                        s='D4DFE8', t='8190A5', u='30394F')))
        b.box(0, 7, -8, 17, 3, 1, 'black', up='55555555444444443')
        for x in (-8, 8):
            b.box(x, 7, -3, 1, 3, 9, 'black')
        # Ticks and pivot are printed on a single ivory insert.
        dial = """
            444445555555554
            4555555k5555555
            4555k55k55k5555
            455555555555555
            4kk555555555kk5
            455555555555555
            555555kkk555555
            555555555555555
            555555555555555
        """
        b.box(0, 7, -3, 15, 1, 9, 'cream', up=(dial, {'k': '232836'}))
        pointer(b, kind, 0, 9, -1, 4, 20)
        b.box(0, 10, -3, 15, 0, 9, COVER,
              up=['555554444444444'] + ['4'+'3'*14]*4 + ['3'*15]*4)
    else:
        # Two feet meet the board traces under a shallow white shell.
        for x in (-7, 7):
            b.box(x, 4, 0, 3, 1, 5, 'steel')
        b.box(0, 5, 0, 19, 2, 11, 'white')
        b.box(-6, 7, 0, 7, 3, 11, 'red' if kind=='V' else 'blue', up=stamp("""
            5444443
            4333332
            4333332
            4@33332
            4333332
            4333332
            4333332
            4333332
            4333332
            4333322
            3222221
        """, kind, {}, 'FFFFFF'))
        for z in (-5, 5):
            b.box(3.5, 7, z, 12, 3, 1, 'white')
        b.box(9, 7, 0, 1, 3, 9, 'white')
        dial = """
            33344444444
            34444k44444
            344k4k4k444
            34444444444
            3kk44444kk4
            34444444444
            4444kkk4444
            44444444444
            44444444444
        """
        b.box(3, 7, 0, 11, 1, 9, 'white', up=(dial, {'k': '1C2940'}))
        pointer(b, kind, 3, 8.5, 2, 3, 20)
        b.box(3, 10, 0, 11, 0, 9, COVER,
              up=['55554444444'] + ['4'+'3'*10]*3 + ['3'*11]*5)
