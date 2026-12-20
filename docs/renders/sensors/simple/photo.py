"""Fired ceramic cells. One continuous photosensitive path per face."""
from math import sqrt

NAMES = ['Bare ceramic', 'Thin film', 'Upright wafer', 'Silver contacts',
         '45° wafer', 'Clear cap', 'Square-ended capsule', 'Glass window']
STOPS = [4,7,3,8,2,4,8,6]
RUST = dict(h='C15834',r='A63F29',d='882B24',p='A17C64',s='98A7BF',w='EAF3FC',t='67768D')
GOLD = dict(h='FFE6A6',r='FEB653',d='F18A38',w='FFF9D0',s='E6B677',t='AE6133')
ENAMEL = '761F19 932A1C B43624 C94728 E5592D F57746 FEA069'
COVER = '52758B92 85A7C478 86B3C546 9CC2CE1C C5E9EE36 DCFEFF75 F3FFFFBA'


def pins(b,span,height):
    for x in (-span,span):
        b.print_on_board(x,0,['465','554','332'],dict(zip('0123456','334359 536582 758AA5 9EB1C7 B7CFE0 D6E6F4 F6FDFF'.split())))
        b.box(x,4,0,1,height-4,0,'steel',south=['5']*(height-5)+['3'])


def rotate_wafer(b):
    # Replace the last box with its six textured faces, using PartMesh's corner order.
    # The two leads below stay vertical. Both meet the flat underside of the wafer.
    block=b.data['elements'].pop()
    x0,y0,z0=block['from']
    x1,y1,z1=block['to']
    w,h,d=map(int,(x1-x0,y1-y0,z1-z0))
    def point(i):
        x=x1 if i&4 else x0
        z=z1 if i&1 else z0
        return [(x-z)/sqrt(2), y1 if i&2 else y0, (z+x)/sqrt(2)]
    for face,cols,rows,order in [('up',w,d,[3,7,6,2]),('down',w,d,[0,4,5,1]),
                                 ('south',w,h,[1,5,7,3]),('north',w,h,[4,0,2,6]),
                                 ('east',h,d,[4,6,7,5]),('west',h,d,[1,3,2,0])]:
        corners=[point(i) for i in order]
        b.data['quads'].append(dict(corners=corners,w=cols,h=rows,sprite=block['faces'][face]))
    for k in ('collision','visual'):
        b.data[k]['from'][2]=-(d+w)/sqrt(8)
        b.data[k]['to'][2]=(d+w)/sqrt(8)


def draw(b,v):
    if v==0:
        pins(b,4,6)
        b.box(0,6,0,13,2,9,'cream',up=('''
            6666655555554
            55hhh55rrr554
            55h5r55r5r554
            5wh5r55r5r5w4
            5sh5r55r5rds4
            5t55r55r555t4
            5455r55r55444
            5444rddr44443
            4444444444433
        ''',RUST),
              south='4445544443333 3333332222221')
    elif v==1:
        for x in (-7,7):
            b.box(x,4,0,2,2,7,'steel',up='56 66 55 44 34 43 32',south='54 32')
        b.box(0,4,0,12,2,7,'black',up=('''
            544443333333
            44hhh33rrr32
            43h3r33r3r32
            hhh3r33r3ddd
            3322r22r2222
            3222rrrr2221
            222222211111
        ''',GOLD),south='333333222222 222222211111')
    elif v==2:
        pins(b,3,8)
        b.box(0,8,0,11,8,2,'cream',south=('''
            66555555554
            55hhh5rrr54
            55h5r5r5r54
            54h5r5r4r44
            54h4r4r4r44
            4sh4r4r4ds4
            4t44rdr44t3
            43333333333
        ''',RUST),up='66655555554 55444444443',east='44 44 33 33 33 32 22 22')
    elif v==3:
        for x in (-8,8):
            b.box(x,4,0,3,1,5,'steel',up='566 555 443 333 222')
        b.box(0,5,0,17,1,7,'cream',up=('''
            66555555555555554
            55whhh5rrr5rrrw54
            5wwh5r5r5r5r4rww4
            sssh5r5r5r5r4rsss
            5tt55r5r4r4r44tt4
            54t54rrr4rdd44t44
            44444444444444333
        ''',RUST),south='44444433333333322')
    elif v==4:
        pins(b,2,7)
        b.box(0,7,0,8,1,8,'cream',up=('''
            65555554
            hhh55rrr
            h5r55r4d
            s5r55r4s
            54r55r44
            54r55r44
            54rddr44
            44444443
        ''',RUST),
              south='44333333',west='44444433')
        rotate_wafer(b)
    elif v==5:
        pins(b,4,5)
        b.box(0,5,0,11,2,7,'iron',up=('''
            44333333332
            33hhh2rrr22
            33h2r2r2r22
            wwh2r2r2dss
            3222r2r2222
            3222rdr2221
            22222221111
        ''',GOLD),south='44433333322 22222111111')
        b.box(0,7,0,11,2,7,COVER,up='65555544444 55333333333 43333333333 43333333333 33333333333 33333333343 44444444444',
              south='54444444443 32222222221')
    elif v==6:
        for s in (-1,1):
            b.box(8*s,4,0,1,3,0,'steel',south='5 4 3')
            b.box(6.5*s,6,0,2,1,0,'steel',south='55')
        b.box(0,5,0,11,3,5,ENAMEL,up=('''
            5hhh4hhh443
            5h4h4h4h443
            wh4h4h4hhhw
            444h4h43333
            333hhh33332
        ''',dict(h='FFE7B0',w='F9F2E5')),
              south='55444444433 44333333322 33222222211',east='43332 33322 22211')
    else:
        b.box(0,4,0,13,2,9,'white',up=('''
            6666655555555
            5ccccccccccc5
            5cchhhcrrrcc5
            5cchcrcrcrcc4
            5sshcrcrcdss4
            5ccccrcrcccc4
            5ccccrdrcccc4
            5ccccccccccc4
            5444444444443
        ''',dict(GOLD,c='213246')),south='4444444443333 3333333332222')
        # The cover spans a true recess, on the inner edge of the rim.
        for sign in (-1,1):
            b.box(6*sign,6,0,1,1,9,'white')
            b.box(0,6,4*sign,11,1,1,'white')
        b.box(0,7,0,11,0,7,COVER,up='66554444444 54333333333 43333333333 33333333333 33333333333 33333333343 44444444444')
