"""10 by 7 pegs at the physical board's 12-unit pitch. Translucent two-unit web."""
PARTS = {'grid':('Baseboard','loose',11)}

PLATE = '38477490 4C628D80 627DA283 8FA9D28C ADC5EB90 C7DCFFA4 E7F3FFCC'
PEG = '425477A0 566D96BB 748FB7BA 90A6C7C0 ADC6EACA BFD7FAD0 E1F2FFDE'


def draw(b,key,v):
    # A square windows, B relieved corners, C narrow slot pairs, D cross webs.
    for z in range(-36,37,12):
        width = [5,3,5,3][v]
        b.box(0,4,z,117,2,width,PLATE)
        for x in range(-54,55,12):
            b.box(x,6,z,3,1,3,PEG,up='665 554 443')
            if z==36:
                continue
            gap = 12-width
            w = [5,5,3,3][v]
            b.box(x,4,z+6,w,2,gap,PLATE)
            if v==1 and abs(x)<54:
                for t in (2.5,9.5):
                    for s in (-3,3):
                        b.box(x+s,4,z+t,1,2,2,PLATE)
            if v==2 and x<54:
                b.box(x+6,4,z+6,1,2,gap,PLATE)
            if v==3 and x<54:
                b.box(x+6,4,z+6,9,2,1,PLATE)
    for side in (-1,1):
        b.box(0,4,side*(39 if width==3 else 39.5),117,2,3 if width==3 else 2,PLATE)
        for z in range(-30,31,12):
            b.box(side*(56.5+w/4-.25),4,z,(9-w)//2,2,gap,PLATE)
