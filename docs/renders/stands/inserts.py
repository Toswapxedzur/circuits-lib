"""Loose inserts share the same pivot, with no mount or electrical connectors."""
import re

AXIS = 11.5
WIDTHS = (6, 7, 8, 9, 10, 11, 12)


def pane_height(width):
    assert width in WIDTHS
    return 5 if width<8 else 7 if width<10 else 9


def glass(b, width, *, color, opacity):
    if not re.fullmatch(r'#[0-9a-fA-F]{6}', color) or not 0 <= opacity <= 1:
        raise ValueError('Supply #RRGGBB and an opacity between 0 and 1.')
    rgb = bytes.fromhex(color[1:])
    # Opacity is the face alpha. Keep colour and opacity independent and
    # make the edge visible at grazing angles. No stripe across the glass.
    def tone(white, alpha):
        channels=[round(min(255,c*(1-abs(white))+max(0,white)*255)) for c in rgb]
        return bytes(channels+[round(255*min(1,opacity*alpha))]).hex()
    ramp=' '.join(tone(w,a) for w,a in [(-.35,1.3),(-.20,1.2),(-.10,1.1),
                                        (0,1),(.19,1.18),(.38,1.36),(.76,1.6)])
    h=pane_height(width)
    art=['65'+'5'*(width//2-2)+'4'*(width-width//2),
         '5'+'3'*(width-2)+'2']+['4'+'3'*(width-2)+'2']*(h-3)+['3'+'2'*(width-2)+'1']
    b.box(0,AXIS-h/2,0,width,h,1,ramp,south=art,north=art,
          up='6'*(width//2)+'5'*(width-width//2),east=['2']*h,west=['5']*h)


def mirror(b,width):
    h=pane_height(width)
    silver='60849D 85ACC3 9FBFD6 B3D6E8 D4EEFB E4F8FF FFFFFF'
    def shade(i,j):
        if i+j in (width//2-1,width//2):
            return '6'
        return '5' if not i or not j else '4' if j<h//2 else '3' if j<h-1 else '2'
    art=[''.join(shade(i,j) for i in range(width)) for j in range(h)]
    b.box(0,AXIS-h/2,0,width,h,1,'steel',south=(art,dict(zip('0123456',silver.split()))))
