"""Selection plates, option grids and editable choices for the fleet."""
from pathlib import Path
import os
from subprocess import run
from io import BytesIO
from reportlab import rl_config
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
from pypdf import PdfReader, PdfWriter

HERE=Path(__file__).resolve().parent
WORK=HERE.parents[3]/'display/build'
TITLES=('Rail routes','Freight and towing','Fixed-wing aircraft',
        'Rotorcraft and power','Control and sensing')
PICKS=('AACBGACB','ADACFADA','ABEA',
       'BAACHCHD','ABABAFAC','AAABFAED','CAABAABG','GADABHDD')
LETTERS='ABCDEFGH'
choice=dict(enumerate(''.join(PICKS),21))
rows={}
for directory,start,end in [('automation',21,41),('fleet',41,81)]:
    lines=(WORK/directory/'index.tsv').read_text().splitlines()
    lines=[r for r in lines if not r.startswith('fit')]
    assert len(lines)==end-start
    for n,line in enumerate(lines,start):
        num,key,name,_,_,_,_,*labels=line.split('\t')
        assert n==int(num) and len(labels)==8
        rows[n]=(directory,key,name,labels)
assert list(choice)==list(rows)

rl_config.useA85=0
pdfmetrics.registerFont(TTFont('VeraBold','VeraBd.ttf'))
BG='#303C50'
PAPER='#F3F7FF'
DIM='#C4D2E3'
GOLD='#FFBC63'
MINT='#79E6CB'
FILE=HERE/'fleet.pdf'
book=Canvas(str(FILE),pageCompression=1,invariant=1)
book.setTitle('CircuitsLib  /  Fleet selections and studies')
book.setAuthor('CircuitsLib Design')
sheets={}
forms={}


def start(key,title,width,height,level=0):
    book.setPageSize((width,height))
    book.bookmarkPage(key)
    book.addOutlineEntry(title,key,level)
    book.setFillColor(BG)
    book.rect(0,0,width,height,fill=1,stroke=0)
    if level==0:sheets[key]=book.getPageNumber()


def text(x,y,s,size=18,ink=PAPER,align='left',limit=None):
    if limit:size=min(size,limit/pdfmetrics.stringWidth(s,'VeraBold',1))
    book.setFont('VeraBold',size)
    book.setFillColor(ink)
    {'left':book.drawString,'center':book.drawCentredString,
     'right':book.drawRightString}[align](x,y,s)


def link(key,x,y,w,h):
    book.linkRect('',key,(x,y,x+w,y+h),relative=0,thickness=0)


def picture(n,i,x,y,width,height,scale=None):
    directory,key,_,_=rows[n]
    filename=str(WORK/directory/f'{key}_{i}.png')
    w,h=ImageReader(filename).getSize()
    factor=scale or min(width/w,height/h)
    w*=factor
    h*=factor
    assert w<=width+.1 and h<=height+.1
    book.drawImage(filename,x-w/2,y-h/2,w,h)


def plate(p,title,lo,hi):
    W,H=1248,108+(hi-lo)//4*235
    start(f'selected-{p}',title,W,H)
    text(36,H-60,f'{lo}–{hi-1}',30,GOLD)
    text(171,H-60,title,31)
    text(W-36,H-56,'CIRCUITSLIB    /    SELECTED',16,DIM,'right')
    for n in range(lo,hi):
        directory,key,name,labels=rows[n]
        i=LETTERS.index(choice[n])
        x=168+(n-lo)%4*304
        y=H-176-(n-lo)//4*235
        picture(n,i,x,y,254,156)
        text(x,y-105,name,21,PAPER,'center',280)
        text(x,y-131,f'{n}{choice[n]}   /   {labels[i]}',16,GOLD,'center',280)
        if n>=41:link(key,x-147,y-140,294,226)
    book.showPage()


def grid(batch):
    W,H=1472,1214
    title=TITLES[batch]
    start(f'batch-{batch+1}',title,W,H)
    first=41+8*batch
    text(30,H-55,f'{first}–{first+7}',31,GOLD)
    text(176,H-55,title,32)
    text(W-30,H-51,'CIRCUITSLIB    /    FLEET',16,DIM,'right')
    for i,label in enumerate(LETTERS):
        text(298+154*i,H-110,label,25,GOLD,'center')
    text(30,H-108,'SELECTED',15,DIM)
    for j in range(8):
        n=first+j
        directory,key,name,labels=rows[n]
        y=H-124-132*(j+.5)
        text(30,y+10,f'{n}   /   {choice[n]}',21,GOLD)
        text(30,y-18,name,19,limit=180)
        for i,label in enumerate(LETTERS):
            x=298+154*i
            picture(n,i,x,y,143,115,.296)
            if label==choice[n]:
                book.setFillColor(GOLD)
                book.roundRect(x-13,y-61,26,3,1.5,stroke=0,fill=1)
        link(key,15,y-66,W-30,132)
    book.showPage()


