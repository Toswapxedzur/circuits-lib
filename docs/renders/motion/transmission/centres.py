"""Spur gear webs E–H. The drive seat and tooth ring are shared by the set."""
from itertools import groupby
from math import sqrt
import rims

from materials import ALLOY, IRON

BRASS = '774023 9B5823 BF7D2C E3A743 F6C861 FFE49B FFF9D6'
IVORY = '837567 AE9D88 C8BBA3 DED2BA EFE6CC FFF5D9 FFFDEE'
NAMES = ('Six spokes', 'Eight holes', 'Five spokes', 'Moulded ribs')
MATERIALS = (IRON, ALLOY, BRASS, IVORY)


def web(b, radius, depth, mode, mat):
    if radius <= 9:
        return rims.web(b, radius, depth, mode, mat)
    # Enlarge openings and extend spokes on the original Cartesian grid.
    def section(x,y,j):
        a,t=max(x,y),min(x,y)
        half=max(2,radius//8)
        if mode=='cross': return t<half
        if mode=='x': return a-t<half+1
        if mode=='spokes':return t<half or a-t<half
        if mode=='broad':return t<=half or a-t<=half
        if mode=='windows':return not (t<min(radius//3,a-2) and 5<=a<radius-1)
        if mode=='slots':return not (half<=t<2*half and 6<=a<radius-2)
        return True
    raster(b,radius,lambda x,y,j:depth if section(x,y,j) else 0,mat,mode)


def raster(b,radius,section,mat,mode):
    def filled(i,j):
        x,y=max(i,-1-i),max(j,-1-j)
        if not 4<=max(x,y)<radius or x+y>=radius*sqrt(2):return 0
        # Tuck each outer cell under the lip without piercing a one-pixel drum.
        if x+y+2>(radius+1)*sqrt(2):return 0
        return section(x,y,j)
    def strips(j):
        for d,run in groupby(range(-radius,radius),lambda i:filled(i,j)):
            if d:
                xs=list(run)
                yield xs[0],xs[-1]+1,d
    def tone(i,j,d):
        a=max(i,-1-i,j,-1-j)
        value=3+int(j>i)+int(j-i>=radius*.7)-int(i-j>=radius*.7)
        if mode=='inset' and a in (radius-3,radius-2):value+=1
        if mode=='ribs' and d==1:value-=1
        if not filled(i-1,j) or not filled(i,j+1):value+=1
        elif not filled(i+1,j) or not filled(i,j-1):value-=1
        elif mode in ('disc','windows','slots') and -2<i+j//2<=0:value+=1
        return str(min(6,max(1,value)))
    for spans,rows in groupby(range(-radius,radius),lambda j:tuple(strips(j))):
        ys=list(rows)
        for a,c,d in spans:
            art=[''.join(tone(i,j,d) for i in range(a,c)) for j in reversed(ys)]
            b.box((a+c)/2,20+ys[0],0,c-a,len(ys),d,mat,south=art,north=[r[::-1] for r in art])


def thickness(i, j, v):
    # Fold cell indices about the centre seam. Clip at the inner octagon
    # only when the entire pixel lies beyond it, as in rims.web.
    x, y = max(i, -1 - i), max(j, -1 - j)
    a, t = max(x, y), min(x, y)
    if a < 4 or a >= 8 or x + y >= 12:
        return 0
    if v == 0:
        # Two vertical arms and four stepped arms at about 30 degrees.
        return 3 if x == 0 or (x >= 4 and x // 2 <= y < x // 2 + 2) else 0
    if v == 1:
        return 0 if a in (5, 6) and t in (1, 2) else 1
    if v == 2:
        # One upright, two shallow arms and two steeper lower legs.
        if j >= 0:
            return 3 if x == 0 or (x >= 4 and x // 3 <= y < x // 3 + 2) else 0
        return 3 if y >= 4 and min(4, y - 2) <= x <= y else 0
    # Mould the ribs on both faces of the thin recessed web.
    return 3 if t == 0 or a - t <= 1 else 1


def draw(b,v,radius=8):
    if radius>8:
        def section(x,y,j):
            a,t=max(x,y),min(x,y)
            w=max(2,radius//10)
            if v==0:
                return 3 if x<w or abs(y-.58*x)<w+.25 else 0
            if v==1:
                return 0 if radius//3<=a<radius-2 and w<=t<w+radius//6 else 1
            if v==2:
                if j>=0:return 3 if x<w or abs(y-.325*x)<w else 0
                return 3 if abs(x-.727*y)<w+.5 else 0
            return 3 if t<w or a-t<=w else 1
        return raster(b,radius,section,MATERIALS[v],'ribs' if v==3 else 'spokes')

    def strips(j):
        for depth, run in groupby(range(-8, 8), lambda i: thickness(i, j, v)):
            if depth:
                xs = list(run)
                yield xs[0], xs[-1] + 1, depth

    def tone(i, j, depth):
        light = 3 + (j > i) + (j - i >= 7) - (i - j >= 6)
        if depth == 3:
            if not thickness(i - 1, j, v) or not thickness(i, j + 1, v):
                light += 1
        elif v == 3:
            light -= 2
        elif not thickness(i, j - 1, v):
            light -= 1
        return str(light)

    for spans, rows in groupby(range(-8, 8), lambda j: tuple(strips(j))):
        ys = list(rows)
        for left, right, depth in spans:
            art = [''.join(tone(i, j, depth) for i in range(left, right)) for j in reversed(ys)]
            b.box((left + right) / 2, 20 + ys[0], 0, right - left, len(ys), depth,
                  MATERIALS[v], south=art, north=[row[::-1] for row in art])
