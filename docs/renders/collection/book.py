"""Compile the lossless comparison plates, with repeated column keys on colour pages."""
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
from reportlab.lib.colors import HexColor
from reportlab import rl_config

rl_config.useA85 = 0

HERE = Path(__file__).resolve().parent
book = Canvas(str(HERE / 'CircuitsLib.pdf'), pageCompression=1, invariant=1)
book.setTitle('CircuitsLib   /   Material studies')
book.setAuthor('CircuitsLib Design')
width = 1080
number = 0


def page(name, title, caption, group=None):
    global number
    number += 1
    path = str(HERE / (name+'.png'))
    w,h = ImageReader(path).getSize()
    scale = width/w
    key = 70 if group is not None else 0
    height = (h-key)//3 if group is not None else h
    offset = (group or 0)*height
    top = (height+key)*scale
    book.setPageSize((width,top+96))
    book.bookmarkPage(name+str(number))
    book.addOutlineEntry(title,name+str(number))
    book.setFillColor(HexColor('#192231'))
    book.rect(0,top,width,96,fill=1,stroke=0)
    book.setFillColor(HexColor('#F2F7FB'))
    book.setFont('Helvetica-Bold',25)
    book.drawString(20,top+52,title)
    book.setFont('Helvetica-Bold',12)
    book.setFillColor(HexColor('#A8DBE9'))
    book.drawRightString(width-22,top+56,'CIRCUITSLIB     /     '+str(number).zfill(2))
    book.setFillColor(HexColor('#DAE4EF'))
    book.setFont('Helvetica',15)
    book.drawString(21,top+22,caption)

    def section(y,length,skip):
        book.saveState()
        clip = book.beginPath()
        clip.rect(0,y*scale,width,length*scale)
        book.clipPath(clip,stroke=0,fill=0)
        book.drawImage(path,0,(y+length+skip-h)*scale,width,h*scale)
        book.restoreState()

    if key:
        section(height,key,0)
    section(0,height,offset+key)
    book.showPage()


page('light','Light and sound','Compare each row independently. The panel, lamp, lens and grille use different reflection patterns.')
page('power','Power and motion','The cell wraps show a rolled edge, polarity marks, a lightning bolt and a diagonal stripe. The last row isolates the rotor.')
page('electronics','Resistors and semiconductors','A uses broad facets, B a raised edge, C a diagonal reflection and D mould seams. The resistor bands and diode polarity stay fixed.')
page('controls','Switches and variable resistors','Look for the grip, the light on the steel track and the dial markings. Each control is shown at rest.')
page('capacitors','Capacitors','The three sizes share the same four finishes. Compare the soft edges, crimped rims, swept highlights and vertical ribs.')
page('details','Small parts up close','Each row has its own magnification. The unit slab has one pixel per face, so its choices vary shading and colour temperature.')
page('wires-2','Short wires','The four drawings use broken highlights, raised collars, a recessed track and diagonal reflections.')
page('wires-5','Long wires','These use the same four finishes at a smaller scale to fit the longer spans.')
page('hardware','Studs and sockets','Choose the steel independently of the plastic. A is satin, B polished, C dark with a bright lip and D diagonally lit.')
for family in ('tee','base'):
    for n, colours in enumerate(('Red to green','Teal to violet','Purple to dark grey')):
        if family=='tee':
            page(family,'T-boards    /    '+colours,'A has broken edge highlights, B raised collars, C a recessed centre and D broad diagonal bands.',n)
        else:
            page(family,'BC3b    /    '+colours,'The selected rectangular plastic stays fixed. Only the metal finish changes across the row.',n)
page('symbols','Circuit symbols','Each column is a matching set of seven drawings. The transistor is enlarged here for clarity.')
book.save()
