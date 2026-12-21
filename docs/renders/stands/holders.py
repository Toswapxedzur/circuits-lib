"""Servo stands. Forward is +Z. Numbering agrees with the connector metadata."""
from inserts import AXIS, pane_height

SUPPLY=[(12,6,'GND'), (-12,6,'V+')]
PINS={'pan':SUPPLY+[(0,6,'H')], 'tilt':SUPPLY+[(0,6,'V')],
      'both':SUPPLY+[(-12,-6,'H'), (12,-6,'V')]}
INK={'V+':'D74336FF','GND':'30394FFF','H':'048F9BFF','V':'DE8919FF'}
TEAL='0B3547 144A61 187388 178698 28ADC1 7AD8DE B3F2F6'
NIGHT='0F1929 1A293F 243449 344962 506786 7992AC B4CBE2'


def board(b,mode,assemble):
    # Small colour marks are printed outboard of the studs.
    top=b.data['elements'][1]['faces']
    src=next(rows for rows,sprite in assemble.SPRITES.items() if sprite==top['up'])
    pixels=[[r[i:i+8] for i in range(0,len(r),8)] for r in src[::-1]]
    b.data['connectors']=[]
    for number,(x,z,label) in enumerate(PINS[mode]):
        assert any(e['from']==[x-1.5,4,z-1.5] and e['to']==[x+1.5,5,z+1.5]
                   for e in b.data['elements'])
        axis=[0,0,1 if z>0 else -1]
        b.data['connectors'].append(dict(at=[x,0,z],axis=axis,terminal=number,male=x>0))
        for i in range(-2,3):
            pixels[len(pixels)//2+z+(3 if z>0 else -3)][16+x+i]=INK[label]
    top['up']=assemble.sprite(pixels,'up')


def holder(b,mode,width):
    if mode=='pan':
        # Small rotating foot entirely inside the centre stud's clearance.
        bottom=AXIS-pane_height(width)/2
        b.box(0,4,0,7,1,5,TEAL)
        b.box(0,5,0,width-2,int(bottom-5),3,NIGHT)
        for z in (-1,1):
            b.box(0,bottom,z,width-2,1,1,NIGHT)
        return
    # One pixel per upright with a recessed pivot. Vertical-only uses fixed
    # feet. On the dual stand a single rotating crossbar carries both uprights.
    if mode=='both':
        b.box(0,4,0,width+4,1,3,TEAL)
    for s in (-1,1):
        x=s*(width+3)/2
        if mode=='tilt':
            b.box(s*(width+1)/2,4,0,3,1,5,NIGHT)
        pivot={'a':'FFD780','b':'EEA233','c':'A45418','d':'4D331C'}
        face=('5aaab 4dddc 3bbbc 32222 33332 33332 33332 22221',pivot)
        b.box(x,5,0,1,8,5,NIGHT,east=face,west=face,
              south='5 4 3 3 3 3 2 2',up='5 4 4 4 3')


def clips(b,width):
    # These two shoes stay with the stand when the flat insert is removed.
    # The lens barrel occupies the same span without the shoes.
    for s in (-1,1):
        b.box(s*(width+1)/2,10,0,1,3,3,'steel',south='5 4 2')
