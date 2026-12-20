"""Map upright editable face grids to duplicate preview models. No runtime changes."""
import copy
import importlib
import json
import string
from pathlib import Path
import boards

BUILD = Path('display/build/collection')
ART = BUILD / 'assets/models/parts'
ART.mkdir(parents=True,exist_ok=True)
STOCK = json.loads((BUILD/'stock.json').read_text())
GROUPS = {
    'controls': 'press switch slider pointer button varres_bar varres_clock varres_tee',
    'electronics': 'resistor diode transistor_npn transistor_pnp ic',
    'power': 'battery battery_cell motor fan',
    'optics': 'lamp led solar_panel',
    'enclosures': 'speaker capacitor_big capacitor_medium capacitor_small cap_body_0 cap_body_1 cap_body_2',
    'bridges': 'wire_2 wire_3 wire_4 wire_5 wire_6 wire_7',
}
T = ('varres_tee','transistor_npn','transistor_pnp')
SPRITES = {}


def sprite(rows, face):
    if face in ('up','north','south'):
        rows = rows[::-1]
    elif face in ('east','west'):
        rows = list(zip(*rows[::-1]))[::-1]
    key = tuple(''.join(row) for row in rows)
    return SPRITES.setdefault(key,'study_%04d' % len(SPRITES))


def draw(name, v, source, finish=None):
    model = copy.deepcopy(source)
    stock = STOCK[name]
    faces = copy.deepcopy(stock)

    def paint(index,face,rows,palette):
        old = stock[str(index)][face]
        if len(rows)!=len(old) or any(len(r)!=len(old[0]) for r in rows):
            raise ValueError((name,v,index,face,len(old[0]),len(old),rows))
        if isinstance(palette,str):
            palette=dict(zip(string.digits+string.ascii_lowercase,palette.split()))
        for y,row in enumerate(rows):
            for x,d in enumerate(row):
                if d=='.':
                    continue
                c = palette[d].upper()
                if len(c)==6:
                    c += 'FF'
                if c[6:]!=old[y][x][6:]:
                    raise ValueError(('alpha',name,index,face,x,y,c,old[y][x]))
                faces[str(index)][face][y][x]=c

    if name.startswith('tee_') or name in T:
        import tees
        tees.draw(name,v,model,paint)
    elif name in boards.FAMILY or name.startswith('base_'):
        boards.plastic(name,model,paint)
    if name in boards.FAMILY or name.startswith(('tee_','base_')) or name in T:
        boards.printed(name,model,faces,stock)
    if name in boards.FAMILY or name.startswith(('tee_','base_','wire_')) or name in T:
        boards.hardware(model,v,paint)
    if name=='slab':
        boards.slab(v,paint)
    for module,group in GROUPS.items():
        if name in group.split():
            importlib.import_module(module).draw(name,v,model,paint)
    if finish:
        finish(name,v,model,paint,faces)
    assert model==source
    boards.recesses(model, faces)

    model['id'] = 'ABCD'[v]+'_'+name
    for mv in model['movables']:
        mv['part'] = 'ABCD'[v]+'_'+mv['part']
    for i,b in enumerate(model['elements']):
        for f in b['faces']:
            b['faces'][f] = sprite(faces[str(i)][f],f)
    for i,q in enumerate(model['quads']):
        q['sprite'] = sprite(faces[str(i)]['quad'],'quad')
    (ART/(model['id']+'.json')).write_text(json.dumps(model))
    return [b['faces'] for b in model['elements']]


if __name__ == '__main__':
    for name in STOCK:
        source = json.loads(Path('display/src/main/resources/models/parts',name+'.json').read_text())
        choices = [draw(name,v,source) for v in range(4)]
        assert len(set(map(str, choices)))==4, name
    (BUILD/'sprites.json').write_text(json.dumps({key:rows for rows,key in SPRITES.items()}))
    print(len(STOCK)*4, 'models,',len(SPRITES), 'unique faces')
