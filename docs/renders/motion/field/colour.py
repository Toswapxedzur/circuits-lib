"""Incident-light receivers. A flat three-colour key identifies the filter channels."""
NAMES=('Flush window','Front eye','Filter array','Light hood',
       'Raised eye','Wide window','White bezel','Recessed array')
INK={'r':'FF635C','g':'6CE484','b':'549BFF','w':'E1EEF3',
     's':'9CDEF9','i':'4B7EAC','d':'24476B','n':'12243C','k':'0A1426'}


def window(w,h,mosaic=False):
    # A single reflected band belongs to the receiving glass, not an emitter.
    rows=[list('5'+'4'*(w-2)+'2')]+[list('3'+'k'*(w-2)+'1') for _ in range(h-2)]+[list('1'*w)]
    for j in range(1,h-1):
        for i in range(1,w-1):
            rows[j][i]='s' if j==1 and i<4 else 'i' if i+j<=5 else 'd' if i+j<=7 else 'n'
    if mosaic:
        for y,row in enumerate(('rrgg','rrgg','bbww','bbww')):
            rows[(h-4)//2+y][(w-4)//2:(w-4)//2+4]=list(row)
    else:
        rows[-1][w//2-3:w//2+3]=list('rrggbb')
    return [''.join(r) for r in rows],INK


def draw(b,v):
    z=-4
    w,d,h=((11,9,2),(9,9,4),(9,9,2),(9,9,4),(11,9,5),(13,7,3),(11,9,2),(9,9,2))[v]
    front=v in (1,4,5)
    rim='white' if v in (4,6) else 'black'
    if front:
        # An upright flat PCB or a sealed block. Centre the pupil above the stud heads.
        y=6 if v==4 else 4
        if v==4:
            for x in (-4,0,4):
                b.box(x,4,-6,1,2,1,'steel')
        b.box(0,y,-6,w+2,d+2,1,'green' if v!=5 else 'black')
        b.box(0,y+1,-5.5+h/2,w,d,h,rim,south=window(w,d))
        return
    y=4
    if v in (0,2):
        b.box(0,y,z,w+4,1,d+2,'green' if v==2 else 'black')
        for x in (-1,1):
            for dz in (-3,0,3):
                b.box(x*(w+1)/2,y+1,z+dz,1,1,1,'steel')
        y+=1
    b.box(0,y,z,w,h,d,rim,up=window(w,d,v in (2,7)))
    if v in (3,7):
        depth=4 if v==3 else 2
        for s in (-1,1):
            b.box(s*(w+1)/2,y,z,1,h+depth,d,'black')
            paint = {'up':(['44rrggbb332'],INK)} if s==1 and v==3 else {}
            b.box(0,y,z+s*(d+1)/2,w+2,h+depth,1,'black',**paint)
