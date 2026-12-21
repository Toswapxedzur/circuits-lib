"""Plain A. Bake the plate at the requested dimensions, in whole snap positions."""
import argparse
from functools import lru_cache
from itertools import product
import json
import sys
from pathlib import Path

from draw import PAINT, preview, WORK
import patterns
import cloud

PITCH = 12
EDGE = PITCH // 2
RESIN = '41566C81 637B9368 809AB15C B8D3E84D C5E0F56A D9EFFFA3 F5FDFFD2'
# A clear moulded rim catches more light than the plate's centre.
CLOUD_RIM = '53657A85 788FA9A0 9BB0C67D B8D3E84D CDE4F872 E6F4FFAC F8FDFFDB'
BLUE = PAINT['A'][1]
LEVELS = 'abcdefghijklm'


def ramp(clear,patterned=False):
    # The transparent field has constant coverage. Only the edge catches
    # and studs are more opaque. All shades are baked at one texel per pixel.
    light,shade = ('D6EAF64D','829FBA4D') if clear else ('66B1F3FF','2F6AB9FF')
    if clear and patterned:
        light,shade="F4FBFF4D","5574904D"
    a,b=bytes.fromhex(light),bytes.fromhex(shade)
    return {key:bytes(round(x+(y-x)*i/(len(LEVELS)-1)) for x,y in zip(a,b)).hex()
            for i,key in enumerate(LEVELS)}


@lru_cache(None)
def surface(w,h,pattern=None,origin=(0,0),span=None):
    field=cloud.field(w,h,origin) if pattern=='cloud' else None
    def pixel(x,z):
        if x==0 or z==0: return '5'
        if x==w-1 or z==h-1: return '1'
        # Soft, stepped upper-left light across the whole moulding.
        u,v=(x+.5)/w,(z+.5)/h
        if field is not None and span:
            u=(origin[0]+x+.5)/span[0]
            v=(origin[1]+z+.5)/span[1]
        t=.45*u+.55*v
        shade=round((len(LEVELS)-1)*(t+.16*t*(1-t)*(1-2*t)))
        if pattern is not None:
            # Let the pixel shapes carry the contrast. Keep the base light
            # gentle and mask the nearest pixels around the actual post.
            shade=3+shade//2
            if not (4<=x%PITCH<=7 and 4<=z%PITCH<=7):
                shade+=field[z][x] if field is not None else patterns.tone(pattern,x+origin[0],z+origin[1])
        if min(x,z)==1: shade-=2
        if min(w-1-x,h-1-z)==1: shade+=2
        # A short contact shadow on the lower right of each post.
        dx,dz=x%PITCH-EDGE,z%PITCH-EDGE
        if (dx==2 and -1<=dz<=1) or (dz==2 and -1<=dx<=1):
            shade+=2
        return LEVELS[max(0,min(len(LEVELS)-1,shade))]
    return [''.join(pixel(x,z) for x in range(w)) for z in range(h)]


def tile(b,cols,rows,clear,left,back,pattern=None,origin=(0,0),span=None):
    if cols<1 or rows<1: raise ValueError('Both dimensions must be positive')
    w,h=cols*PITCH,rows*PITCH
    resin=(CLOUD_RIM if pattern=='cloud' else RESIN) if clear else BLUE
    b.box(left+w/2,4,back+h/2,w,2,h,resin,up=(surface(w,h,pattern,origin,span),ramp(clear,pattern is not None)),
          down=['1'*w]*h,south=['2'*w,'1'*w],north=['2'*w,'1'*w],
          west=['3'*h,'2'*h],east=['1'*h,'0'*h])
    posts={}
    for i,j in product(range(cols),range(rows)):
        x,z=left+EDGE+i*PITCH,back+EDGE+j*PITCH
        b.box(x,6,z,3,1,3,resin,up='655 554 544',east='111',south='222')
        posts[x,z]=b.data['elements'][-1]
    assert len(posts)==cols*rows
    for axis,origin,length in ((0,left,w),(1,back,h)):
        values=sorted({site[axis] for site in posts})
        assert values[0]-origin==origin+length-values[-1]==EDGE
        assert all(c-a==PITCH for a,c in zip(values,values[1:]))
    return posts


def axis_turn(e):
    # Quarter turn about Y. Rotate the atlas coordinates with each face,
    # including the side faces whose U axis runs vertically.
    a,b=e['from'],e['to']
    e['from']=[a[2],a[1],-b[0]]
    e['to']=[b[2],b[1],-a[0]]
    turns={'east':'north','west':'south','north':'west','south':'east',
           'down':'down','up':'up'}
    e['faces']={turns[k]:v for k,v in e['faces'].items()}


