"""Offline face paint. All coordinates refer to existing model texels."""
from functools import lru_cache
from collections import Counter
from math import atan2,pi,hypot
import json, re
from concrete import CAST, stone, mark
from metal import relief

# Preserve the colour family of every part. Face pigments classify the working surface.
MATERIALS={
 'steel':'475B72 62758D 869BB2 A7BACB C8D6E2 E4EBF3 F9FDFE 334359 536582 758AA5 9EB1C7 B7CFE0 D6E6F4 F6FDFF',
 'iron':'142030 273446 3F5166 566C84 738CA3 A0B7CB CEDAE6 172137 222E44 34455D 50627A 697E97 98AFC8 D0E0EF',
 'rubber':'0B111A 141C27 202B38 2F3B4A 414E5F 586779 718295 0D1221 151C2C 212A3C 30394F 424F65 5E708A 8696A9',
 'copper':'602B23 8D422B BA582B DB7737 EF9957 FFBE7D FFDFAC 533321 744421 9F6929 BE8C40 D9AB5D F4CB7C FFE6A5',
 'timber':'47291E 653D28 895334 AA7143 C58B55 DFA96F F9CF90 392B29 543831 6F4D38 926547 AD7C58 D5A075',
 'concrete':'4B5261 707886 93989B B2B4AF CBCCC5 E4E2D8 F6F5EB',
 'finished':CAST,
}
PAINT={c:k for k,p in MATERIALS.items() for c in p.split()}

@lru_cache(None)
def shift(hexcode,delta,kind):
    if delta==0:return hexcode
    rgb=bytes.fromhex(hexcode[:6])
    strength={'steel':.21,'iron':.18,'copper':.17,'timber':.115,
              'rubber':.105,'plastic':.12,'concrete':.18}[kind]*abs(delta)
    end=(255,254,247) if delta>0 else (4,13,30)
    return bytes(round(x+(target-x)*strength) for x,target in zip(rgb,end)).hex().upper()+hexcode[6:]

