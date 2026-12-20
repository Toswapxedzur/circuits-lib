"""6688 moulded electronics, their silk-screen symbols, and the colour LED."""
from pathlib import Path


PARTS = {
    'recording': ('Recording circuit', 'panel:white', 11),
    'radio': ('FM radio', 'radio:white', 11),
    'music': ('Music circuit', 'panel:blue', 11),
    'alarm': ('Alarm circuit', 'panel:red', 11),
    'space': ('Space-war sounds', 'panel:green', 11),
    'amp': ('Power amplifier', 'panel:orange', 11),
    'rgb': ('Multicolor LED', 'dgray', 4),
}

# Match each snap board's injection moulding. The two white parts use a
# cooler shadow at the joint where the cover meets the board.
PALETTE = Path(__file__).resolve().parents[1] / 'base/colours/palettes.txt'
PLASTIC = dict(row.split(maxsplit=1) for row in PALETTE.read_text().splitlines())
PLASTIC['white'] = '99A7BE B4C1D6 CDD6E5 E1E8F2 F0F3FB F9FBFF FFFFFF'
INK = dict(W='FFFDF2', R='CD202A', D='171D2A', H='56637B', S='A4B3C8')

# Twin quavers, ringing bell, little rocket, gain symbol, and a record
# dot next to the recessed microphone port.
SYMBOLS = {
    'music': """
        ...WWWWWW..
        ...WWWWWW..
        ...W....W..
        ...W..WWW..
        .WWW..WWW..
        .WWW.......
        ...........
    """,
    'alarm': """
        .....W.....
        .W..WWW..W.
        W..WWWWW..W
        W..WWWWW..W
        ...WWWWW...
        ..WWWWWWW..
        .....W.....
    """,
    'space': """
        .....W.....
        ....WWW....
        ...WWWWW...
        ...WW.WW...
        ..WWWWWWW..
        ..W.WWW.W..
        .....W.....
    """,
    'amp': """
        ...R.......
        ...RRR.....
        ...R..RR...
        RRRR....RRR
        ...R..RR...
        ...RRR.....
        ...R.......
    """,
    'recording': """
        ...........
        .......SSS.
        .RRR..SHDHS
        .RRR..SDDDS
        .RRR..SHDHS
        .......666.
        ...........
    """,
    'radio': """
        ......................R...R..
        .SSSSSSSSSSSSSSS....RRR...RRR
        .SDDDDDDDRDDDDDS......R...R..
        .SHHHHHHHRHHHHHS.............
        .SDWDDDWDRDWDDWS.............
        .SDWDWDWDRDWDWDS.............
        .SSSSSSSSSSSSSSS.............
    """,
}


def cover(b, key):
    # A low tongue under the cover leaves a continuous shadow joint.
    radio = key == 'radio'
    width, height = (31, 5) if radio else (15, 6)
    material = PLASTIC[PARTS[key][1].split(':')[1]]
    b.box(0, 4, -4, width-2, 1, 9, material,
          south='1' * (width-2), east='0' * 9)

    top = ['6' * 4 + '5' * (width-5) + '4', '5' * 5 + '4' * (width-6) + '3']
    for row in SYMBOLS[key].split():
        top.append(row.center(width, '.'))
    top.extend(['4' * (width-1) + '3', '3' * (width-1) + '2'])
    ink = dict(INK, R='952619') if key == 'amp' else INK
    b.box(0, 5, -4, width, height, 11, material, up=(top, ink),
          south=['4' * 4 + '3' * (width-5) + '2'] +
                ['3' * (width-1) + '2'] * (height-2) + ['2' * (width-1) + '1'],
          east=['3' * 11] + ['2' * 11] * (height-2) + ['1' * 11])
    if radio:
        for x in (7, 13):
            b.box(x, 10, -3, 3, 2, 3, 'black', up='543 332 221', south='222 111')


def colour_led(b):
    # A clear epoxy lens, stepped at the flange. Three coloured dies
    # share a single reflector cup on the two tinned legs.
    for x in (-2, 2):
        b.box(x, 4, 0, 1, 2, 1, 'steel', south='5 3')
    b.box(0, 6, 0, 7, 1, 7, 'white', south='4333322')
    b.box(0, 7, 0, 3, 2, 3, 'steel', south='554 332')
    for x, mat in [(-1, 'red'), (0, 'green'), (1, 'blue')]:
        b.box(x, 9, 0, 1, 2, 3, mat, up='5 4 4', south='4 3')
    clear = '6182ABAF 81ABCC90 A1CBE559 BFDEF52B D8F1FF63 E6F8FFAA FAFFFFEF'
    b.box(0, 7, 0, 5, 6, 5, clear,
          up='66554 65333 43333 43333 43332',
          south='65554 53332 43332 43332 43332 22221',
          east='54443 23332 23332 23332 23332 11111')
    b.print_on_board(-7, -2, ['.W.', 'WWW', '.W.'], INK)


def draw(b, key, v):
    if key=='radio' and v:
        tuner(b,v)
    elif key == 'rgb':
        colour_led(b)
    else:
        cover(b, key)


def tuner(b,v):
    # A shares the wide scale and two push keys of the reference.
    if v==1:
        # Recessed thumbwheel beside a raised tuning strip.
        b.box(0,4,-4,27,4,11,'white')
        b.box(-5,8,-4,15,2,7,'iron',up=(
            ['555555555555554','10000000r000001','16646464r464641',
             '16666666r666661','16464646r646461','10000000r000001','222222222222222'],
            {'r':'E02B2C'}))
        b.box(8,8,-4,7,3,7,'black',up='5555543 5433332 4333332 4333332 4333332 4333332 3222221')
        b.box(8,11,-4,5,1,3,'iron',up='44444 66643 33333')
    elif v==2:
        # Split housing and a horizontal fader with a single scan key.
        b.box(0,4,-4,29,2,9,'iron')
        b.box(-5,6,-4,19,5,11,'white')
        b.box(10,6,-4,9,4,9,'white')
        b.box(-5,11,-4,17,1,3,'black',up='65656565656565656 11111111111111111 33333333333333333')
        b.box(-8,12,-4,3,2,5,'red')
        b.box(10,10,-4,5,2,5,'black',up='55554 43432 43432 43432 32221')
    else:
        # Twin knurled controls and a lifted analogue dial.
        b.box(0,4,-4,31,3,9,'white')
        for x in (-11,11):
            b.box(x,7,-4,7,1,7,'steel')
            b.box(x,8,-4,5,4,5,'black',up='55554 43432 43432 43432 33633')
        b.box(0,7,-4,13,6,7,'white',south=(
            '5555555555554 4000000000002 406060r060602 406666r666602 4000000000002 3333333333332',
            {'r':'E02B2C'}))
        b.box(0,13,-4,11,1,5,'iron',up='44444444444 16161616161 11111111111 44444444444 33333333333')
