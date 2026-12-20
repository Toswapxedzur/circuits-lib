"""Four open rectangular dials with a sparse printed scale."""
from face import stamp,pointer

NAMES=['Ivory','Split dial','Porcelain','Night dial']
STOPS=[8,9,7,8]
PANE='45687762 6B90AD45 98BBDD25 C4EBFF0B D8F1FD12 E1F5FF26 F3FCFF55'
INK={'p':'FFF2D6','t':'293244','s':'F2E5CA','w':'FFFEF4'}
DARK={'p':'1A2738','t':'D3E0EE','s':'203146','w':'2C4053'}


def case(b,kind,frame,rows,h,inks=INK,letter='192737',glass=True):
    face=stamp(rows,kind,inks,letter)
    w,d=len(face[0][0]),len(face[0])
    # The window fits inside a one-unit lip. All four rails meet without overlapping.
    b.box(0,4,0,w,h,d,frame,up=face)
    y=4+h
    for sign in (-1,1):
        b.box(sign*(w+1)/2,4,0,1,h+1,d,frame)
        b.box(0,4,sign*(d+1)/2,w+2,h+1,1,frame,
              south=['4'*(w//2)+'3'*(w+2-w//2)]+['3'*(w-1)+'222']*(h-1)+['2'*w+'11'])
    if glass:
        b.box(0,y+1,0,w,0,d,PANE,up=['5'*(w//3)+'4'*(w-w//3)]+['4'+'3'*(w-1)]*(d-2)+['3'*w])
    return y


def draw(b,v,kind):
    if v==0:
        y=case(b,kind,'black','''
            wwwwwpppppppppp
            ppppppptppppppp
            pppptpptpptpppp
            pptppppppppptpp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            ppppp@ppppppppp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            sssssssssssssss
        ''',2)
        pointer(b,kind,0,y+.5,-.5,4,20)
        b.box(0,y+.75,-.5,1,0,1,'black',up='1')
    elif v==1:
        y=case(b,kind,'white','''
            wwwwwwwwwwwwwwwww
            wwwwwwwwwwwtwwwww
            wwwwwwwwwtwtwtwww
            w@wwwwwtwwwwwwwtw
            wwwwwwwwwwwwwwwww
            wwwwwwwwwwwwwwwww
            wwwwwwwwwwwwwwwww
            wwwwwwwwwwwwwwwww
            wwwwwwwwwwwwwwwww
            wwwwwwwwwwwwwwwww
            sssssssssssssssss
        ''',3,dict(INK,s='E2E8F0',w='F2F6FC'))
        pointer(b,kind,3,y+.5,3,5,20)
        b.box(3,y+.75,3,3,0,1,'iron',up='232')
    elif v==2:
        y=case(b,kind,'teal','''
            wwwwwwwwwwwww
            wwww@wwwwwwww
            wwwwwwwwwwwww
            wwwwwwwwwwwww
            wwwwwwwwwwwww
            wwwwwwwwwwwww
            wwwwwwwwwwwww
            wwwwwwwwwwwww
            wwwwwwwwwwwww
            wwwwwwwwwwwww
            wwwwwwwwwwwww
            wtwwwwwwwwwtw
            wwwtwwwwwtwww
            wwwwwwtwwwwww
            wwwwwwwwwwwww
        ''',2,glass=False)
        pointer(b,kind,0,y+.5,0,5,159)
        b.box(0,y+.75,0,3,0,1,'iron',up='323')
    else:
        y=case(b,kind,'iron','''
            wwwwwssssssssss
            ppppptptptppppp
            ppptppptppptppp
            ptppppppppppptp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            p@ppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            ppppppppppppppp
            sssssssssssssss
        ''',3,DARK,'F6F9FF')
        pointer(b,kind,0,y+.5,2,7,20)
        b.box(0,y+.75,2,1,0,1,'steel',up='5')