def ink(kind,w,h,v):
    if w<h:return list(zip(*ink(kind,h,w,v)))
    if kind in ('steel','iron','copper'):return relief(w,h,v,kind)
    def pixel(x,y):
        if kind=='concrete':
            # Solid ties keep their uninterrupted ends. Joints belong to the curb.
            if h<=6:
                k=(x+v*7)%43
                return (1 if 3+y<=k<12+y or 27<=k<32-y//2 else
                        -1 if 16-y//2<=k<20 or 36<=k<39 else 0)
            return stone(x,y%13,min(h,13),v+y//13,True)-3
        if kind=='timber':
            # Broken lines along the grain, with a knot around the third board.
            axis=(x+v*3+(y//2)*9)%39
            if y%4==0 and axis<19:return 1
            if axis in range(23,35) and y%3==1:return -1
            return mark(3,axis-15,y%8-2)
        if w<=9 or h<=2:
            return (1 if x<w//2 and y<h/2 else -1 if x>=w-2 and y==h-1 else 0)
        # Moulded plastic or rubber. A few quiet patches, independent of the rim.
        if y==0 and 0<x<w-2:return 1 if (x+v)%17<12 else 0
        if y==h-1:return -1 if (x+v)%23>5 else 0
        i=(x+v*4+9*(y//9))%29
        j=y%9
        return (mark(0,i-1,j-1) or mark(1,i-11,j-3) or
                mark(4,i-18,j-1) or mark(3,i-4,j-5) or mark(2,i-22,j-6))
    return [[pixel(x,y) for x in range(w)] for y in range(h)]

@lru_cache(32768)
def paint(rows,variant):
    h,w=len(rows),len(rows[0])//8
    assert all(len(r)==8*w for r in rows)
    if (w*h<12 and min(w,h)>1) or w*h<5:return rows
    grid=[re.findall('.{8}',r) for r in rows]
    colours=Counter(p for row in grid for p in row)
    if any(p[6:]!='FF' for p in colours):return rows
    # On a tube lip or wall, the graphite field shares the texture with
    # nickel trim and the power badge. Leave every accent exactly as drawn.
    field=colours.most_common(1)[0][0]
    if (len(colours)>=4 and field in {'424F65FF','30394FFF','212A3CFF'}
            and colours[field]>w*h*.55):
        ds=ink('rubber',w,h,variant)
        return tuple(''.join(shift(p,t,'rubber') if p==field else p
                             for p,t in zip(r,row)) for r,row in zip(grid,ds))
    if len(colours)>5:return rows
    kinds={PAINT.get(p[:6],'plastic') for p in colours}
    if len(kinds)!=1 or 'finished' in kinds:return rows
    kind=kinds.pop()
    if min(w,h)==1 and w*h<16 and kind=='plastic':return rows
    # Do not print across text, markings, displays, existing complex artwork or decals.
    if kind=='plastic' and len(colours)>1:
        rgb=[bytes.fromhex(p[:6]) for p in colours]
        if max(max(ch)-min(ch) for ch in zip(*rgb))>110:return rows
        if len(colours)>=4 and max(colours.values())<w*h*.52:return rows
    if kind in ('rubber','steel','iron','copper') and min(w,h)==1:
        # Align short reflections in neighbouring strips on a facet.
        run=max(w,h)
        bands=('..+++...--.....++....','+++.....---...+++....',
               '++.......--..+++....+','..---.......++....+++',
               '.----...+++......+++.', '..--...++++....--....',
               '......+++.....----...','.....+++.....---...++')
        line=bands[variant%8]
        strip=[{'+':1,'-':-1,'.':0}[line[(i-run//2+10)%len(line)]] for i in range(run)]
        deltas=[strip] if w>1 else [[v] for v in strip]
    else:
        deltas=ink(kind,w,h,variant)
    result=tuple(''.join(shift(p,delta,kind) for p,delta in zip(row,d))
                 for row,d in zip(grid,deltas))
    assert len(result)==h and all(len(r)==w*8 for r in result)
    return result

def face_refs(model):
    for elem in model['elements']:
        for face in elem['faces']:yield elem['faces'],face
    for quad in model.get('quads',[]):yield quad,'sprite'

def repaint(model,atlas,register):
    changed=0
    for i,(target,key) in enumerate(face_refs(model)):
        old=tuple(atlas[target[key]])
        # Leave the already painted BC3b snap decks intact. Vary the
        # concrete castings even when successive ties have identical topology.
        mounted=key=='up' and len(old)>=9 and len(old[0])>=72 and any(
            e['faces'] is target and e['to'][1]==4 and e['from'][1]==3
            for e in model['elements'])
        variant=(i+i//28)%7
        if key=='sprite' and target['h']==1 and target['w']>=4:
            a,b,*_=target['corners']
            x,y=b[0]-a[0],b[1]-a[1]
            # Distance to this flat and its direction define a consistent
            # bevel pattern independent of the order of the triangles.
            if a[2]==b[2] and hypot(x,y)>0:
                radius=abs(a[0]*y-(a[1]-20)*x)/hypot(x,y)
                variant=round(radius)+3*round(atan2(y,x)*4/pi)
        new=old if mounted else paint(old,variant)
        if old!=new:
            changed+=1
            assert len(old)==len(new)
            for a,b in zip(old,new):
                assert len(a)==len(b) and a[6::8]==b[6::8] and a[7::8]==b[7::8]
        target[key]=register(new)
    return changed

def finish_studies(work,keys):
    """Apply the same painted surfaces to the 40 original comparison models."""
    sprites=work/'sprites.json'
    atlas=json.loads(sprites.read_text())
    unique={}
    def register(art):
        return unique.setdefault(art,'finish_%04d'%len(unique))
    for k in keys:
        for i in range(1 if k=='engagement' else 8):
            path=work/'assets/models/parts'/f'{k}_{i}.json'
            model=json.loads(path.read_text())
            repaint(model,atlas,register)
            path.write_text(json.dumps(model))
    sprites.write_text(json.dumps({name:rows for rows,name in unique.items()}))
