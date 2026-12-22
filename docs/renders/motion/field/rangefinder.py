"""Infrared time-of-flight heads. The larger lens collects the return.
ST VL53L1X fig. 18 shows the separated apertures under filter glass.
https://www.st.com/resource/en/datasheet/vl53l1x.pdf#page=23
The cased designs take their two front windows from Benewake's TFmini Plus.
https://ai.benewake.com/en/resources/technical-documents/tfmini-plus-user-manual/
Cool and wine reflections distinguish the glass. No visible beam is implied.
"""

NAMES = ('Flush pair', 'Flat package', 'Split front', 'Vertical pair',
         'Framed window', 'Raised optics', 'Twin barrels', 'Wide package')

# Hand-pixelled glass in a dark retaining ring. Dots let the housing show through.
GLASS = dict(zip('abcdefgijklm',
                 '0B1123 182345 234573 33669A 5DA8CF B2E8F6 EBFAFF '
                 '381C36 6D2945 AB4355 E18186 FEC7BB'.split()))
RECEIVER = (
    '..44444..',
    '.4000003.',
    '40efedc02',
    '40fgcbc02',
    '30ecabc02',
    '30dbabc02',
    '30cbbcd02',
    '.2000003.',
    '..22333..',
)
EMITTER = (
    '..444..',
    '.40003.',
    '40mlj02',
    '30lik02',
    '30jjk02',
    '.20003.',
    '..233..',
)


def _panel(w, h, *windows):
    """Stamp apertures at local pixel centres, counting rows from the top."""
    rows = [['.'] * w for _ in range(h)]
    for x, y, lens in windows:
        r = len(lens) // 2
        for j, line in enumerate(lens, y - r):
            rows[j][x-r:x+r+1] = line
    return [''.join(row) for row in rows], GLASS


def draw(b, v):
    if v == 0:
        b.box(0, 4, -4, 21, 11, 9, 'black',
              south=_panel(21, 11, (5, 5, RECEIVER), (15, 5, EMITTER)))
    elif v == 1:
        # Low surface mount package with exposed ceramic substrate.
        b.box(0, 4, -4, 21, 1, 11, 'cream')
        b.box(0, 5, -4, 19, 4, 9, 'black',
              up=_panel(19, 9, (4, 4, RECEIVER), (14, 4, EMITTER)))
    elif v == 2:
        # The shared back holds two optically isolated front mouldings.
        b.box(0, 4, -7, 23, 11, 5, 'iron')
        b.box(-6, 4, -1.5, 11, 11, 6, 'black',
              south=_panel(11, 11, (5, 5, RECEIVER)))
        b.box(6, 5, -2.5, 9, 9, 4, 'black',
              south=_panel(9, 9, (4, 4, EMITTER)))
    elif v == 3:
        b.box(0, 4, -4, 11, 18, 9, 'black',
              south=_panel(11, 18, (5, 4, RECEIVER), (5, 13, EMITTER)))
    elif v == 4:
        # A light shell surrounds a single deeply coloured front window.
        b.box(0, 4, -5, 25, 13, 9, 'white')
        b.box(0, 5, 0, 23, 11, 1, 'black',
              south=_panel(23, 11, (6, 5, RECEIVER), (17, 5, EMITTER)))
    elif v == 5:
        b.box(0, 4, -4, 23, 5, 11, 'iron')
        b.box(-6, 9, -4, 11, 3, 11, 'black',
              up=_panel(11, 11, (5, 5, RECEIVER)))
        b.box(6, 9, -4, 9, 2, 9, 'black',
              up=_panel(9, 9, (4, 4, EMITTER)))
    elif v == 6:
        # Square lens barrels sit proud of the case and share a sightline.
        b.box(0, 4, -6, 23, 13, 9, 'black')
        for x, size, lens in ((-5, 9, RECEIVER), (6, 7, EMITTER)):
            r = size // 2
            b.box(x, 10-r, 0, size, size, 3, 'black',
                  south=_panel(size, size, (r, r, lens)))
    elif v == 7:
        b.box(0, 4, -4, 19, 3, 9, 'black')
        b.box(0, 7, -4, 27, 4, 11, 'black',
              up=_panel(27, 11, (6, 5, EMITTER), (20, 5, RECEIVER)))
    else:
        raise ValueError(v)