def detail(n,batch):
    directory,key,title,labels=rows[n]
    pick=choice[n]
    start(key,f'{n}  {title}',1120,640,1)
    text(32,590,str(n),32,GOLD)
    text(92,590,title,32)
    text(1088,593,f"Design pick    {pick}   /   {labels[LETTERS.index(pick)]}",19,GOLD,'right')
    field=f'{n}_{key}'
    forms[field]=(book.getPageNumber()-1,pick)
    for i,label in enumerate(LETTERS):
        x=152+272*(i%4)
        y=455-252*(i//4)
        picture(n,i,x,y,250,200,.52)
        book.acroForm.radio(name=field,tooltip=f'{title} {label}',value=label,
            selected=label==pick,x=x-107,y=y-129,size=19,fillColor=HexColor('#1D293D'),
            borderColor=HexColor('#B9C9DB'),textColor=HexColor(MINT),borderWidth=1.3,fieldFlags='radio')
        text(x-76,y-126,label,20,GOLD)
        text(x-48,y-126,labels[i],18,limit=164)
    text(34,24,'All eight rows',16,MINT)
    link(f'batch-{batch+1}',17,8,174,44)
    text(560,24,'Change a circle to save your own choice. The overview keeps the design pick.',
         14,DIM,'center')
    text(1086,24,'Selections',16,MINT,'right')
    link('selected-2' if n<57 else 'selected-3',947,8,160,44)
    book.showPage()


def assembled():
    start('examples','Four example builds',1420,1080)
    text(44,1015,'Four example builds',36)
    text(1376,1020,'CIRCUITSLIB    /    STATIC FIT STUDIES',16,DIM,'right')
    for n,(key,title,subtitle) in enumerate((
        ('freight','Container wagon','21A   47H   49A   51A'),
        ('lift','Pallet pickup','53A   54F   55A'),
        ('trainer','Fixed-wing trainer','57A   58A   59A   60B   61F   62A   63E'),
        ('heli','Rotorcraft frame','65C   66A   67A   68B   69A'))):
        f=str(WORK/'fleet'/f'{key}_0.png')
        w,h=ImageReader(f).getSize()
        factor=min(618/w,359/h)
        x=358+(n%2)*704
        y=775-(n//2)*472
        book.drawImage(f,x-factor*w/2,y-factor*h/2,factor*w,factor*h)
        text(x,y-210,title,23,PAPER,'center')
        text(x,y-241,subtitle,17,GOLD,'center')
        link('selected-2' if n<2 else 'selected-3',x-330,y-250,660,455)
    book.showPage()


assembled()
plate(1,'Rail, vehicles and handling',21,41)
plate(2,'Rail routes and freight',41,57)
plate(3,'Flight, control and sensing',57,81)
for batch in range(5):
    grid(batch)
    for j in range(8):detail(41+8*batch+j,batch)
book.save()

reader=PdfReader(FILE)
fields=reader.get_fields()
assert len(reader.pages)==49 and set(fields)==set(forms)
writer=PdfWriter(clone_from=reader)
for key,(p,pick) in forms.items():
    group=fields[key]
    assert len(group['/Kids'])==8 and group['/V']=='/'+pick
    widgets=[a.get_object() for a in reader.pages[p]['/Annots']
             if a.get_object()['/Subtype']=='/Widget']
    assert len(widgets)==8
    for w,l,k in zip(widgets,LETTERS,group['/Kids']):
        assert w['/Parent']['/T']==key and w['/AS']==('/'+l if pick==l else '/Off')
        assert w.indirect_reference==k and set(w['/AP']['/N'])=={'/Off','/'+l}
    writer.update_page_form_field_values(writer.pages[p],{key:'/H' if pick!='H' else '/A'},
                                         auto_regenerate=False)
buf=BytesIO()
writer.write(buf)
saved=PdfReader(buf).get_fields()
for key,(p,pick) in forms.items():
    alternative='/H' if pick!='H' else '/A'
    assert saved[key]['/V']==alternative
    states=[k.get_object()['/AS'] for k in saved[key]['/Kids']]
    assert states.count(alternative)==1 and states.count('/Off')==7
for name,page in sheets.items():
    run([os.getenv('PDFTOPPM','pdftoppm'),'-png','-scale-to','2592','-singlefile',
         '-f',str(page),'-l',str(page),str(FILE),str(HERE/name)],check=True)
print('Verified all 40 groups, 320 widgets, change and save, 49 pages')
