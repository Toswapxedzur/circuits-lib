"""6688 pick-ups. All optical and acoustic ports face up or toward positive Z."""
PARTS = {
    'ir': ('IR receiver', 'tee:green', 11),
    'tilt': ('Tilt switch', 'tee:red', 11),
    'photodiode': ('Photodiode', 'dgray', 3),
    'mic': ('Microphone', 'white', 11),
}

FILTER = '100F23 201933 302749 433967 665899 948ED1 D1E8FF'
SILICON = '0F1A39 172B54 234276 33579B 447CC0 82BDE5 D9FAFF'
EYE = '14432 46531 35321 23211 11100'
CROSS = ['.s.', 'sss', '.s.']


def receiver(b, v):
    if v == 0:
        # Front-view moulding with staggered leads and projecting IR filter.
        for x in (-3, 0, 3):
            b.box(x, 4, -2.5 if x else -5.5, 1, 4, 0, 'steel')
        b.box(0, 8, -4, 9, 7, 5, 'black', south='''
            544444443 432222222 432222222 332222222
            332222222 322222222 222222221''')
        b.box(0, 9, -0.5, 5, 5, 2, FILTER, south=EYE)
    elif v == 1:
        # Low upward-facing module with metal retaining ears.
        b.box(0, 4, -3, 9, 3, 9, 'black')
        for s in (-1, 1):
            b.box(s*5, 4, -3, 1, 4, 5, 'steel')
            b.box(s*4, 7, -3, 1, 1, 5, 'steel')
        b.box(0, 7, -3, 7, 1, 7, FILTER)
        b.box(0, 8, -3, 5, 2, 5, FILTER, up=EYE)
    elif v == 2:
        # Shield can. The two folded edges guard a recessed window.
        for x in (-2, 0, 2):
            b.box(x, 4, -4, 1, 3, 1, 'steel')
        b.box(0, 7, -4, 7, 8, 5, 'steel')
        b.box(0, 7, -1, 7, 8, 1, 'black')
        b.box(0, 9, 0, 5, 5, 1, FILTER, south=EYE)
        for s in (-1, 1):
            b.box(3*s, 7, 0.5, 1, 8, 2, 'steel')
        b.box(0, 15, -2, 7, 1, 9, 'steel', up='''
            6666654 5555544 5454444 5354434 5354434
            5354434 5454444 5444443 4433333''')
    else:
        # Slit receiver, flared hood on a stepped three-pin plinth.
        for x in (-4, 0, 4):
            b.box(x, 4, -4, 1, 2, 3, 'steel')
        b.box(0, 6, -4, 11, 1, 7, 'iron')
        b.box(0, 7, -5, 11, 5, 5, 'black')
        b.box(0, 8, -2, 9, 3, 1, FILTER, south='665544453 555443332 322222211')
        for s in (-1, 1):
            b.box(s*5, 7, -0.5, 1, 5, 4, 'black')
        b.box(0, 12, -4, 13, 1, 7, 'black')


def tilt(b, v):
    if v == 0:
        # Axial sealed switch with a crimped ferrule at the active end.
        for s in (-1, 1):
            b.box(s*7, 4, -3, 1, 4, 1, 'steel')
            b.box(s*5.5, 7, -3, 2, 1, 1, 'steel')
        b.box(1, 5, -3, 7, 5, 5, 'black', south='''
            4444443 3333332 3333332 2222221 1111111''')
        b.box(-3, 5, -3, 1, 5, 5, 'steel')
        b.box(-4, 6, -3, 1, 3, 3, 'iron')
        b.box(0, 4, -3, 1, 1, 1, 'copper')
    elif v == 1:
        # Windowed roller track. One steel weight rests against the left fork.
        b.box(0, 4, -3, 15, 1, 7, 'iron')
        for s in (-1, 1):
            b.box(7*s, 5, -3, 1, 5, 7, 'black')
            b.box(6*s, 5, -3, 1, 3, 3, 'gold')
            b.box(0, 5, -3+3*s, 13, 5, 1, 'black')
        b.box(-3, 5, -3, 3, 1, 3, 'steel')
        b.box(-3, 6, -3, 5, 3, 5, 'steel', up='55543 65543 55443 44332 43322')
        b.box(-3, 9, -3, 3, 1, 3, 'steel', up='665 654 543')
        b.box(0, 10, -3, 13, 0, 5, 'glass')
    elif v == 2:
        # Suspended pendulum with a heavy brass shoe between two posts.
        for s in (-1, 1):
            b.box(s*5, 4, -4, 1, 10, 3, 'iron')
            b.box(s*3, 4, -3, 1, 4, 3, 'copper')
        b.box(0, 14, -4, 11, 1, 3, 'steel')
        b.box(0, 10, -3, 1, 4, 1, 'steel')
        b.box(0, 6, -3, 5, 4, 5, 'black')
        b.box(0, 5, -3, 5, 1, 5, 'gold')
        b.box(0, 13, -2, 3, 2, 1, 'iron', south='564 332')
    else:
        # Upright ball-in-can style, with a pin header and crimped cap.
        for x in (-2, 0, 2):
            b.box(x, 4, -3, 1, 2, 1, 'steel')
        b.box(0, 6, -3, 7, 1, 7, 'gold')
        b.box(0, 7, -3, 5, 7, 5, 'black', south='''
            44332 34332 34332 34332 34332 33332 22221''')
        b.box(0, 14, -3, 5, 1, 5, 'steel', up='66554 54443 54343 54443 43332')


