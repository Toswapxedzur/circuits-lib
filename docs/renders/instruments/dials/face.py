"""Unit letters and flat pointers at one texture pixel per unit."""
from math import cos, sin, radians
from compose import assemble

GLYPH = {
    'V':('10001','10001','10001','01010','00100'),
    'A':('01110','10001','11111','10001','10001'),
}


def stamp(rows,kind,inks,text='192737'):
    lines=rows.split() if isinstance(rows,str) else rows
    tile=[list(r) for r in lines]
    assert len(set(map(len,tile)))==1
    (u,v),=[(x,y) for y,row in enumerate(tile) for x,k in enumerate(row) if k=='@']
    assert u+5<=len(tile[0]) and v+5<=len(tile)
    tile[v][u]=lines[v][u+1]
    for j,row in enumerate(GLYPH[kind]):
        for i,k in enumerate(row):
            if k=='1': tile[v+j][u+i]='@'
    return [''.join(row) for row in tile],{**inks,'@':text}


def pointer(b,kind,x,y,z,length,angle):
    assert length==int(length) and length>=2
    a=radians(angle)
    ux,uz=cos(a),sin(a)
    dx,dz=uz*length,-ux*length
    # Position the pivot exactly at the near edge of the one-pixel wide strip.
    corners=[[x+side*ux/2+end*dx,y,z+side*uz/2+end*dz]
             for side,end in ((-1,0),(1,0),(1,1),(-1,1))]
    shades={'V':('B52A20','F13721','FF5733'),'A':('1240A3','1765E8','3194FF')}[kind]
    stripe=[shades[0]]+[shades[1]]*(length-2)+[shades[2]]
    sprite=assemble.sprite([[c+'FF'] for c in stripe],'quad')
    b.data['quads'].append(dict(corners=corners,w=1,h=length,sprite=sprite))
