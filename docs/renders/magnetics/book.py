"""Collect the artwork at full resolution with motion endpoints on the same page."""
from pathlib import Path
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader

rl_config.useA85 = 0
root = Path(__file__).resolve().parent
book = Canvas(str(root/'magnetics.pdf'), pageCompression=1, invariant=1)
book.setTitle('CircuitsLib / Relays, electromagnets and solenoids')
book.setAuthor('CircuitsLib Design')


def page(title, *files):
    images = [ImageReader(str(root/(f+'.png'))) for f in files]
    w, h = images[0].getSize()
    assert all(img.getSize() == (w, h) for img in images)
    book.setPageSize((w*.6, h*.6*len(images)))
    book.bookmarkPage(files[0])
    book.addOutlineEntry(title, files[0])
    for i, img in enumerate(reversed(images)):
        book.drawImage(img, 0, i*h*.6, w*.6, h*.6)
    book.showPage()


for key, title in [('relay', 'Relays'), ('magnet', 'Electromagnets'), ('solenoid', 'Solenoids')]:
    page(title+' A–H', key)
    if key == 'magnet':
        page('Electromagnet pole faces', 'magnet-side')
    else:
        page(title+' at rest and energized', key+'-side', key+'-active')
book.save()
