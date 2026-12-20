"""Two separate finger contacts, varying the way the metal meets the finger."""
NAMES=['Interlocking combs','Twin coins','Centre and ring','Bridge rails',
       'Split chevron','Porcelain waves','Folded tabs','Square spiral']


def contacts(b,y,rows,metal='gold',back='black',x=0,z=0):
    # Broad stepped reflection running diagonally across the two isolated pads.
    rows=rows.split()
    width=len(rows[0])
    ink=[]
    for j,row in enumerate(rows):
        out=''
        for i,p in enumerate(row):
            if p=='.':
                out+='d' if j and rows[j-1][i]!='.' else 'b'
                continue
            t=i+j//2
            k=5 if t in (3,4,11) else 4 if t in (2,5,9,10,12) else 3
            if i==0 or row[i-1]=='.': k+=1
            if j==0 or rows[j-1][i]=='.': k+=1
            if j+1==len(rows) or rows[j+1][i]=='.': k-=1
            out+=str(min(k,6))
        ink.append(out)
    bg={'black':{'b':'232E40','d':'101D2C'},'green':{'b':'115044','d':'093938'},
        'cream':{'b':'FFF3D6','d':'DCB68B'}}[back]
    b.box(x,y,z,width,1,len(rows),metal,up=(ink,bg),south=('b'*width,bg),
          east=('b'*len(rows),bg),west=('b'*len(rows),bg),north=('b'*width,bg))


def draw(b,v):
    if v==0:
        b.box(0,4,0,17,1,9,'green',south='45333333222333321')
        contacts(b,5,'''
            #############.#
            #.............#
            #.#############
            #.............#
            #############.#
            #.............#
            #.#############
        ''',back='green')
    elif v==1:
        for side,m in [(-1,'copper'),(1,'gold')]:
            x=4*side
            b.box(x,4,0,5,1,9,'iron')
            b.box(x,5,0,7,2,5,m,up='4556653 3555543 3455443 3454432 3544332',
                  south='3544322 2332211')
            for z in (-3,3):
                b.box(x,5,z,5,2,1,m,up='56654' if z<0 else '54432',south='34322 22211')
    elif v==2:
        b.box(0,4,0,13,1,9,'teal')
        b.box(0,5,0,13,1,13,'black',south='4333233332221')
        contacts(b,6,'''
            ...#####...
            .#########.
            .##.....##.
            ##.......##
            ##.......##
            ##.......##
            ##.......##
            ##.......##
            .##.....##.
            .#########.
            ...#####...
        ''')
        b.box(0,7,0,5,1,3,'copper',up='56554 55443 44332')
        for z in (-2,2): b.box(0,7,z,3,1,1,'copper',up='665' if z<0 else '433')
    elif v==3:
        for x in (-7,7):
            b.box(x,4,0,3,2,9,'white',south='444 322')
        for z in (-2,2):
            b.box(0,6,z,17,1,3,'iron')
            b.box(0,7,z,17,1,3,'steel',up='55666654555566443 45555443444555433 23344332333344322',
                  south='23334322223333221')
            for x in (-7,7): b.box(x,8,z,1,1,1,'gold')
    elif v==4:
        b.box(0,4,0,17,1,7,'iron')
        for j in range(-5,6):
            t=2-abs(j)
            start=-8+max(0,abs(j)-3)
            end=-start
            for left,right in [(start,t-1),(t+2,end)]:
                n=right-left+1
                glint='65544334455433222' if j<0 else '55433345543333222'
                b.box((left+right)/2,5,j,n,1,1,'gold',up=glint[left+8:right+9])
    elif v==5:
        b.box(0,4,0,17,2,9,'cream',south='55444443334444433 33333222222333221')
        contacts(b,6,'''
            ..###.....###..
            .##.##...##.##.
            ##...#####...##
            ...............
            ##...#####...##
            .##.##...##.##.
            ..###.....###..
        ''','copper','cream')
    elif v==6:
        for s in (-1,1):
            x=s*4
            b.box(x,4,0,7,1,7,'black')
            b.box(x+s*2,5,0,3,4,7,'gold',south='453 353 242 231')
            b.box(x-s,8,0,3,1,7,'gold',up='655 555 544 544 443 443 332')
            b.box(x-s*3,7,0,1,2,7,'gold',up=list('5554433'))
            b.box(x+2*s,9,0,2,1,2,'steel',up='63 35')
    else:
        b.box(0,4,0,15,1,9,'iron')
        b.box(0,5,0,15,1,15,'teal',south='444443333334332')
        contacts(b,6,'''
            #############
            ............#
            ###########.#
            #.........#.#
            #.#######.#.#
            #.#.....#.#.#
            #.#.#...#.#.#
            #.#.#.....#.#
            #.#.#######.#
            #.#.........#
            #.###########
            #............
            #############
        ''')
