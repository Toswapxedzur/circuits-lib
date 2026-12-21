"""Editable 10 × 7 baseboards. Coordinates use the original board's model pixels."""
from pathlib import Path
from itertools import groupby, product
import sys,json

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'magnetics'))
import generate as preview

WORK = Path('display/build/baseboard')
OUT = preview.model.OUT = preview.compose.OUT = preview.assemble.ART = WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)

W,H=144,108
XS=range(18,W-17,12)
ZS=range(18,H-17,12)
# Dark edge through highlight. Each finish uses the same hand-drawn face maps.
PAINT = {
    'A': ('Plain plate', '173567 235598 3376BE 478FDA 68ADF2 93C9FF D4EEFF'),
    'B': ('Square openings', '104943 176453 278368 36A785 56CAA1 86E7BE C6FFE5'),
    'C': ('Coordinates', '635344 927D62 B39D7B DDCBAB EDDDBF FFF0D1 FFFFF6'),
    'D': ('Side grips', '762F29 9D392A C54D32 E46642 F98C5D FFB087 FFE0BA'),
    'E': ('Counting marks', '101D35 1E304B 2B4163 3C567B 56739A 92AFD4 E0F0FF'),
    'F': ('Cable slots', '3E3679 514590 6757AC 8470C9 A18BE5 BEACFF EEE3FF'),
    'G': ('Cell outlines', '825325 A86925 CF8A28 F0AC33 FBC954 FFE495 FFF5CE'),
    'H': ('Open rails', '1C505F 206F83 288BA4 3FA8C1 63C5DC 99E0EE D4FFFF'),
}
CLEAR='425067AB 68798C9F 899EB290 B2C3D48C D2E2EE9F E9F6FFD0 F9FEFFF0'
# Five-bit rows for the flush 5 × 7 index on the margin.
LETTERS=dict(zip('1234567890ABCDEFG',(
    (4,12,4,4,4,4,14), (14,17,1,2,4,8,31), (30,1,1,14,1,1,30),
    (2,6,10,18,31,2,2), (31,16,16,30,1,1,30), (14,16,16,30,17,17,14),
    (31,1,2,4,8,8,8), (14,17,17,14,17,17,14), (14,17,17,15,1,1,14),
    (14,17,17,17,17,17,14), (14,17,17,31,17,17,17), (30,17,17,30,17,17,30),
    (15,16,16,16,16,16,15), (30,17,17,17,17,17,30), (31,16,16,30,16,16,31),
    (31,16,16,30,16,16,16), (15,16,16,23,17,17,15))))

def layout(v):
    cells=[list('3'*W) for _ in range(H)]
    def rect(x,z,w,h,shade):
        assert 0<=x<x+w<=W and 0<=z<z+h<=H
        for line in cells[z:z+h]:
            line[x:x+w]=[shade]*w
    def outline(n,c):
        for x in (n,W-n-1): rect(x,n,1,H-2*n,c)
        for z in (n,H-n-1): rect(n,z,W-2*n,1,c)
    def label(x,z,value):
        left=x-3*len(value)
        for k,ch in enumerate(value):
            for j,d in enumerate(LETTERS[ch]):
                for i in range(5):
                    if d&(16>>i): rect(left+6*k+i,z-3+j,1,1,'0')

    if v=='A':
        # Smooth injection-moulded plate with a narrow edge catch.
        outline(1,'4')
    elif v=='B':
        for x,z in product(XS[:-1],ZS[:-1]):
            rect(x+3,z+3,6,6,None)
        outline(6,'2')
    elif v=='C':
        for i,x in enumerate(XS):
            label(x,8,str(i+1))
            label(x,H-9,str(i+1))
        for j,z in enumerate(ZS):
            for x in (8,W-8): label(x,z,chr(65+j))
    elif v=='D':
        for x in (5,W-12):
            rect(x,33,7,42,None)
        for x,z in product((0,W-4),(0,H-4)): rect(x,z,4,4,None)
    elif v=='E':
        outline(5,'1')
        outline(6,'4')
        for i,x in enumerate(XS):
            size=7 if (i+1)%5==0 else 3
            for z in (6,H-6-size): rect(x-1,z,2,size,'6' if size==7 else '5')
        for i,z in enumerate(ZS):
            size=7 if (i+1)%5==0 else 3
            for x in (6,W-6-size): rect(x,z-1,size,2,'6' if size==7 else '5')
    elif v=='F':
        for x,z in product((24,60,96),(36,72)): rect(x,z-2,24,4,None)
    elif v=='G':
        for x in range(12,W-11,12): rect(x,12,1,H-23,'2')
        for z in range(12,H-11,12): rect(12,z,W-23,1,'2')
        for x,z in product((4,W-9),(4,H-9)): rect(x,z,5,5,None)
    elif v=='H':
        # Long ribs run under every row. Crossbars divide them into bays.
        for x,z in product((18,54,90),ZS[:-1]): rect(x+2,z+2,32,8,None)
        for x,z in product((5,W-9),(5,H-9)): rect(x,z,4,4,None)

    # One-pixel lips belong to the material beside an opening, including at
    # the outside edge. Light comes from the upper left of the full board.
    def flat(x,z):
        return 0<=x<W and 0<=z<H and cells[z][x] is not None
    for x,z in product(range(W),range(H)):
        if flat(x,z):
            if not (flat(x-1,z) and flat(x,z-1)): cells[z][x]='5'
            elif not (flat(x+1,z) and flat(x,z+1)): cells[z][x]='1'
    for x,z in product(XS,ZS):
        assert all(flat(a,b) for a in range(x-2,x+2) for b in range(z-2,z+2))
        rect(x-1,z-1,3,3,'2')
    return cells


