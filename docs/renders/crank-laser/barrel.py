"""Four south-facing laser packages on the two-post strip."""

NAMES = ('Brass sleeve', 'Copper fins', 'Pivot mount', 'Diode can')
STOPS = (4, 5, 6, 4)
BRASS = '774023 9B5823 BF7D2C E3A743 F6C861 FFE49B FFF9D6'
SCARLET = '520F26 81172D A71929 D52429 F23B2D FF6651 FFB398'


def draw(b, v, on):
    # The die is one texel. Its four neighbours pick up light in the bore.
    lens = (dict(p='FFFBDF', r='FF3821', h='FF8A54', s='F01217', k='6B1523')
            if on else
            dict(p='B31926', r='701021', h='EC4F49', s='420F20', k='140F1C'))

    if v == 0:
        # A polished sleeve on a red carrier. Short moulded lips grip the
        # barrel from either side, leaving the full length of brass visible.
        b.box(0,4,0,9,1,7,SCARLET,up='''
            544443333 433333332 433222332 332222222
            433222332 433333332 332222221''',south='433333322')
        for x in (-3,3):
            b.box(x,5,0,1,2,5,SCARLET,up='5 4 4 4 3',east='43332 33322')
        b.box(0,5,-3.5,5,5,2,'black',up='55443 43332',east='43 33 22 22 11')
        b.box(0,5,1,5,5,7,BRASS,up='''
            56543 56543 46543 45543 55443 55433 44332''',
              east='4444443 3333333 3222222 2222221 1111111')
        b.box(0,5,5,5,5,1,'black',up='54432',east='3 2 2 1 1')
        b.box(0,5,6,5,5,1,BRASS,up='66543',east='4 3 2 2 1',
              south=('55443 4khk2 3rpr2 3ksk2 32221',lens))
        return 7.5, 6.5

    if v == 1:
        # Three separate heat sink plates over a black foot. The narrower
        # copper block between them stays visible in the two channels.
        b.box(0,4,0,11,1,7,'black',up='''
            54444444443 43333333332 43222222232 43222222232
            43222222232 43333333332 43333333332''',south='33322222221')
        b.box(0,5,-.5,7,5,6,'copper',up='4433332 3322221 3322221 3322221 3322221 4333332',
              east='333333 322223 322223 222222 111111',south='4333332 3333332 3222222 3222221 2211111')
        for z in (-3,-1,1):
            b.box(0,10,z,9,1,1,'copper',up='566555443',south='443333322')
            for x in (-4,4):
                b.box(x,5,z,1,5,1,'copper',south='4 3 3 3 2',east='3 3 2 2 1')
        b.box(0,5,3.5,5,5,2,'iron',up='55443 44332',east='33 32 22 22 11')
        b.box(0,5,5.5,5,5,2,'black',up='54443 44332',east='43 32 22 22 11',
              south=('54443 3khk2 3rpr2 2ksk1 21110',lens))
        return 7.5, 6.5

    if v == 2:
        # Two fork cheeks carry a red optical tube on coaxial silver pins.
        for sign in (-1,1):
            b.box(5*sign,4,0,3,1,7,'iron',up='554 443 333 332 332 433 332',south='322')
            b.box(4.5*sign,5,0,2,6,3,'black',up='54 43 32',
                  south='43 33 33 32 32 21',east='333 222 222 222 222 111')
            b.box(3*sign,8,0,1,1,1,'steel')
            b.box(6*sign,7,0,1,3,3,'steel',up='6 5 4',east='554 212 332')
        b.box(0,6,-4,5,5,1,'iron',up='55433',east='4 3 2 2 1')
        b.box(0,6,0,5,5,7,SCARLET,up='''
            65544 55443 55443 54443 54443 54443 43332''',
              east='4444443 3333332 3322232 2222222 1111111')
        b.box(0,6,4,5,5,1,'steel',up='66543',south='55443 43332 33332 33332 32221')
        b.box(0,7,5.5,3,3,2,'black',up='543 432',east='33 22 11',
              south=('khk rpr ksk',lens))
        return 8.5, 6.5

    # Small, bare diode with a pressed flange and two bent leads. A dark
    # ceramic socket separates the leads from the metal can.
    for sign in (-1,1):
        b.box(4*sign,4,0,1,3,1,BRASS,up='6',south='5 4 3',east='3 2 1')
        b.box(3*sign,6,0,1,1,1,BRASS,up='5',south='3')
    b.box(0,5,-1,5,3,3,'black',up='55443 44433 33322',east='433 322 211')
    b.box(0,4,1,7,5,1,'steel',up='6665443',
          south='5554443 4433332 4333332 3333332 3332221',east='4 3 2 2 1')
    b.box(0,5,3,5,3,3,'steel',up='56543 55443 44332',east='433 322 211',
          south='54443 43332 32221')
    b.box(0,5,5,3,3,1,'iron',up='554',east='3 2 1',south=('khk rpr ksk',lens))
    return 6.5, 5.5
