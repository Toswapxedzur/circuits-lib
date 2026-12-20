"""Bind the full-resolution plates with PDF outline navigation."""
from pathlib import Path
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader

rl_config.useA85 = 0
root = Path(__file__).resolve().parent
pages = []
for raw in Path('display/build/6688/index.tsv').read_text().splitlines():
    num, key, title, *_ = raw.split('\t')
    if (key,title) not in pages:
        assert int(num)==len(pages)+1, 'Run render.sh without filters first'
        pages.append((key,title))
assert len(pages)==10
book = Canvas(str(root/'6688.pdf'), pagesize=(1080,918), pageCompression=1, invariant=1)
book.setTitle('CircuitsLib   /   6688 parts')
book.setAuthor('CircuitsLib Design')
for key,title in pages:
    image = ImageReader(str(root/(key+'.png')))
    assert image.getSize()==(1800,1530)
    book.bookmarkPage(key)
    book.addOutlineEntry(title,key)
    book.drawImage(image,0,0,1080,918)
    book.showPage()
book.save()
