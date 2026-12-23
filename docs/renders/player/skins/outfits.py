"""D4 artwork. Each letter in a row paints exactly one model pixel."""
from dataclasses import dataclass
from PIL import Image

@dataclass(frozen=True)
class Look:
    key:str
    name:str
    skin:str
    hair:str
    shirt:str
    pants:str
    shoes:str
    accent:str
    fringe:str
    side:str
    nape:str
    front:str
    sleeves:str

# Hair profiles run left to right on the face, front to back on the side.
# A zero in a hair profile denotes a full ten-pixel lock.
styles=[
 Look('A','Pine jacket','E7AD7B','493534','39836F','3F5066','976047','F0B44C',
      '6433432245','5555556678','8878887878',
      'ggssssgg gggwwggg ggGwwGgg gggawggg gggwwggg gggwwggg gGgwwgGg GggwwggG gggwwggg GGGWWGGG','ggggggggGss'),
 Look('B','Denim bib','A96445','39282A','EDB247','476B92','704334','FFD276',
      '7443443337','7666778899','8998899989',
      'gppssppg gppggppg gappppag gppppppg gpLLLLpg gpPPPPpg gpPPPPpg pppppppp PPPPPPPP pppppppp','gggGsssssss'),
 Look('C','Harbour stripe','F2BE99','934A31','F5E8D2','354860','F2EADC','D45B4E',
      '0533222340','0099990000','0099900099',
      'ggpsspgg gggppggg gggggggg aaaaaaaa aaaaaaaa gggggggg gggggggg aaaaaaaa aaaaaaaa gggggggg','gggaaggssss'),
 Look('D','Oatmeal knit','E3A579','D39A55','E9D4AD','526878','76523C','9A623F',
      '5322334345','5556666668','8766777887',
      'ggssssgg ggGssGgg gggGGggg gggggggg gggggggg gggggggg gggggggg gggggggg gggggggg GGGGGGGG','ggggggggGss'),
 Look('E','Clay overshirt','AB6A4C','30252A','AC3C36','444350','433338','F3EBD9',
      '4322222234','4444455566','6666666666',
      'ggssssgg gGgaagGg ggGaaGgg gggaaggg gggaaggG gGgaaggg gggaaggg gggaaggg gggaaggg GGgaagGG','ggggggGssss'),
 Look('F','Sage tee','F0B48A','292938','98BFA2','856252','EFE6D2','F6EBD5',
      '0432223340','0088990000','0000000000',
      'gggssggg gggGGggg gggggggg gggggggg gggggggg gggggggg gggggggg gggggggg PPPaaPPP pppppppp','gggGsssssss'),
 Look('G','Lake hoodie','C88860','513731','4F80AE','3A4554','BE673B','D77A38',
      '6444444446','6555666678','8787787878',
      'GGssssGG gGGssGGg ggGGGGgg ggWggWgg ggWggWgg gggggggg ggGGGGgg gGggggGg gggggggg GGGGGGGG','ggggggggGss'),
 Look('H','Rose pullover','F1C39E','774133','C76C71','50668C','F3E6CD','F9E6C5',
      '0544432330','0088990000','0000000000',
      'ggssssgg ggGggGgg gggGGggg aaggggaa gaaggaag ggaaaagg gggggggg gggggggg gggggggg GGGGGGGG','gggaggggGss')
]

def rgb(code):
    return tuple(bytes.fromhex(code))

def tint(c,target,amount):
    return tuple(round(v*(1-amount)+t*amount) for v,t in zip(c,rgb(target)))

def palette(s):
    pal=dict(zip('shgpoa',map(rgb,(s.skin,s.hair,s.shirt,s.pants,s.shoes,s.accent))))
    for key in 'shgpoa':
        pal[key.upper()]=tint(pal[key],'281C2A',.19 if key!='h' else .26)
    pal.update(l=tint(pal['h'],'FDD2A8',.15),j=tint(pal['h'],'FDD2A8',.075),
               m=tint(pal['s'],'761F2E',.44),c=tint(pal['s'],'DA6255',.34),
               e=rgb('241E29'),r=tint(pal['h'],'221722',.69),
               w=rgb('F9EED9'),W=rgb('E9DDC4'),L=tint(pal['p'],'D9E9FF',.29),
               f=tint(pal['g'],'FFF6DA',.12),t=tint(pal['s'],'FFD4A8',.14),
               k=tint(pal['p'],'141320',.085),z=tint(pal['a'],'673E34',.29),
               b=tint(pal['s'],'2F2028',.59),u=tint(pal['s'],'8D382D',.36))
    return pal

