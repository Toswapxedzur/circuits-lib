"""A clickable picture index with one comparison per part and matched state pairs."""
from pathlib import Path
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader

rl_config.useA85 = 0
ROOT=Path(__file__).resolve().parent
WORK=ROOT.parents[2]/'display/build/expansion'
rows=[line.split('\t') for line in (WORK/'index.tsv').read_text().splitlines()]
regions=[line.split('\t') for line in (WORK/'regions.tsv').read_text().splitlines()]
assert len(rows)==len(regions)==24
assert sum(len(r)-7 for r in rows)==138
book=Canvas(str(ROOT/'expansion.pdf'),pageCompression=1,invariant=1)
book.setTitle('CircuitsLib  /  24 new parts')
book.setAuthor('CircuitsLib Design')
scale=.5
width=1968


def begin(key,title,h):
    book.setPageSize((width*scale,h*scale))
    book.bookmarkPage(key)
    book.addOutlineEntry(title,key)
    book.scale(scale,scale)
    book.setFillColor('#283548')
    book.rect(0,0,width,h,fill=1,stroke=0)


def image(name,top,height,bottom):
    # Clip in page coordinates so the book can reuse a single embedded sheet.
    source=str(ROOT/(name+'.png'))
    w,h=ImageReader(source).getSize()
    assert w==width and top+height<=h
    book.saveState()
    path=book.beginPath()
    path.rect(0,bottom,w,height)
    book.clipPath(path,stroke=0)
    book.drawImage(source,0,bottom+height+top-h,w,h)
    book.restoreState()


def link(title,target,x,y,w,h):
    book.linkRect(title,target,(x,y,x+w,y+h),relative=1,thickness=0)


begin('overview','All 24 parts',2581)
image('overview',0,2501,80)
book.setFont('Helvetica-Bold',29)
book.setFillColor('#79E6CB')
book.drawString(55,36,'Choose any part to compare its designs.')
book.setFillColor('#B6C9DC')
book.drawRightString(width-55,36,'138 options')
for i,row in enumerate(rows):
    link(row[3],row[2],36+474*(i%4),2581-116-396*(i//4+1),474,396)
book.showPage()

for i,(row,region) in enumerate(zip(rows,regions),1):
    group,n,key,name=row[:4]
    assert region[:2]==[n,key] and int(n)==i
    top,step,paired=map(int,region[2:])
    files=[group.lower()+suffix for suffix in (['-start','-end'] if paired else [''])]
    base=step*len(files)
    begin(key,f'{i:02}   {name}',base+92)
    book.setFont('Helvetica-Bold',29)
    book.setFillColor('#79E6CB')
    book.drawString(55,base+34,'All 24 parts')
    link('Overview','overview',24,base,303,92)
    book.setFillColor('#B6C9DC')
    book.drawRightString(width-55,base+34,f'{group}     /     {len(row)-7} options')
    for j,file in enumerate(files):
        image(file,paired or top,step,base-(j+1)*step)
    book.showPage()
book.save()