def photodiode(b, v):
    ink = {'s': 'F8FAEF'}
    b.print_on_board(-8, -2, CROSS, ink)
    # Two incoming arrows on the receiving side.
    for x in (5, 9):
        b.print_on_board(x, -2, ['..s', 'ss.', 'ss.'], ink)
    if v == 0:
        # Clear epoxy and the die cup on two exposed legs.
        for x in (-3, 3):
            b.box(x, 4, 0, 1, 3, 1, 'steel')
        b.box(0, 7, 0, 7, 1, 7, 'steel')
        b.box(0, 8, 0, 3, 2, 3, SILICON, up='654 542 321')
        for s in (-1, 1):
            b.box(s*2.5, 8, 0, 0, 3, 5, 'glass')
            b.box(0, 8, s*2.5, 5, 3, 0, 'glass')
        b.box(0, 11, 0, 5, 1, 5, 'glass')
        b.box(0, 12, 0, 3, 1, 3, 'glass')
    elif v == 1:
        # Surface-mount PIN chip with wire bond visible through the flat window.
        for x in (-5, 5):
            b.box(x, 4, 0, 1, 2, 5, 'steel')
        b.box(0, 4, 0, 9, 2, 7, 'cream')
        b.box(0, 6, 0, 7, 1, 5, SILICON, up=('''
            6544443 5443332 ww43332 4332221 3222211''', {'w': 'FFDA72'}))
        b.box(0, 7, 0, 7, 1, 5, 'glass')
    elif v == 2:
        # Side-view sensor with a keyed cathode tab.
        for x in (-3, 3):
            b.box(x, 4, 0, 1, 4, 1, 'steel')
        b.box(0, 8, -1, 7, 7, 3, 'black')
        b.box(0, 9, 1, 5, 5, 1, SILICON, south=EYE)
        b.box(0, 9, 2, 5, 5, 1, 'glass')
        b.box(4, 8, -1, 1, 2, 3, 'steel')
    else:
        # Through-hole metal can with a recessed optical well.
        b.box(0, 4, 0, 9, 1, 9, 'steel')
        b.box(0, 5, 0, 7, 3, 7, 'iron')
        b.box(0, 8, 0, 5, 1, 5, SILICON, up='65544 54433 54322 43222 33211')
        for s in (-1, 1):
            b.box(s*3, 8, 0, 1, 2, 7, 'steel')
            b.box(0, 8, s*3, 5, 2, 1, 'steel')
        b.box(0, 10, 0, 5, 0, 5, 'glass')


def microphone(b, v):
    red = {'s': 'CE2826'}
    for s in (-1, 1):
        b.print_on_board(6*s, 0, ['s'*9], red)
    b.print_on_board(8, 2, CROSS, red)
    if v == 0:
        # Electret insert under a rolled lip, in the white chart socket.
        b.box(0, 4, 0, 7, 4, 7, 'white')
        b.box(0, 8, 0, 7, 1, 7, 'steel')
        b.box(0, 9, 0, 5, 1, 5, 'black', up='32222 21111 21111 21111 21111')
        for s in (-1, 1):
            b.box(3*s, 9, 0, 1, 2, 5, 'steel')
            b.box(0, 9, 3*s, 5, 2, 1, 'steel')
    elif v == 1:
        # Broad, low boundary microphone. Three long open slots.
        b.box(0, 4, 0, 13, 2, 7, 'white')
        b.box(0, 6, 0, 9, 1, 7, 'black')
        for s in (-1, 1):
            b.box(5*s, 6, 0, 1, 2, 7, 'steel')
        for z in (-3, -1, 1, 3):
            b.box(0, 7, z, 9, 1, 1, 'steel')
    elif v == 2:
        # Side-address capsule carried on a U-shaped white yoke.
        b.box(0, 4, 0, 11, 1, 5, 'white')
        for s in (-1, 1):
            b.box(5*s, 5, 0, 1, 7, 3, 'white')
            b.box(4*s, 10, 0, 1, 1, 1, 'iron')
        b.box(0, 7, -1, 7, 7, 5, 'steel')
        b.box(0, 7, 2, 7, 7, 1, 'black', south='''
            4333332 3212121 3111111 3212121 3111111 3212121 2111110''')
        for s in (-1, 1):
            b.box(3*s, 7, 3, 1, 7, 1, 'steel')
            b.box(0, 10+3*s, 3, 5, 1, 1, 'steel')
    else:
        # Stem and punched grille with front acoustic vents.
        b.box(0, 4, 0, 7, 1, 7, 'white')
        b.box(0, 5, 0, 3, 3, 3, 'iron')
        b.box(0, 8, 0, 7, 2, 7, 'white')
        b.box(0, 10, 0, 7, 3, 7, 'black', south='3222221 2111110 2111110')
        for x in (-3, -1, 1, 3):
            b.box(x, 10, 4, 1, 3, 1, 'steel')
        b.box(0, 13, 0, 7, 1, 7, 'steel', up=('''
            6665554 5h5h4h3 5554443 5h4h4h3 5444443 4h4h3h3 4333332''',
            {'h': '10172A'}))


def draw(b, key, v):
    {'ir': receiver, 'tilt': tilt, 'photodiode': photodiode, 'mic': microphone}[key](b, v)
