"""The four selection sheets and two illustrative ray paths, at their original resolution."""
from pathlib import Path
from reportlab import rl_config
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

ROOT=Path(__file__).resolve().parent
rl_config.useA85=0
pdf=Canvas(str(ROOT/'optics.pdf'),pageCompression=1,invariant=1)
pdf.setTitle('CircuitsLib  /  Optics 25–32')
pdf.setAuthor('CircuitsLib Design')
for key,title in [('mirrors','25   Plane mirrors'), ('reflection','Mirror example'),
                  ('lenses','26–27   Lens pairs'), ('profiles','Lens sections'),
                  ('rays','Lens examples'), ('accessories','28–32   Light and colour')]:
    path=str(ROOT/(key+'.png'))
    w,h=ImageReader(path).getSize()
    pdf.setPageSize((w/2,h/2))
    pdf.bookmarkPage(key)
    pdf.addOutlineEntry(title,key)
    pdf.drawImage(path,0,0,w/2,h/2)
    pdf.showPage()
pdf.save()
