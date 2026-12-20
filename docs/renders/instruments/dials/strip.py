"""Option B. A nine-pixel opening clips a scale strip under a fixed index."""
from face import pointer,stamp

# The marked area has four blank pixels at each end for the viewing window.
# Column 4, 8 or 12 of the original strip passes under the index at low, middle or high.
TAPE = (
    'ppppppppppppppppp',
    'ppppkpkpkpkpkpppp',
    'ppppkpppkpppkpppp',
    'ppppppppppppppppp',
    'ppppppppppppppppp',
    'ppppppppppppppppp',
    'ppppppppppppppppp',
)


def draw(b,kind,offset):
    assert 0<=offset<=8
    # -8.5..8.5 case, -1.5..7.5 dial opening. Centre of the window is x=3.
    face=['44444444444444333']
    face.extend('4444444'+row[offset:offset+9]+'4' for row in TAPE)
    face.append('33333333333333322')
    b.box(0,4,0,17,3,9,'black',up=(face,{'p':'FFF2CC','k':'253144'}),
          south='44444443333333332 33333333333333222 22222222222222111')
    b.box(-5,7,0,7,1,9,'black',up=stamp("""
        5555555
        4444444
        4@44444
        4444444
        4444444
        4444444
        4444444
        4444444
        4333333
    """,kind,{},'FFF9E9'),south='4444443')
    b.box(3.5,7,-4,10,1,1,'black',up='5554444443')
    b.box(3.5,7,4,10,1,1,'black',up='3333333332')
    b.box(8,7,0,1,1,7,'black',up='4 3 3 3 3 3 2')
    pointer(b,kind,3,7.5,3.5,4,0)


def generate(compose,models):
    for kind in 'VA':
        frames=[]
        for offset in range(9):
            b=compose.Model('azure',f'strip{offset}_{kind}',8)
            draw(b,kind,offset)
            m=b.data
            base=m['elements'][:-5]
            studs=sorted((e for e in base if e['from'][1]==4),key=lambda e:e['from'][0])
            assert len(studs)==2
            shell,badge,_,_,rim=m['elements'][-5:]
            assert shell['from'][0]-studs[0]['to'][0]==studs[1]['from'][0]-shell['to'][0]==2
            assert max(abs(e[k][0]) for e in m['elements'][-5:] for k in ('from','to'))==8.5
            middle=(badge['to'][0]+rim['from'][0])/2
            assert middle==sum(c[0] for c in m['quads'][0]['corners'])/4==3
            b.write()
            models.append(m)
            frames.append(m)
        assert len({m['elements'][-5]['faces']['up'] for m in frames})==9
        for m in frames[1:]:
            assert m['quads']==frames[0]['quads']
            assert m['elements'][:-5]==frames[0]['elements'][:-5]
            assert m['elements'][-4:]==frames[0]['elements'][-4:]
