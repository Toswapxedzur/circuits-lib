"""Build the expansion offline. Model IDs use the same numbers and letters as the book."""
from importlib import import_module
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'magnetics'))
import generate as preview

WORK = Path('display/build/expansion')
OUT = WORK/'assets/models/parts'
OUT.mkdir(parents=True, exist_ok=True)
preview.model.OUT = preview.compose.OUT = preview.assemble.ART = OUT

# One line per object. Eight-option rows are split into two independently drawn sets.
GROUPS = {
    'Controls': [
        ('knife','Knife switch','lime',8), ('limit','Limit switch','lime',8),
        ('rocker','Rocker switch','lime',4), ('selector','Rotary selector','corners:lime',4)],
    'Power': [
        ('coin','Coin cell','red',4), ('nine','9 V battery','red',4),
        ('usb','USB power input','red',2), ('jack','DC barrel jack','red',2)],
    'Electronics': [
        ('inductor','Inductor','yellow',8), ('trim','Variable capacitor','yellow',8),
        ('bridge','Bridge rectifier','corners:yellow',4), ('crystal','Quartz crystal','yellow',2)],
    'Sensors': [
        ('fork','Optical interrupter','corners:teal',8), ('motion','PIR motion sensor','radio:teal',8),
        ('range','Ultrasonic sensor','corners:teal',4), ('wet','Water sensor','teal',4)],
    'Motion': [
        ('servo','Servo','radio:white',8), ('pump','Water pump','white',8),
        ('winch','Winch','white',8), ('belt','Conveyor','white',8)],
    'Instruments': [
        ('scope','Oscilloscope','corners:azure',8), ('generator','Signal generator','azure',8),
        ('counter','Pulse counter','radio:azure',4), ('compass','Compass','azure',4)]
}
PAIRS = {'knife':('Open','Closed'), 'limit':('Released','Pressed'),
         'rocker':('Off','On'), 'selector':('Position 1','Position 2'),
         'servo':('Start','Quarter turn'), 'belt':('Loading','Delivery'),
         'compass':('At rest','Deflected')}
EYE = {'scope':65, 'generator':67, 'jack':48, 'usb':36, 'coin':100, 'nine':158, 'knife':53, 'limit':49,
       'range':53, 'compass':129, 'wet':114, 'fork':86, 'servo':92, 'rocker':59, 'counter':58}


def check_mount(b, pieces, key):
    """Follow touching faces from the board to each box, including raised packages."""
    depth=b.data['elements'][1]['to'][2]
    fixed=[p for p in pieces if p['from'][1]==4 and p['from'][2]<depth and p['to'][2]>-depth]
    free=[p for p in pieces if p not in fixed]

    def touches(a,c):
        spans=[min(u,v)-max(x,y) for x,u,y,v in zip(a['from'],a['to'],c['from'],c['to'])]
        return min(spans)>=0 and spans.count(0)<=1

    # In an air coil the copper uprights are sheared. Each six-face prism
    # joins two turns through its flat end faces.
    if key=='inductor':
        faces=b.data['quads']
        for i in range(0,len(faces),6):
            pts=[p for face in faces[i:i+6] for p in face['corners']]
            free.append({'from':list(map(min,zip(*pts))), 'to':list(map(max,zip(*pts)))})
    while free:
        joined=[p for p in free if any(touches(p,c) for c in fixed)]
        assert joined,(b.data['id'],'unsupported',free[0])
        fixed.extend(joined)
        free=[p for p in free if p not in joined]


def build(key, base, letter, artist, v):
    poses = []
    for active in range(1 + int(key in PAIRS)):
        b = preview.Study(key+'_'+letter,base,11)
        b.data['id'] += str(active)
        first = len(b.data['elements'])
        artist(b, v, bool(active))
        pieces = b.data['elements'][first:]
        for p in pieces:
            for edge in ('from','to'):
                x,y,z = p[edge]
                assert y%1==0 and x%1==z%1==.5, (b.data['id'],edge,p)
                assert abs(x)<=9.5 and abs(z)<=9.5 and 4<=y<=23, (b.data['id'],edge,p)
        check_mount(b, pieces, key)
        if ':' not in base:
            for side in (-1,1):
                # Run a single narrow trace to the base of the part.
                feet = [max(side*p['from'][0],side*p['to'][0]) for p in pieces
                        if p['from'][1]==4 and p['from'][2]<0<p['to'][2]]
                stop = max(0,int(max(feet,default=8)))
                if stop:
                    ink = 'CE2826' if base=='yellow' else 'F8FAEF'
                    b.print_on_board(side*(10+stop)/2,0,['w'*(11-stop)],{'w':ink})
        b.finish()
        poses.append(b)
    if len(poses)>1:
        assert preview.geometry(poses[0])!=preview.geometry(poses[1]), (key, letter)
        for edge,op in [('from',min),('to',max)]:
            combined = list(map(op,zip(*(p.data['visual'][edge] for p in poses))))
            for p in poses:
                p.data['visual'][edge]=combined
        for p in poses:
            p.write()
    return str(preview.geometry(poses[0]))


def main():
    rows = []
    groups = sys.argv[1:] or GROUPS
    if groups == ['picks']:
        import picks
        preview.write_preview(WORK,picks.render(GROUPS,EYE,PAIRS,build))
        return
    for j,(group,specs) in enumerate(GROUPS.items()):
        if group not in groups:
            continue
        for i,(key,title,base,count) in enumerate(specs):
            seen,names = set(),[]
            for n,letter in enumerate('ABCDEFGH'[:count]):
                suffix = ('_a' if n<4 else '_e') if count==8 else ''
                artist = import_module(key+suffix)
                assert len(artist.NAMES)==min(count,4)
                form = build(key,base,letter,artist.draw,n%4)
                assert form not in seen,(key,letter)
                seen.add(form)
                names.append(artist.NAMES[n%4])
            assert len(set(names))==count, (key,names)
            print(key,' / '.join(names))
            rows.append('\t'.join([group,str(4*j+i+1),key,title,str(EYE.get(key,76)),
                                    *PAIRS.get(key,('-','-')),*names]))
    assert rows
    preview.write_preview(WORK,rows)


if __name__=='__main__':
    main()
