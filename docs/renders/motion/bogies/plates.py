"""Typeset the unscaled renderer output into comparison plates."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from functools import lru_cache

HERE=Path(__file__).resolve().parent
OUT=Path('display/build/bogies')
BG='#202d40'
WHITE='#f4f7fe'
DIM='#b5c6de'
ICE='#82c4fc'
SUN='#ffb369'
LINE='#40536a'

@lru_cache(None)
def font(size,bold):
    return ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial'+(' Bold' if bold else '')+'.ttf',size)

class Sheet:
    def __init__(self,w,h):
        self.pic=Image.new('RGB',(w,h),BG)
        self.g=ImageDraw.Draw(self.pic)
        self.w=w
    def label(self,x,y,s,n,color=WHITE,bold=False,anchor='lm'):
        self.g.text((x,y),s,font=font(n,bold),anchor=anchor,fill=color)
    def line(self,y):
        self.g.line((46,y,self.w-46,y),LINE,2)
    def mount(self,key,x,y,w,h):
        im=Image.open(OUT/(key+'.png'))
        assert im.width<w and im.height<h,(key,im.size,w,h)
        self.pic.paste(im,(round(x-im.width/2),round(y-im.height/2)))
    def save(self,name):
        self.pic.save(HERE/(name+'.png'),optimize=True)

def plate(power):
    s=Sheet(2020,1580)
    ink=SUN if power else ICE
    s.label(50,70,'Powered bogies' if power else 'Passive bogies',56,WHITE,True)
    s.label(1970,70,'M1   /   M2      •      Reversible drive' if power else 'Free rolling      •      No electrical contacts',32,ink,True,'rm')
    s.line(131)
    for x,n in zip([380,888,1562],[2,4,6]):
        s.label(x,186,str(n)+' wheels',35,WHITE,True,'mm')
    for i,(code,size,diam,top,h) in enumerate([('s','Small',16,230,392),('m','Medium',24,622,444),('l','Large',32,1066,496)]):
        s.line(top)
        y=top+h//2
        s.label(48,y-20,size,33,ink,True)
        s.label(48,y+25,f'Ø {diam} px',28,DIM)
        for x,n,w in [(380,2,345),(888,4,580),(1562,6,805)]:
            name=f'bg_{n}{code}_'+('drive' if power else 'free')
            s.mount(name+'_6',x,y,w,h-8)
    s.save('powered' if power else 'passive')

def installation():
    s=Sheet(2140,1670)
    s.label(54,74,'Bogie power connections',54,WHITE,True)
    s.label(2086,72,'4 wheels   /   Medium',32,DIM,True,'rm')
    s.line(135)
    s.label(54,194,'01    Two metal studs',36,WHITE,True)
    s.label(1122,194,'02    Flexible jumper leads',36,WHITE,True)
    s.mount('bg_4m_drive_13',531,605.5,1000,780)
    s.mount('clipped_13',1599,605.5,1000,780)
    # Projected locations in the unscaled four-wheel view.
    for label,color,start,points in [
        ('M1','#84e4bb',(70,350),[(102,379),(147,379),(207,430)]),
        ('M2','#ff9c87',(927,366),[(950,399),(950,470),(850,612)])]:
        s.g.line(points,BG,width=10)
        s.g.line(points,color,width=4)
        s.label(*start,label,35,color,True)
    s.line(1014)
    s.label(54,1112,'03    Under the deck',36,WHITE,True)
    s.label(54,1200,'The clips turn with the wheel frame.',36)
    s.label(54,1256,'Leave slack around the board edge.',36)
    s.label(54,1370,'M1',33,'#84e4bb',True)
    s.label(149,1370,'Green jumper',33,DIM)
    s.label(54,1426,'M2',33,'#ff9c87',True)
    s.label(149,1426,'Red jumper',33,DIM)
    s.label(54,1548,'Swap the leads to reverse direction.',32,DIM)
    s.mount('fitted_12',1530,1336,1080,600)
    s.save('drive')

if __name__=='__main__':
    plate(False)
    plate(True)
    installation()