def face(s,side,box):
    key=s.key
    # Front, sides and nape all use connected ribbons of highlights.
    if side=='top':
        box(0,0,10,10,'a' if key=='G' else 'h')
        if key=='G':
            box(1,1,2,7,'A');box(7,1,2,7,'A')
        else:
            x=6 if key in 'AFH' else 2
            box(x,2,2,7,'j');box(x-1,3,1,3,'j')
            box(x+1,6,2,2,'l')
        return
    if side=='bottom':
        if key in 'CFH':box(0,0,10,4,'H')
        return
    profile={'front':s.fringe,'back':s.nape}.get(side,s.side)
    if side=='left':profile=profile[::-1]
    for x,ch in enumerate(profile):
        height=int(ch) or 10
        box(x,0,1,height,'h')
        box(x,height-1,1,1,'H')
        if height<10:box(x,height,1,1,'S')
    if side=='front':
        for x in (2,7):
            box(x,4,1,1,'s')
            box(x,5,1,1,'e');box(x,6,1,1,'r')
        box(4,8,2,1,'m')
        if key in 'BCFH':
            box(1,7,2,1,'c');box(7,7,2,1,'c')
        if key in 'ADG':
            box(1,7,1,1,'c');box(8,7,1,1,'c')
        if key=='D':
            box(2,7,1,1,'u');box(7,7,1,1,'u')
        if key=='E':
            box(0,6,1,2,'b');box(9,6,1,2,'b')
            box(0,8,3,1,'b');box(7,8,3,1,'b');box(0,9,10,1,'b')
            box(2,9,6,1,'h');box(4,8,2,1,'S')
        # Deliberate locks follow the parting. No scattered hair noise.
        bands={'A':[(1,3),(6,2)],'B':[(1,2),(5,2),(8,1)],'C':[(1,3),(7,2)],
               'D':[(4,4)],'E':[(2,2),(7,1)],'F':[(1,2),(6,3)],
               'H':[(1,3),(7,2)]}
        for x,length in bands.get(key,[]):
            box(x,1,length,1,'l')
            if profile[x]>'3':box(x,2,1,1,'j')
        if key=='B':
            box(1,2,2,1,'j');box(6,0,2,1,'j')
        if key=='F':box(8,3,2,1,'a')
        if key=='H':box(1,5,1,5,'s');box(8,5,1,5,'s')
    elif side=='back':
        for x,y,w,h in [(1,2,3,1),(3,3,2,1),(7,2,2,1)]:
            box(x,y,w,h,'j')
        if key in 'CFH':
            box(1,5,1,4,'H');box(5,7,2,3,'H');box(8,6,1,3,'j')
    else:
        flip=side=='left'
        def mark(x,y,w,h,c):box(10-x-w if flip else x,y,w,h,c)
        mark(1,1,4,1,'j');mark(3,2,3,1,'l');mark(7,1,2,1,'j')
        if key in 'CFH':
            mark(2,4,1,4,'H');mark(6,5,2,4,'j')
            if key=='F' and not flip:mark(0,3,2,1,'a')
        else:
            mark(0,7,4,3,'s');mark(2,6,2,2,'t');mark(3,7,1,1,'S')
            if key=='B':mark(5,4,3,2,'j')
            if key in 'AG':mark(6,3,2,2,'H')
            if key=='E':mark(0,6,1,4,'b');mark(1,8,3,2,'b')
    if key=='G':
        box(0,0,10,4,'a');box(0,3,10,1,'A')
        box(0,2,10,1,'z')
        if side=='front':box(7,2,2,2,'W')
        if side in ('left','right'):box(3,0,2,2,'A')

