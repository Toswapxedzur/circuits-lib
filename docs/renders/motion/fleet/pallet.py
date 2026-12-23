"""Loose wooden freight pallets. The timber is cargo and has no fixed mount.

Nine blocks, five deck boards, three crossboards and three bottom runners
https://www.epal-pallets.org/fileadmin/user_upload/ntg_package/Presse/EN/Supporting_material/PPWR-Conformity-declaration_EPAL-1_EN.pdf#page=6
Two-way stringers, projecting wings, reversible and solid decks
https://www.adaptalift.com.au/articles/2013-09-23-pallet-design-types
https://www.kampspallets.com/standard-pallet-sizes/
"""
BASE = 'loose'
EYE = (55, 48, 100)
NAMES = ('Five boards', 'Wide slats', 'Frame base', 'Solid deck',
         'Two way', 'Reversible', 'Wing deck', 'Open skid')

# Railway trestle timber under lighter, planed deck boards.
TIMBER = '53301F 704129 895334 A56940 BC8150 D39B63 E8BD82'
PINE = '80502C 995F32 B97D45 D09858 E3B470 F0C98D FBE4AB'


def draw(b, v, depth=60):
    """Centre at (0, -5, 12+depth/2) relative to the fork, resting on both tines."""
    assert depth >= 36 and depth % 12 == 0
    end = depth//2-4
    runners = (-21, 0, 21)
    if v < 4:
        for x in runners:
            b.box(x, 0, 0, 6, 2, depth, TIMBER)
            for z in (-end, 0, end):
                b.box(x, 2, z, 6, 6, 8, TIMBER)
        for z in (-end, 0, end):
            b.box(0, 8, z, 48, 2, 8, TIMBER)
        if v == 2:
            for x in (-10.5, 10.5):
                for z in (-end, end):
                    b.box(x, 0, z, 15, 2, 8, TIMBER)
        boards = ((10, 6, 8, 6, 10), (9,)*4, (7, 6, 6, 6, 6, 7), (48,))[v]
        gap = (2, 4, 2, 0)[v]
        start = -(sum(boards)+(len(boards)-1)*gap)/2
        for w in boards:
            b.box(start+w/2, 10, 0, w, 2, depth, PINE)
            start += w+gap
    else:
        # The clear pockets have the same ceiling as the block pallets.
        for x in runners:
            b.box(x, 0 if v == 7 else 2, 0, 6, 8 if v == 7 else 6, depth, TIMBER)
        if v in (4, 6):
            for z in (-end, 0, end):
                b.box(0, 0, z, 48, 2, 8, TIMBER)
        width = 60 if v == 6 else 48
        for i in range(depth//12):
            z = 12*i+6-depth//2
            b.box(0, 8, z, width, 2, 8, PINE)
            if v == 5:
                b.box(0, 0, z, width, 2, 8, PINE)
