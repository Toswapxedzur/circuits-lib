"""Bind the lineups and detail views at their original aspect ratios."""
from pathlib import Path
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader

rl_config.useA85 = 0
root = Path(__file__).resolve().parent
book = Canvas(str(root/'6688-picks.pdf'),pageCompression=1,invariant=1)
book.setTitle('CircuitsLib   /   6688 selections and revisions')
book.setAuthor('CircuitsLib Design')
for key,title in [('series','CircuitsLib selections'),('lineup','33 selected 6688 parts'),
                  ('revised','Motors, light and controls'),('profiles','Head profiles'),
                  ('changes','Microphone, fan and tilt switch'),('selected','Optics, leads and accessories'),
                  ('shared','Shared cases and ratings')]:
    image = ImageReader(str(root/(key+'.png')))
    w,h = image.getSize()
    book.setPageSize((w*.6,h*.6))
    book.bookmarkPage(key)
    book.addOutlineEntry(title,key)
    book.drawImage(image,0,0,w*.6,h*.6)
    book.showPage()
book.save()
