"""Create three numbered comparison sheets and a fillable selection book."""
from pathlib import Path
from subprocess import run
import os
from reportlab import rl_config
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
from pypdf import PdfReader

HERE=Path(__file__).resolve().parent
WORK=HERE.parents[3]/'display/build/automation'
ROWS=[s.split('\t') for s in (WORK/'index.tsv').read_text().splitlines()]
LETTERS='ABCDEFGH'
PICKS=('AACBGACB','ADACFADA','ABEA')
TITLES=('Railway hardware','Autonomous vehicles','Lifting and handling')
assert len(ROWS)==20 and all(len(r)==15 and int(r[0])==i for i,r in enumerate(ROWS,21))
rl_config.useA85=0
pdfmetrics.registerFont(TTFont('VeraBold','VeraBd.ttf'))
BG='#303C50'
PAPER='#F3F7FF'
DIM='#C4D2E3'
GOLD='#FFBC63'
MINT='#79E6CB'
FILE=HERE/'automation.pdf'
book=Canvas(str(FILE),pageCompression=1,invariant=1)
book.setTitle('CircuitsLib  /  Parts 21 to 40')
book.setAuthor('CircuitsLib Design')


def start(key,title,width,height,level):
    book.setPageSize((width,height))
    book.bookmarkPage(key)
    book.addOutlineEntry(title,key,level)
    book.setFillColor(BG)
    book.rect(0,0,width,height,fill=1,stroke=0)


def text(x,y,s,size=18,ink=PAPER,align='left'):
    book.setFont('VeraBold',size)
    book.setFillColor(ink)
    {'left':book.drawString,'center':book.drawCentredString,
     'right':book.drawRightString}[align](x,y,s)


def link(key,x,y,w,h):
    book.linkRect('',key,(x,y,x+w,y+h),relative=0,thickness=0)


def picture(key,i,x,y,factor):
    filename=str(WORK/f'{key}_{i}.png')
    w,h=ImageReader(filename).getSize()
    w*=factor
    h*=factor
    book.drawImage(filename,x-w/2,y-h/2,w,h)


def index(batch,group):
    name=f'batch{batch}'
    step=132
    W=1472
    H=158+step*len(group)
    start(name,TITLES[batch-1],W,H,0)
    text(30,H-55,f'{batch:02}',32,GOLD)
    text(91,H-55,TITLES[batch-1],32)
    text(W-30,H-51,'CIRCUITSLIB    /    AUTOMATION',16,DIM,'right')
    for i,label in enumerate(LETTERS):
        text(298+154*i,H-110,label,25,GOLD,'center')
    text(30,H-108,'DESIGNER PICKS',15,DIM)
    for j,(num,key,title,*_) in enumerate(group):
        y=H-124-step*(j+.5)
        pick=PICKS[batch-1][j]
        text(30,y+10,f'{int(num):02}   /   {pick}',21,GOLD)
        text(30,y-18,title,min(19,180/pdfmetrics.stringWidth(title,'VeraBold',1)))
        for i,label in enumerate(LETTERS):
            x=298+154*i
            picture(key,i,x,y,.294)
            if label==pick:
                book.setFillColor(GOLD)
                book.roundRect(x-13,y-61,26,3,1.5,stroke=0,fill=1)
        link(key,15,y-step/2,W-30,step)
    book.showPage()


def detail(batch,row):
    num,key,title=row[:3]
    n=int(num)
    pick=PICKS[batch-1][(n-21)%8]
    start(key,f'{n:02}  {title}',1120,640,1)
    text(32,590,f'{n:02}',32,GOLD)
    text(92,590,title,32)
    text(1088,593,f'Designer pick    {pick}   /   {row[7+LETTERS.index(pick)]}',19,GOLD,'right')
    for i,label in enumerate(LETTERS):
        x=152+272*(i%4)
        y=455-252*(i//4)
        picture(key,i,x,y,.52)
        book.acroForm.radio(name=f'{n:02}_{key}',tooltip=f'{title} {label}',value=label,
            x=x-107,y=y-129,size=19,fillColor=HexColor('#1D293D'),borderColor=HexColor('#B9C9DB'),
            textColor=HexColor(MINT),borderWidth=1.3,fieldFlags='radio')
        text(x-76,y-126,label,20,GOLD)
        text(x-48,y-126,row[7+i],min(18,164/pdfmetrics.stringWidth(row[7+i],'VeraBold',1)))
    text(34,24,f'Back to batch {batch}',16,MINT)
    link(f'batch{batch}',17,8,174,44)
    text(560,24,'Mark one circle per part and save a copy.',16,DIM,'center')
    text(1086,24,f'{n-20}  /  20',16,DIM,'right')
    book.showPage()


for b in range(1,4):
    rows=ROWS[8*(b-1):8*b]
    index(b,rows)
    for row in rows:detail(b,row)
book.save()

reader=PdfReader(FILE)
assert len(reader.pages)==23 and len(reader.get_fields())==20
for b,page in enumerate((1,10,19),1):
    overview=reader.pages[page-1]
    assert len(overview['/Annots'])==len(PICKS[b-1])
    for j in range(len(PICKS[b-1])):
        n=8*(b-1)+j+1
        key=f'{n+20:02}_{ROWS[n-1][1]}'
        group=reader.get_fields()[key]
        assert len(group['/Kids'])==8 and group.get('/V','/Off')=='/Off'
        widgets=[a.get_object() for a in reader.pages[page+j]['/Annots']
                 if a.get_object()['/Subtype']=='/Widget']
        assert len(widgets)==8
        for w,l,k in zip(widgets,LETTERS,group['/Kids']):
            assert w['/Parent']['/T']==key and w['/AS']=='/Off'
            assert w.indirect_reference==k and set(w['/AP']['/N'])=={'/Off','/'+l}
    run([os.getenv('PDFTOPPM','pdftoppm'),'-png','-scale-to','2944','-singlefile',
         '-f',str(page),'-l',str(page),str(FILE),str(HERE/f'batch-{b}')],check=True)
print('Verified 20 blank radio groups, 160 widgets, 23 pages')