def shirt(s,side,box):
    key=s.key
    if side=='front':
        for y,row in enumerate(s.front.split()):
            for x,ch in enumerate(row):box(x,y,1,1,ch)
        if key=='E':box(5,4,2,2,'G');box(5,4,2,1,'f')
        if key=='D':box(0,4,8,1,'w');box(0,5,8,1,'f')
        if key in 'ADF':box(0,6,1,2,'f')
        if key=='F':box(5,3,2,2,'G');box(5,3,2,1,'a')
    elif side=='back':
        if key=='B':
            box(1,0,2,4,'p');box(5,0,2,4,'p')
            box(2,3,4,3,'p');box(1,5,6,2,'p')
        if key=='C':
            box(0,3,8,2,'a');box(0,7,8,2,'a')
        if key=='G':
            box(1,0,6,4,'G');box(2,4,4,1,'G');box(1,0,6,3,'f')
        if key=='E':box(0,2,8,1,'G')
        if key=='H':
            box(0,3,8,1,'a');box(1,4,6,1,'a')
        if key in 'AFDH':box(2,0,4,1,'G')
        if key in 'ADGH':box(0,9,8,1,'G')
        if key in 'FH':
            # Hair hangs over the back of the shirt, following the nape.
            for x,h in enumerate([4,6,7,6,5,5,6,4] if key=='F' else [1,2,2,3,2,1,2,1]):
                box(x,0,1,h,'j' if x in (1,5) else 'h')
                box(x,h-1,1,1,'H')
    elif side=='top':
        box(2,1,4,3,'S')
    elif side=='bottom':
        box(0,0,8,5,'P' if key in 'BF' else 'G')
    else:
        if key=='C':box(0,3,5,2,'a');box(0,7,5,2,'a')
        if key=='H':box(0,3,5,1,'a')
        if key in 'ADGH':box(0,9,5,1,'G')
    if side in ('left','right','back'):
        if key=='D':box(0,4,8,1,'w');box(0,5,8,1,'f')
        if key=='B':box(0,7,8,3,'p');box(0,8,8,1,'P')
        if key=='F':box(0,8,8,1,'P');box(0,9,8,1,'p')

def limb(s,i,side,box,w,h):
    arm=i in (2,4)
    outer=side==('right' if i in (2,3) else 'left')
    key=s.key
    if side in ('top','bottom'):
        box(0,0,w,h,('g' if arm else 'p') if side=='top' else ('S' if arm else 'O'))
        return
    if arm:
        for y,ch in enumerate(s.sleeves):box(0,y,w,1,ch)
        if side=='front':
            box(0,1,1,2,'f')
            box(0 if i==2 else 3,10,1,1,'S')
        if outer:
            box(3,0,2,2,'f')
            if key in 'ADG':box(1,6,2,1,'G')
        if key=='E':box(0,5,w,1,'f')
        if key=='D':box(0,4,w,1,'w');box(0,5,w,1,'f')
        return
    # Trousers, cuff, heel and flat sole.
    box(0,0,w,1,'k')
    if side=='front':
        box(0 if i==3 else 3,0,1,8,'k')
        box(0,6,2,1,'k')
    if outer:box(2,1,1,6,'k')
    if side=='back' and key in 'BCF':box(1,1,2,2,'P')
    if key in 'BF':box(0,7,w,1,'L')
    if key=='D':box(0,7,w,1,'P')
    box(0,8,w,2,'o');box(0,10,w,1,'O' if key in 'BDE' else 'W')
    if side=='front':box(1,8,2,1,'O')
    if side=='back' and key in 'CFG':box(1,8,2,1,'a' if key!='F' else 'g')
    if outer:box(0 if side=='right' else w-2,9,2,1,'O')

def paint(s,i,side,w,h):
    pal=palette(s)
    img=Image.new('RGB',(w,h),pal['sggpgp'[i]])
    def box(x,y,dx,dy,ch):
        img.paste(pal[ch],(x,y,min(w,x+dx),min(h,y+dy)))
    assert len(s.front.split())==10 and all(len(l)==8 for l in s.front.split())
    assert len(s.sleeves)==11
    if i==0:face(s,side,box)
    elif i==1:shirt(s,side,box)
    else:limb(s,i,side,box,w,h)
    return img
