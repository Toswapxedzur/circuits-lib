"""Two lead treatments for the same five by seven cyan display."""
import math
from compose import Model, assemble
from digit import CYAN, LENS, lens

# Horizontal segments a, g and d share their end pixels with the uprights.
# Corner cells stay on when a vertical stroke continues through a dark bar.
SEGMENTS = ('abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg',
            'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg', '')
MASK = (('af', 'a', 'ab'),
        ('f',  '',  'b'),
        ('fge','g', 'bgc'),
        ('e',  '',  'c'),
        ('ed', 'd', 'cd'))


def glyph(value):
    live = set(SEGMENTS[value])
    def pixel(cell):
        if not cell:
            return '.'
        if live.intersection(cell):
            return 'p' if len(cell)==1 else 'h'
        return 'm' if len(cell)==1 else 'd'
    return ' '.join(''.join(map(pixel,row)) for row in MASK)


def lead(model,side,row,flat):
    # Each ribbon is a single rectangle. The outer pair of flat leads fan out.
    # The alternative rises directly to the top edge in the side elevation.
    length = 4
    dz = 1.5*row if flat else 0
    drop = 0 if flat else 2
    dx = side*math.sqrt(length**2-drop**2-dz**2)
    span = math.hypot(dx,dz)
    x = side*(2.5-abs(dz)/(2*span))
    z = row*2
    y = 4+1/64 if flat else 6  # Surface decal clearance for the flush metal.
    corners = [[x+u*dz/span+v*dx, y-v*drop, z-u*dx/span+v*dz]
               for u,v in ((-.5,0),(.5,0),(.5,1),(-.5,1))]
    a,b,c,d = corners
    assert math.isclose(math.dist(a,b),1) and math.isclose(math.dist(a,d),length)
    assert math.isclose(math.dist(a,c)**2,1+length**2)
    assert max(abs(p[2]) for p in corners)<4.5
    assert max(abs(p[0]) for p in (a,b))<=2.5
    if row==0:
        assert 5.5<=abs(c[0])<=6.5
    metal = ['7186A0','A9C2D7','C2D7EA','859BB5']
    sprite = assemble.sprite([[s+'FF'] for s in metal],'quad')
    model.data['quads'].append(dict(corners=corners,w=1,h=length,sprite=sprite))


def generate():
    assert len(set(map(glyph,range(11))))==11
    for style in ('flat','slope'):
        flat = style=='flat'
        stop = 7 if flat else 6
        for value in range(11) if flat else (2,10):
            m = Model('white',f'{style}_{value}',stop)
            for side in (-1,1):
                m.print_on_board(side*(10+stop)/2,0,['x'*(11-stop)],{'x':'8094B2'})
                for row in (-1,0,1):
                    lead(m,side,row,flat)
            m.box(0,4,0,5,2,7,LENS,south='43332 22211',up=lens(glyph(value),CYAN,True))
            board,part = m.data['elements'][1],m.data['elements'][-1]
            assert part['from'][2]-board['from'][2]==board['to'][2]-part['to'][2]==1
            assert part['from'][1]==board['to'][1] and len(m.data['quads'])==6
            m.write()
