"""Right wing, nose toward -Z. Mirror X for the port side.

Rectangular trainer and tapered sport planforms, cambered upper skin
https://www.fmshobby.com/blogs/news/rc-wing-design-guide
Half-span panel, spar and separate trailing-edge aileron
https://outerzone.co.uk/download_file.asp?FileType=Plan&Filename=Snark-RCM-04-79_759_oz6776.pdf&planID=6776#page=1
"""
from materials import BLUE, CHALK, ORANGE

BASE = 'loose'
EYE = (39, 95, 100)
NAMES = ('Trainer', 'Taper', 'Round tip', 'Winglet',
         'Double taper', 'Wide chord', 'Tip fence', 'Glider')


def hinges(span):
    """Stations measured from the inner end of the movable panel."""
    return 4, span - 4


def sections(start, stations, rib=0):
    """Carry the recognition stripe through both parts, even across a taper."""
    tip = stations[-1][0]
    rib_end = start + rib
    for end, edge in stations:
        while start < end:
            stop = min(x for x in (rib_end, tip-6, tip-3, end) if x > start)
            skin = BLUE if start < rib_end else 'red' if tip-6 <= start < tip-3 else CHALK
            yield (start+stop)/2, stop-start, edge, skin
            start = stop


def draw(b, v, span=48):
    """The root butts against a 12 px body. The outer half takes an aileron."""
    assert span >= 36 and span % 12 == 0
    root = 6
    tip = root + span
    split = root + span//2
    # Stations are the ends of successive runs along the leading edge.
    stations = (
        [(tip, -11)],
        [(root + span*i//6, -13+i) for i in range(1, 7)],
        [(tip-6, -12), (tip-3, -11), (tip-1, -9), (tip, -6)],
        [(tip, -10)],
        [(split, -13), (tip-12, -12), (tip-8, -11),
         (tip-4, -9), (tip, -7)],
        [(tip, -13)],
        [(split, -12), (tip, -10)],
        [(split, -9), (tip-6, -8), (tip, -6)],
    )[v]
    # Full-depth moulded root rib, then a blue spar cap in the white skin.
    for x, w, nose, skin in sections(root, stations, rib=3):
        b.box(x, -1, (nose+3)/2, w, 2, 3-nose, skin)
        b.box(x, 1, (nose+1)/2, w, 1, -3-nose, skin)
    if v != 7:
        b.box((root+tip-6)/2, 2, -4, span-6, 1, 2, BLUE)
        b.box(tip-4.5, 2, -4, 3, 1, 2, 'red')

    # The fixed inboard trailing edge leaves one pixel beside the aileron.
    w = split - root - 1
    b.box(root+w/2, -1, 6, w, 2, 6, CHALK)
    b.box(root+w/2, -1, 10, w, 1, 2, CHALK)
    if v == 3:
        b.box(tip-1, 2, -1, 2, 4, 8, CHALK)
        b.box(tip-1, 6, 0, 2, 3, 6, 'red')
    if v == 6:
        b.box(tip-1.5, 2, -4.5, 3, 4, 7, BLUE)
        b.box(tip-1.5, -4, -4.5, 3, 3, 7, BLUE)
    for station in hinges(span//2):
        for side in (-2, 2):
            b.box(split+station+side, -1, 4, 2, 2, 2, ORANGE)
