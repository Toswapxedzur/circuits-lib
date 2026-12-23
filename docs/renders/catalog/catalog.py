"""Browse the committed design plates by function. No intermediate model builds needed."""
from pathlib import Path
from functools import lru_cache
from subprocess import run
import os, re
import numpy as np
from reportlab import rl_config
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from pypdf import PdfReader

OUT = Path(__file__).resolve().parent
ROOT = OUT.parent
PARTS = {}
rl_config.useA85 = 0
for family,file in [('Book','Vera.ttf'),('Strong','VeraBd.ttf')]:
    pdfmetrics.registerFont(TTFont(family,file))

@lru_cache(maxsize=3)
def pixels(path):
    src = ImageReader(str(path))
    w,h = src.getSize()
    return np.frombuffer(src.getRGBData(),dtype='uint8').reshape(h,w,3)

def item(key, label, path, x,y,w,h, scale=1):
    """Locate ink inside the original cell for PDF placement. Keep each PNG intact."""
    path = ROOT/(path+'.png')
    a = pixels(path)
    l,t,r,b = (round(i*scale) for i in (x,y,x+w,y+h))
    bg = [int(v) for v in a[0,0]]
    visible = (a[t:b,l:r]!=bg).any(2)
    xs,ys = [np.flatnonzero(visible.any(d)) for d in (0,1)]
    assert len(xs) and len(ys) and key not in PARTS, key
    if xs[0]==0 or ys[0]==0 or xs[-1]>=r-l-1 or ys[-1]>=b-t-1:
        raise ValueError(f'Check {key} {label} against the cell boundaries')
    PARTS[key]=(label,path,l+xs[0],t+ys[0],xs[-1]-xs[0]+1,ys[-1]-ys[0]+1,
                [v for c in bg for v in (c,c)])

series = [
 'Solar panel|Battery holder|Loose cell|Hand generator|DC motor|Motor rotor|Low-speed motor|Fan',
 'Speaker|Microphone|Piezo sounder|FM radio|Recording circuit|Music circuit|Alarm circuit|Space sounds',
 'Lamp off|Lamp on|LED off|LED on|RGB LED|Spotlight|Tilting laser|Digit display',
 'Slide switch|Push button|Vibration switch|Tilt switch|Reed switch|Touch pad|Photoresistor|IR receiver',
 'Resistor|Diode|Photodiode|NPN transistor|PNP transistor|IC|Power amplifier|Stud and socket',
 'Slide resistor|T resistor|Rotary resistor|0.02 µF|0.1 µF|Small capacitor|Medium capacitor|Large capacitor',
 'Voltmeter|Ammeter|Maze probe|One-snap wire|Jumper leads|Audio cable|Metal wire|Fibre coil',
 'Fibre tree|Tree holder|Light guide|Fibre sleeves|Metal hooks|Permanent magnet|Battery cover|Fluorescent rotor']
