"""Preview primitives for 6688, sharing the selected strip, steel and socket art."""
import json
import itertools
import math
import sys
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'sensors'))
import compose
from compose import assemble, boards

WORK = Path('display/build/6688')
OUT = compose.OUT = assemble.ART = WORK/'assets/models/parts'
OUT.mkdir(parents=True, exist_ok=True)


def translated(element, x, y, z):
    result = deepcopy(element)
    for side in ('from', 'to'):
        result[side] = [a+b for a,b in zip(result[side], (x,y,z))]
    return result


def cap(name, v, model, paint, faces):
    def metal(i, f, rows, ramp):
        if model['elements'][i]['from'][1] == 4:
            paint(i, f, rows, ramp)
    boards.hardware(model, 1, metal)


class Part(compose.Model):
    limits = 100, 100, 120

    def __init__(self, key, base='loose', stop=11):
        if base == 'loose':
            self.data = dict(elements=[], connectors=[], movables=[], quads=[])
            for field in ('visual','collision'):
                self.data[field] = {'from':[100]*3, 'to':[-100]*3, 'friction':0.9, 'restitution':0}
        elif base.startswith('tee:'):
            name = base.replace(':','_')
            source = json.loads(Path('display/src/main/resources/models/parts',name+'.json').read_text())
            assemble.draw(name, 0, source, cap)
            self.data = json.loads((OUT/('A_'+name+'.json')).read_text())
        elif ':' in base:
            kind, colour = base.split(':')
            super().__init__(colour,key,11)
            self.panel(kind,colour)
        else:
            super().__init__(base,key,stop)
        self.data['id'] = key

    def panel(self, kind, colour):
        assert kind in ('panel','radio','corners')
        elements = self.data['elements']
        template = elements[5:10]
        del elements[3:]
        top = boards.GRID[:5]+boards.MID+boards.GRID[5:9]
        bottom = [list('0'+'1'*31+'0')]+[list('1'+'2'*31+'1') for _ in range(19)]
        bottom.append(bottom[0][:])
        sites = [(-12,6),(0,6),(12,6)]
        if kind in ('panel', 'corners'):
            sites += [(-12,-6),(12,-6)]
        if kind == 'corners':
            sites.remove((0,6))
        # Contact locations are illustrative. No simulation pinout is implied.
        self.data['connectors'] = []
        for x,z in sites:
            self.stud(x,4,z)
            elements.extend(translated(e,x+12,0,z) for e in template)
            for i,row in enumerate(boards.SOCKET[0].split()[1:4]):
                bottom[9+z+i][15+x:18+x] = row[1:4].translate(str.maketrans('012','abc'))
        palette = dict(boards.COLOURS[colour])
        palette.update(zip('abc',boards.STEEL.split()))
        for layer,end in zip(elements[:3],('0','1','65')):
            layer['from'][2],layer['to'][2] = -10.5,10.5
            for face in ('east','west','up','down'):
                rows = [c*21 for c in end]
                if face in ('up','down'):
                    rows = top if face=='up' and end=='1' else bottom if face=='down' and end=='0' else ['6'*33]*21
                layer['faces'][face] = assemble.sprite([[palette[c]+'FF' for c in r] for r in rows],face)

    def stud(self,x,y,z):
        if not hasattr(Part,'stud_art'):
            Part.stud_art = compose.Model('white','stock_A',11).data['elements'][3]
        self.data['elements'].append(translated(self.stud_art,x+12,y-4,z))

    def quad(self, corners, sprite):
        rows = next(r for r,k in assemble.SPRITES.items() if k==sprite)
        self.data['quads'].append(dict(corners=corners, sprite=sprite, w=len(rows[0])//8,h=len(rows)))

    def blade(self,x,y,z,w,h,d,material,degrees,**faces):
        """Rotate a painted box about its own vertical. Match PartMesh's UV winding."""
        self.box(x,y,z,w,h,d,material,**faces)
        block = self.data['elements'].pop()
        a = math.radians(degrees)
        def turn(u,v,t):
            return [x+u*math.cos(a)-t*math.sin(a),y+v,z+u*math.sin(a)+t*math.cos(a)]
        # Corner bits: +x = 1, +y = 2, +z = 4.
        pts = [turn((i%2-.5)*w,(i//2%2)*h,(i//4-.5)*d) for i in range(8)]
        order = dict(east=[1,3,7,5],west=[4,6,2,0],up=[6,7,3,2],
                     down=[0,1,5,4],south=[4,5,7,6],north=[1,0,2,3])
        for face,sprite in block['faces'].items():
            if (not h and face=='down') or (not w and face=='west') or (not d and face=='north'):
                continue
            self.quad([pts[i] for i in order[face]],sprite)

    def line(self,start,end,material):
        self.path([start,end],material)

    def path(self,points,material):
        """One-unit square lead, mitered by sharing the four corners at each bend.
        Solid swatches keep the wire plain even on fractional length diagonals."""
        ramp = compose.RAMPS.get(material,material).split()
        def unit(p):
            length = math.hypot(*p)
            return [t/length for t in p]
        directions = [unit([v-u for u,v in zip(p,q)]) for p,q in zip(points,points[1:])]
        prev = None
        side = None
        for i,p in enumerate(points):
            u,v = directions[max(0,i-1)],directions[min(i,len(directions)-1)]
            x,y,z = unit([a+b for a,b in zip(u,v)])
            if side is None:
                side = [z,0,-x] if abs(y)<.99 else [1,0,0]
            dot = sum(a*b for a,b in zip(side,(x,y,z)))
            side = unit([a-b*dot for a,b in zip(side,(x,y,z))])
            a,b,c = side
            top = [y*c-z*b,z*a-x*c,x*b-y*a]
            ring = [[r+(s*t+q*w)/2 for r,t,w in zip(p,side,top)]
                    for s,q in ((-1,-1),(1,-1),(1,1),(-1,1))]
            if prev:
                length = max(1,round(math.dist(points[i-1],p)))
                for k,shade in enumerate((5,3,2,4)):
                    j = (k+1)%4
                    sprite = assemble.sprite([[compose.rgba(ramp[shade])]*length],'quad')
                    self.quad([prev[k],ring[k],ring[j],prev[j]],sprite)
            if i in (0,len(points)-1):
                self.quad(ring,assemble.sprite([[compose.rgba(ramp[3])]],'quad'))
            prev = ring

    def finish(self):
        # Check the assembled pieces as well as each individual drawing.
        solids = [e for e in self.data['elements'] if not e['translucent']
                  and all(a<c for a,c in zip(e['from'],e['to']))]
        for p,q in itertools.combinations(solids,2):
            assert any(a>=d or b<=c for a,b,c,d in zip(p['from'],p['to'],q['from'],q['to'])), (
                self.data['id'],'overlapping solids',p,q)
        points = []
        sprites = {k:r for r,k in assemble.SPRITES.items()}
        for b in self.data['elements']:
            a,c = b['from'],b['to']
            points.extend(itertools.product(*zip(a,c)))
            x,y,z = [v-u for u,v in zip(a,c)]
            for face,sprite in b['faces'].items():
                w,h = (x,z) if face in ('up','down') else (y,z) if face in ('east','west') else (x,y)
                rows = sprites[sprite]
                assert len(rows)==h and all(len(r)==8*w for r in rows), (self.data['id'],b,face)
        for q in self.data['quads']:
            points.extend(q['corners'])
        for key in ('collision','visual'):
            self.data[key]['from'] = list(map(min,zip(*points)))
            self.data[key]['to'] = list(map(max,zip(*points)))
        self.write()
        # Use the projected vertices, not a guessed camera scale for long accessories.
        theta = math.atan2(28,100)
        pitch = math.atan2(100,math.hypot(100,28))
        xy = [(x*math.cos(theta)-z*math.sin(theta),
               y*math.cos(pitch)-(z*math.cos(theta)+x*math.sin(theta))*math.sin(pitch))
              for x,y,z in points]
        return [max(col)-min(col) for col in zip(*xy)]
