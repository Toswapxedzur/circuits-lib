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
    s=Sheet(1860,1260)
    s.label(50,74,'Power through the swivel',54,WHITE,True)
    s.label(1810,72,'4 wheels   /   Medium',32,SUN,True,'rm')
    s.line(135)
    s.label(48,191,'01    Motor between the wheels',33,WHITE,True)
    s.label(48,240,'Near wheel removed to show the drive and bearing.',27,DIM)
    s.label(975,191,'02    Studs beside the board',33,WHITE,True)
    s.label(975,240,'The terminal strip stays aligned with the deck.',27,DIM)
    s.mount('section_13',470,606,910,664)
    s.mount('fitted_10',1389,606,932,664)
    s.line(976)
    s.label(48,1036,'Direct drive',32,SUN,True)
    s.label(48,1091,'Connect the supply across M1 and M2.',30)
    s.label(48,1135,'Reverse polarity to reverse travel.',30,DIM)
    s.label(975,1036,'Programmed drive',32,SUN,True)
    s.label(975,1091,'Connect driver 31 outputs M1 and M2 to the bogie.',30)
    s.label(975,1135,'Send the speed and direction command to the driver.',30,DIM)
    s.save('drive')

if __name__=='__main__':
    plate(False)
    plate(True)
    installation()
