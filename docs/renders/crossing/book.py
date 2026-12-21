"""Bind the lettered stills and the corresponding operating states."""
from pathlib import Path
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader

rl_config.useA85 = 0
root = Path(__file__).resolve().parent
book = Canvas(str(root/'crossing.pdf'), pageCompression=1, invariant=1)
book.setTitle('CircuitsLib / Model crossing')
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


page('Traffic lights A–H', 'signal')
page('Off and red', 'signal-off', 'signal-red')
page('Amber and green', 'signal-amber', 'signal-green')
page('Lifting barriers A–H', 'gate')
page('Lowered and raised', 'gate-down', 'gate-up')
page('Electric bells A–H', 'bell')
page('Rest and strike', 'bell-at-rest', 'bell-strike')
book.save()