def pieces(cells):
    # Merge matching runs into non-overlapping rectangles. Openings go all
    # the way through the model, with a real two-pixel wall on each side.
    def spans(row):
        return tuple((run[0],run[-1]+1) for fill,g in groupby(range(W),lambda i:row[i] is not None)
                     if fill and (run:=list(g)))
    start=0
    for runs,band in groupby(cells,spans):
        end=start+len(list(band))
        for a,b in runs: yield a,start,b,end
        start=end


def build(v,clear,cells):
    kind='clear' if clear else 'colour'
    b=preview.Study('grid_'+kind+'_'+v)
    ramp=CLEAR if clear else PAINT[v][1]
    # Hide internal walls where two moulded sections meet. At a window,
    # keep the pixels that actually face air, even on a partial-length joint.
    def wall(y,shades):
        if not clear or not 0<=y<H: return [shade*width for shade in shades]
        mask=cells[y][x:u]
        if y<z: mask=mask[::-1]
        return ([''.join(shade if a is None else '_' for a in mask)
                 for shade in shades],{'_':'00000000'})
    covered=set()
    for x,z,u,t in pieces(cells):
        top=[''.join(row[x:u]) for row in cells[z:t]]
        width,depth=u-x,t-z
        b.box((x+u-W)/2,4,(z+t-H)/2,width,2,depth,ramp,
              up=top,down=['1'*width]*depth,
              south=wall(t,'21'),north=wall(z-1,'21'),
              west=['3'*depth,'2'*depth],east=['1'*depth,'0'*depth])
        covered.update(product(range(x,u),range(z,t)))
    assert covered=={(x,z) for x,z in product(range(W),range(H)) if cells[z][x] is not None}
    for x,z in product(XS,ZS):
        b.box(x-W/2,6,z-H/2,3,1,3,ramp,up='655 554 544',east='111',south='222')
    b.finish()
    els=b.data['elements']
    studs=[e for e in els if e['from'][1]==6]
    assert len(studs)==70 and all(e['translucent']==clear for e in els)
    assert b.data['visual']['from']==[-72,4,-54] and b.data['visual']['to']==[72,7,54]
    geometry=[(e['from'],e['to']) for e in els]
    mounted(b,studs)
    return geometry


def mounted(b,studs):
    # Socket bottoms rest at Y=6. The 3 × 3 stud ends at the strip floor.
    b.data['id']='mounted_'+b.data['id']
    root=Path('display/build/selection')
    atlas=json.loads((root/'sprites.json').read_text())
    posts={(e['from'][0]+1.5,e['from'][2]+1.5) for e in studs}
    for name,x in [('A_diode',-18),('C_resistor',18)]:
        m=json.loads((root/'assets/models/parts'/(name+'.json')).read_text())
        seats={(t['at'][0]+x,t['at'][2]) for t in m['connectors']}
        assert seats=={(x-12,0),(x+12,0)} and seats<=posts
        for piece in m['elements']:
            e=preview.model.translated(piece,x,7,0)
            for face,token in e['faces'].items():
                bank=preview.assemble.SPRITES
                e['faces'][face]=bank.setdefault(tuple(atlas[token]),'study_%04d'%len(bank))
            for stud in studs:
                assert any(a>=d or c>=u for a,u,c,d in zip(
                    e['from'],e['to'],stud['from'],stud['to'])),name
            b.data['elements'].append(e)
    b.finish()


if __name__=='__main__':
    lines=[]
    for letter,(title,_) in PAINT.items():
        grid=layout(letter)
        opaque=build(letter,False,grid)
        glass=build(letter,True,grid)
        assert opaque==glass
        print(letter,title,len(opaque)-70,'slab pieces, 70 posts, identical in both finishes')
        lines.append(letter+'\t'+title)
    preview.write_preview(WORK,lines)