for i,name in enumerate('|'.join(series).split('|')):
    item('s'+str(i),name,'6688/picks/series',32+i%8*440,136+i//8*340,440,271)
for i,name in enumerate(('Knife switch|Limit switch|Rocker switch|Rotary selector|Coin cell|Barrel jack|'
                         'Inductor|Variable capacitor|Bridge rectifier|Quartz crystal|Optical interrupter|'
                         'PIR sensor|Ultrasonic sensor|Water sensor|Servo B|Servo F|Water pump|Winch|'
                         'Oscilloscope|Signal generator|Pulse counter|Compass').split('|')):
    item('e'+str(i+1),name,'expansion/selected',36+474*(i%4+(i>=20)),117+374*(i//4),474,325)
for path,keys in [
    ('power/selected','transformer fuse breaker'),('magnetics/trio','relay electromagnet solenoid'),
    ('crossing/selected','traffic_light barrier bell')]:
    for i,k in enumerate(keys.split()):
        item(k,k.replace('_',' ').capitalize(),path,i*750,108,750,540)
for i,k in enumerate('Light colour|Optical distance|Wind speed|Air pressure|Compact servo|Heavy servo'.split('|')):
    item('f'+str(i),k,'motion/field/selected',560*(i%3),100+495*(i//3),560,431)
for i in range(6):
    item('w'+str(i+2),str(i+2)+' snaps','wires',880*(i%2),[0,250,525][i//2],880,[190,225,277][i//2])
for path,names,edges,y,h in [
 ('frame','Pillar|Board foot|Elbow|Fixed tee|Swivel tee',[0,300,778,1093,1403,1750],4,392),
 ('shaft','Coupling|Flywheel|Disc brake',[0,512,1024,1536],85,414),
 ('steering','Steering wheel|Steering arm|Steering knuckle',[0,500,1000,1500],85,414),
 ('kart','Seat|Front bumper|Rear mount',[0,500,1500,2000],85,380),
 ('railway','Straight track|Track stand',[0,890,1780],120,750)]:
    for i,n in enumerate(names.split('|')):
        item(path+str(i),n,'motion/'+path+'/selected',edges[i],y,edges[i+1]-edges[i],h)
for k,n,i,step in [('road','Road wheel',1,452),('rail','Train wheel',0,486),
                   ('axle','Square shaft',0,392),('bearing','Bearing',2,454),('hub','Wheel hub',7,398)]:
    item(k,n,'motion/octagon/'+k,19+i%4*451,100+i//4*step,450,206 if k=='axle' else step-66)
for k,n,x,y,w,h in [('crank','Crank arm',0,558,500,389),('rod','Connecting rod',0,109,1000,254),
                    ('slide','Linear slide',500,581,500,409)]:
    item(k,n,'motion/linkage/'+k,x,y,w,h)
item('gear','Spur gear','motion/transmission/selected-gears',630,110,410,648)
item('pulley','Pulley','motion/transmission/selected-belts',680,110,392,492)
item('belt','Flat belt','motion/transmission/selected-belts',660,773,435,299)
for group in ['mechanics','automation','fleet']:
    source = ROOT/'motion'/group/'README.md'
    entries = re.findall(r'^\| (\d\d) \[([^]]+)\].*?\| ([A-H]) ·',source.read_text(),re.M)
    assert len(entries)==(40 if group=='fleet' else 20)
    for num,name,letter in entries:
        n=int(num)
        code=str(n)
        if n<=20:
            row,col=(n-1)%8,ord(letter)-65
            item(code,name,'motion/mechanics/batch-'+str((n-1)//8+1),
                 448+col*308,252+row*264,296,256)
        else:
            page,base=(1,21) if n<41 else (2,41) if n<57 else (3,57)
            path='motion/fleet/selected-'+str(page)
            ratio=len(pixels(ROOT/(path+'.png'))[0])/1248
            item(code,name,path,26+304*((n-base)%4),96+235*((n-base)//4),284,161,ratio)
        PARTS[code]+=(num+letter,)


# The prefix selects a source collection. Bare numbers follow motion studies 01–80.
sections = [
 ('Power and protection','s3',[
    ('Generation and storage','s0 s3 s1 s2'),('Cells and charging','e5 s62 76 75'),
    ('Conversion and supply','e6 transformer e9'),('Protection and switching','fuse breaker relay')]),
 ('Electronics and controls','s42',[
    ('Passive parts','s32 s33 e7 e10'),('Semiconductors and amplification','s35 s36 s37 s38'),
    ('Variable resistance','s40 s41 s42'),('Capacitors','s45 s46 s47'),
    ('Film and variable capacitors','s43 s44 e8'),('Manual switches','s24 s25 e1 e3 e4')]),
 ('Wiring and instruments','s48',[
    ('Snap connections','s39 s51 w2 w3'),('Longer wire strips','w4 w5 w6 w7'),
    ('Flexible leads','s52 s53 s54 s50'),('Readouts','s48 s49 s23 e19'),
    ('Test and navigation','e20 e21 e22')]),
 ('Light and sound','s21',[
    ('Two power states','s16 s17 s18 s19'),('Light sources','s20 s21 s22'),
    ('Light guides','s56 s57 s58'),('Audio devices','s8 s9 s10 s11'),
    ('Sound modules','s12 s13 s14 s15')]),
 ('Sensors and feedback','f2',[
    ('Contact and movement','s29 s26 s27 s28'),('Position, movement and water','e2 e12 e14'),
    ('Optical inputs','s30 s34 s31 e11'),('Colour and range','f0 f1 e13 33'),
    ('Environment','f2 f3 78 79'),('Vehicle feedback','32 34 35 36')]),
 ('Motors and actuation','electromagnet',[
    ('Motor drive','s4 s6 16 18'),('Fans and rotors','s5 s7 s63'),
    ('Servos  ·  Current and earlier designs','f4 f5 e15 e16'),('Magnetism','s61 electromagnet solenoid'),
    ('Driven mechanisms','e17 e18 39'),('Programmable control','73 74 31')]),
 ('Structure and rotation','frame4',[
    ('Frame members','frame0 frame1 frame2 frame3'),('Joints','frame4 15 12 13'),
    ('Rotating supports','axle bearing hub 14'),('Drive hardware','shaft0 shaft1 shaft2 5'),
    ('Angle and speed','1 2 4 6')]),
 ('Transmission and steering','gear',[
    ('Power transfer','gear pulley belt'),('Toothed drives','3 7 8'),
    ('Linear motion','crank rod slide'),('Steering','steering0 steering1 steering2'),
    ('Suspension','9 10 11')]),
 ('Road and rail','rail',[
    ('Road drive','road 17 29 30'),('Vehicle hardware','kart1 kart2 52 56'),
    ('Rail hardware','rail 21 22 23'),('Track geometry','railway0 railway1 41 44'),
    ('Junctions and structures','42 43 47 48')]),
 ('Railway operations','25',[
    ('Current collection','45 24 46 26'),('Routing and detection','27 28 80 25'),
    ('Level crossing','traffic_light barrier bell'),('Rolling stock','49 50 51')]),
 ('Lifting and handling','53',[
    ('Lifting gear','s60 38 37 40'),('Forklift and freight','53 54 55 77')]),
 ('Aircraft','65',[
    ('Airframe','63 57 58 59'),('Flight surfaces and fittings','60 61 62 64'),
    ('Rotorcraft','65 66 67 68'),('Landing and power','69 70 71 72')]),
]


# Supplementary plates, in reading order. Each row contains one or two sources.
plates = [
 ('Glass and lens sizes','Glass F doubles as a mirror. Tube H has a depth of 1.5 times the glass width.',
    ['square/panel-sizes','square/sizes']),
 ('Lens power and positioning','The mark shows power. A single axis needs three contacts and two axes need four.',
    ['square/power','square/settings','square/bases']),
 ('Optical fibre','Clear cable C replaces the original coil. Its removable tip can carry a collimator.',
    ['fibre/clear-widths','fibre/clear-devices']),
 ('Boards and supports','Clouded plastic A in blue and translucent finishes. The lower views show parts spanning a join.',
    ['baseboard/cloud','motion/frame/span motion/octagon/fit']),
 ('Mounts and symbols','The upper chart gives the proposed colour key. Earlier drawings keep their original colours.',
    ['motion/mounts','base/colours/boards symbols']),
 ('Drive sizes','Gears use tooth count. Pulleys use drum diameter. Flat belts come in two-pixel length steps.',
    ['motion/transmission/selected-gears','motion/transmission/selected-belts']),
 ('Working assemblies','The steering and linkage show a single pose. The four vehicle studies illustrate static fit.',
    ['motion/linkage/assembly motion/steering/assembly','motion/fleet/examples']),
 ('Player skins','D4 proportions with all eight outfits, shown from the front corner and behind.',
    ['player/skins/lineup','player/skins/back']),
 ('Sky and weather','The same board in daylight, at sunset, in mist, at night, in rain and in snow.',
    ['ground/horizon ground/sunset','ground/mist ground/night','ground/rain ground/snow']),
 ('Ground and horizon','The mountains surround the board. The ground carries a translucent, continuous texture.',
    ['ground/orbit','ground/ground ground/detail','ground/panorama']),
 ('Open optical studies','Prisms, beam splitters, filters, masks and projection screens have no final pick.',
    ['optics/accessories']),
 ('Earlier electronics','USB is open. The 9 V battery, conveyor and thermistor are deferred. Earlier display studies appear below.',
    ['expansion/overview sensors/simple/thermo','instruments/small-digit instruments/bars']),
 ('Earlier kit accessories','The chassis, projector, dome, clear rod, stand pieces and storage case stayed outside the selection.',
    ['6688/motion 6688/projection','6688/supports 6688/pairings']),
]
archive = ['kart0','19','20','s55','s59']
allkeys = [k for _,_,groups in sections for _,keys in groups for k in keys.split()]+archive
assert len(allkeys)==len(set(allkeys)) and set(allkeys)==set(PARTS)
assert {str(n) for n in range(1,81)} <= PARTS.keys()
W,H=900,1120
INK,SUB,MINT,GOLD,BG,RULE='#F6FAFF','#CAD8E9','#83E8D2','#FFBE67','#303C50','#506078'
titles=['Design index']+[s[0] for s in sections]+[s[0] for s in plates]+['Retired and optional studies']
pdf=OUT/'CircuitsLib.pdf'
book=Canvas(str(pdf),pagesize=(W,H),pageCompression=1,invariant=1)
book.setTitle('CircuitsLib   /   Illustrated design index')
book.setAuthor('CircuitsLib Design')

def text(x,y,label,size,colour=INK,align='left',width=820,font='Strong'):
    size = min(size,width/pdfmetrics.stringWidth(label,font,1))
    book.setFont(font,size)
    book.setFillColor(colour)
    {'center':book.drawCentredString,'left':book.drawString,'right':book.drawRightString}[align](x,H-y,label)

def rule(y,x=36,w=828):
    book.setStrokeColor(RULE)
    book.setLineWidth(.8)
    book.line(x,H-y,x+w,H-y)

def link(n,x,y,w,h):
    book.linkRect('Go to '+titles[n],'p'+str(n),(x,H-y-h,x+w,H-y),thickness=0)

def start(n,note):
    book.setFillColor(BG)
    book.rect(0,0,W,H,fill=1,stroke=0)
    key='p'+str(n)
    book.bookmarkPage(key)
    book.addOutlineEntry(titles[n],key)
    text(36,42,'CIRCUITSLIB     /     DESIGN LIBRARY',15,MINT)
    if n:
        text(864,42,'BACK TO INDEX',15,MINT,'right')
        link(0,672,13,204,44)
    text(36,93,('' if not n else f'{n:02}   ')+titles[n],36)
    text(36,125,note,17,SUB,font='Book')
    rule(1063)
    if n>0:
        text(36,1095,'Previous',16,SUB)
        link(n-1,25,1066,145,50)
    text(450,1095,f'{n+1}   /   {len(titles)}',15,SUB,'center')
    if n+1<len(titles):
        text(864,1095,'Next',16,MINT,'right')
        link(n+1,720,1066,155,50)

class PlateCell(ImageReader):
    """Embed only the original pixels visible in one PDF viewport."""
    mode = 'RGB'
    _dataA = None

    def __init__(self, path, x, y, w, h):
        self.size = (int(w),int(h))
        self.data = pixels(path)[y:y+h,x:x+w].tobytes()

    def getSize(self):
        return self.size

    def getRGBData(self):
        return self.data

    def jpeg_fh(self):
        return None

def figure(k,x,y,w,h):
    _,path,l,t,cw,ch,mask,*_=PARTS[k]
    scale = min(w/cw,h/ch)
    x+=(w-cw*scale)/2
    y+=(h-ch*scale)/2
    book.drawImage(PlateCell(path,l,t,cw,ch),x,H-y-ch*scale,cw*scale,ch*scale,mask=mask)

def row(title,keys,top,step):
    keys=keys.split()
    rule(top)
    text(36,top+22,title,15,MINT)
    cell=828/len(keys)
    for col,k in enumerate(keys):
        label=PARTS[k][0]
        x=36+(col+.5)*cell
        figure(k,x-cell*.43,top+32,cell*.86,min(170,step-73))
        code=PARTS[k][-1] if k.isdigit() else ''
        if code:
            colour=GOLD if int(k)>20 else SUB
            units=pdfmetrics.stringWidth(label,'Strong',1)+pdfmetrics.stringWidth(code,'Strong',.85)
            size=min(17,(cell-26)/units)
            left=x-(units*size+9)/2
            text(left,top+step-16,code,size*.85,colour)
            text(left+pdfmetrics.stringWidth(code,'Strong',size*.85)+9,top+step-16,label,size)
        else:
            text(x,top+step-16,label,17,INK,'center',cell-18)

def plate(sources,top,bottom):
    rows=[s.split() for s in sources]
    def shape(src):
        return ImageReader(str(ROOT/(src+'.png'))).getSize()
    def ideal(r):
        return max((838/len(r)-10)*h/w for w,h in map(shape,r))
    heights=[ideal(r) for r in rows]
    scale=(bottom-top-(len(rows)-1)*15)/sum(heights)
    for r,ht in zip(rows,heights):
        cell=838/len(r)
        for col,src in enumerate(r):
            w,h=shape(src)
            ratio=min((cell-10)/w,ht*scale/h)
            book.drawImage(str(ROOT/(src+'.png')),31+cell*(col+.5)-w*ratio/2,
                           H-top-(ht*scale+h*ratio)/2,w*ratio,h*ratio)
        top+=ht*scale+15

start(0,'Choose a section. Grey motion IDs mark proposals or retired parts. Gold IDs mark designer picks.')
for j,(title,k,_) in enumerate(sections):
    x,y = 36+j%3*276,151+j//3*151
    if not j%3: rule(y)
    figure(k,x+26,y+12,224,95)
    text(x+138,y+133,f'{j+1:02}   '+title,16,INK,'center',265)
    link(j+1,x,y,276,151)
rule(755)
text(36,785,'SIZES, MATERIALS AND SUPPORTING STUDIES',15,MINT)
for n,title in enumerate(titles[13:],13):
    x,y=36+(n-13)//7*418,817+(n-13)%7*32
    text(x,y,f'{n:02}',16,GOLD)
    text(x+39,y,title,17)
    link(n,x,y-23,410,31)
book.showPage()

notes = [
 'The two-row generator has a clear cover. The transformer uses unequal windings.',
 'Both transistor types share the B package. The T resistor combines a B base with the A slider.',
 'Wire strips span one to seven snaps. Both meters keep the pointer fixed as the scale moves.',
 'Lamp B and LED A each appear twice to show the off and on states.',
 'The wind rotor measures speed. The vane shows direction. The rain gauge measures rainfall.',
 'The orange pair shows the current compact and heavy servos. The earlier pair has white bases.',
 'Blue mounts support the frame. Orange mounts carry motion. Numbered parts here are provisional.',
 'The crank, rod and slide work together. Numbered parts here are provisional.',
 'The track uses rectangular concrete ties. The bumper and rear mount are kart proposals.',
 'The upper rows handle power and routing. The lower rows cover crossings and freight.',
 'The forks slide under the pallet. The gripper holds a load between its jaws. The hook lifts it from above.',
 'Exploratory aircraft designs for a fixed-wing trainer and a helicopter with a separate tail rotor.']
for n,(title,_,groups) in enumerate(sections,1):
    start(n,notes[n-1])
    step = min(220,905/len(groups))
    for j,(heading,keys) in enumerate(groups):
        row(heading,keys,149+j*step,step)
    if n==11:
        rule(600)
        text(36,632,'Pallet pickup',18,MINT)
        item('pickup','Pallet pickup','motion/fleet/examples',733,120,640,373,
             len(pixels(ROOT/'motion/fleet/examples.png')[0])/1420)
        figure('pickup',60,651,780,340)
        text(450,1030,'53A   /   54F   /   55A',17,GOLD,'center')
    book.showPage()
for n,(_,note,images) in enumerate(plates,13):
    start(n,note)
    plate(images,150,1048)
    book.showPage()
start(len(titles)-1,'The autonomous vehicles use programmed drive commands. Fibre C replaces the old coil and sleeves.')
row('Optional kart seat and retired driver pedals','kart0 19 20',152,217)
row('Original optical accessories','s55 s59',375,219)
rule(603)
text(36,634,'Earlier servo stands and passive lenses',16,MINT)
plate(['stands/swaps optics/lenses'],664,1041)
book.showPage()
book.save()
reader=PdfReader(pdf)
assert len(reader.pages)==len(reader.outline)==len(titles)
ids=[pg.indirect_reference.idnum for pg in reader.pages]
for n,page in enumerate(reader.pages):
    assert titles[n] in page.extract_text()
    targets=[ids.index(ref.get_object()['/Dest'][0].idnum) for ref in page['/Annots']]
    expected=[1]+list(range(1,len(ids))) if n==0 else [0,n-1]+([n+1] if n+1<len(ids) else [])
    assert targets==expected
print('Checked',len(titles),'pages and navigation')
run([os.environ.get('PDFTOPPM','pdftoppm'),'-scale-to','1440','-png',str(pdf),str(OUT/'page')],check=True)


# Keep access to every original angle, candidate, animation and model alongside the overview.
folders = {
 'Circuits and kit parts': [
   ('.','Baseline renders'),('diode','Diode textures'),('base','BC3b development'),
   ('base/colours','Blank strips and face nets'),('collection','Material comparisons'),
   ('selection','Circuit selections and lighting'),('6688','6688 kit studies'),
   ('6688/picks','6688 revisions'),('sensors','Sensor studies'),('sensors/simple','Simplified sensors'),
   ('instruments','Instruments and display studies'),('instruments/dials','Moving scales'),
   ('crank-laser','Generator and laser'),('magnetics','Magnetic devices'),
   ('power','Power protection'),('crossing','Level crossing'),('expansion','Expansion 01–24')],
 'Optics and boards': [
   ('optics','Optical studies 25–32'),('stands','Earlier servo stands'),('square','Square glass and lenses'),
   ('fibre','Optical cable and adapters'),('baseboard','Joinable baseboards')],
 'Mechanics and transport': [
   ('motion','Colour key and early wheels'),('motion/octagon','Wheels and shafts'),
   ('motion/frame','Structural mounts'),('motion/railway','Tracks and supports'),
   ('motion/field','Environmental sensors and servos'),('motion/transmission','Gears, pulleys and belts'),
   ('motion/shaft','Shaft hardware'),('motion/linkage','Linkage'),('motion/steering','Steering'),
   ('motion/kart','Kart'),('motion/mechanics','Mechanics 01–20'),
   ('motion/automation','Automation 21–40'),('motion/fleet','Fleet 41–80')],
 'Environment and character': [
   ('ground','Bay and weather'),('player','Player proportions'),('player/skins','Eight D4 skins')]
}
files = {p.relative_to(ROOT) for p in ROOT.rglob('*') if p.is_file() and OUT not in p.parents
         and p.suffix in {'.gif','.png','.pdf','.glb','.zip'}}
lines=['# CircuitsLib design catalog','',
       '[Browse by function](CircuitsLib.pdf) · [Illustrated index](page-01.png)','',
       'The catalog groups existing drawings by use. Scale varies to make small parts readable. '
       'The part numbers refer to the motion series. Grey numbers 01–18 mark provisional recommendations. '
       'Pedals 19–20 are archived. Gold numbers 21–80 are designer selections made at the owner’s request. '
       'The bumper and rear mount are kart proposals. The seat is optional. Aircraft are exploratory. '
       'Design choices do not establish game availability or authorize integration.','',
       '## Sheets','', '| Section | Contents |','| --- | --- |']
for n,title in enumerate(titles[1:],1):
    if n<=len(sections):
        desc=' · '.join(PARTS[k][0] for _,keys in sections[n-1][2] for k in keys.split())
    elif n<len(titles)-1:
        desc=plates[n-13][1]
    else:
        desc='Kart seat, pedals, earlier fibre, earlier optical mounts and lenses.'
    lines.append(f'| [{n:02} {title}](page-{n+1:02}.png) | {desc} |')
lines.extend(['','## Original files','',
              f'These {len(files)} files include alternatives, retired versions, comparisons, animations, '
              'models and texture maps. Select a family name for its design notes where available. '
              'The comparison books retain the original choices and numbering.'])
for heading,groups in folders.items():
    lines.extend(['','### '+heading,'','| Family | Artwork and comparisons |','| --- | --- |'])
    for folder,title in groups:
        path=Path(folder)
        refs=sorted(f for f in files if f.parent==path)
        assert refs,folder
        files.difference_update(refs)
        if (ROOT/path/'README.md').exists():
            title=f'[{title}](../{path/"README.md"})'
        links=' · '.join(f'[{f.name}](../{f})' for f in refs)
        lines.append(f'| {title} | {links} |')
assert not files,files
lines.extend(['','## Regenerate','',
    'Run `python3 -B docs/renders/catalog/catalog.py` from the design checkout with NumPy, Pillow, '
    'ReportLab, pypdf and Poppler available. Set `PDFTOPPM` to the executable if it is outside PATH. '
    'The script reads the original plates, lays out the PDF, verifies inventory and links, '
    'and exports the PNG pages and this index.',''])
(OUT/'README.md').write_text('\n'.join(lines))
for target in re.findall(r'\]\(([^)]+)\)',(OUT/'README.md').read_text()):
    assert (OUT/target).is_file(),target