def bridge(b,boards,name,x,z,turn):
    root=Path('display/build/selection')
    atlas=json.loads((root/'sprites.json').read_text())
    part=json.loads((root/'assets/models/parts'/(name+'.json')).read_text())
    hosts=[]
    for connector in part['connectors']:
        u,_,v=connector['at']
        site=(x+v,z-u) if turn else (x+u,z+v)
        host,=[idx for idx,posts in enumerate(boards) if site in posts]
        hosts.append(host)
    assert len(set(hosts))==2
    for e in part['elements']:
        if turn: axis_turn(e)
        for face,token in e['faces'].items():
            rows=atlas[token]
            if turn:
                pixels=[[r[i:i+8] for i in range(0,len(r),8)] for r in rows]
                rot=zip(*pixels[::-1]) if face in ('north','south','up') else list(zip(*pixels))[::-1]
                rows=[''.join(row) for row in rot]
            bank=preview.assemble.SPRITES
            e['faces'][face]=bank.setdefault(tuple(rows),'study_%04d'%len(bank))
        placed=preview.model.translated(e,x,7,z)
        assert placed['from'][1]>=6
        for board in boards:
            for post in board.values():
                assert any(a>=d or c>=u for a,u,c,d in zip(
                    placed['from'],placed['to'],post['from'],post['to'])),name
        b.data['elements'].append(placed)
    return hosts


def prefix(pattern):
    if pattern is None: return ''
    if pattern=='cloud': return 'cloud_'
    return chr(65+pattern)+'_'


def single(cols,rows,clear,pattern=None):
    name='plain_%s_%dx%d'%('clear' if clear else 'blue',cols,rows)
    name=prefix(pattern)+name
    b=preview.Study(name)
    w,h=cols*PITCH,rows*PITCH
    b.limits=w/2,h/2,7
    tile(b,cols,rows,clear,-w/2,-h/2,pattern)
    # Bounds come from the generated boxes. A regular grid guarantees a
    # disjoint footprint, without a quadratic all-pairs overlap pass.
    for k in ('visual','collision'):
        b.data[k].update({'from':[-w/2,4,-h/2],'to':[w/2,7,h/2]})
    b.write()
    return name


def joined(clear,gap,pattern=None):
    b=preview.Study(prefix(pattern)+('apart_' if gap else 'joined_')+('clear' if clear else 'blue'))
    span=(120,84)
    boards=[tile(b,6,7,clear,-60,-42,pattern,(0,0),span),
            tile(b,4,4,clear,12+gap,-42,pattern,(72,0),span),
            tile(b,4,3,clear,12+gap,6+gap,pattern,(72,48),span)]
    if not gap:
        full=set(product(range(-54,55,12),range(-36,37,12)))
        assert set().union(*boards)==full and sum(map(len,boards))==len(full)
        diode=bridge(b,boards,'A_diode',6,-12,False)
        resistor=bridge(b,boards,'C_resistor',42,12,True)
        assert diode==[0,1] and resistor==[2,1]
    b.finish()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--pattern',choices='ABCDEFGH')
    parser.add_argument('--cloud',action='store_true')
    parser.add_argument('--patterns',action='store_true')
    parser.add_argument('columns',type=int,nargs='?',default=10)
    parser.add_argument('rows',type=int,nargs='?',default=7)
    args=parser.parse_args()
    if min(args.columns,args.rows)<1: parser.error('Give positive stud counts')
    if args.cloud:
        if len(sys.argv)==2: cloud.check_field()
        for clear in (False,True):
            print(single(args.columns,args.rows,clear,'cloud'))
            if len(sys.argv)==2:
                single(24,14,clear,'cloud')
                joined(clear,0,'cloud')
        preview.write_preview(WORK,[])
        sys.exit(0)
    if args.patterns:
        names=[]
        for i,name in enumerate(patterns.NAMES):
            names.append(chr(65+i)+'\t'+name)
            for clear in (False,True):
                single(10,7,clear,i)
                joined(clear,0,i)
        preview.write_preview(WORK,names)
        print('Eight motifs in both finishes, single and joined boards')
        sys.exit(0)
    for clear in (False,True):
        print(single(args.columns,args.rows,clear,ord(args.pattern)-65 if args.pattern else None))
        if not sys.argv[1:]:
            for cols,rows in ((1,1),(1,8),(7,1),(3,4)):
                single(cols,rows,clear)
            joined(clear,0)
            joined(clear,8)
    preview.write_preview(WORK,[])
    if not sys.argv[1:]:
        print('Joined plate equals the 10 × 7 grid. Both parts straddle a join with no stud intersections.')
