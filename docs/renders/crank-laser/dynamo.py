"""Two rows, three columns. Front terminals, clear gearbox and long crank."""
import json
import math
from copy import deepcopy
from compose import Model, boards, assemble
import compose
from power import MOTOR, WHITE

Z=-4.5
AXLE=4
MOTOR_X=-5
RADIUS=18
CLEAR='5D869D75 739BAC55 80AFC438 A5CADE22 C1E6F521 DCF3FF45 F4FEFF9A'
IVORY='837567 AE9D88 C8BBA3 DED2BA EFE6CC FFF5D9 FFFDEE'


def sprite(rows,colours,face):
    return assemble.sprite([[colours[c]+'FF' for c in row] for row in rows],face)


class Dynamo(Model):
    limits=(25,11,34)

    def __init__(self):
        super().__init__('red','dynamo_D',11)
        m=self.data
        # Preserve the selected hardware. Both active terminals are on the near row.
        for c in m['connectors']:
            c['at'][2]=6
        for p in m['elements'][3:]:
            for edge in ('from','to'):
                p[edge][2]+=6
        for key in ('visual','collision'):
            m[key]['from'][2],m[key]['to'][2]=-10.5,10.5
        top=[list(row) for row in boards.GRID[:5]+boards.MID+boards.GRID[5:9]]
        bottom=[list('0'+'1'*31+'0')]+[list('1'+'2'*31+'1') for _ in range(19)]
        bottom.append(bottom[0][:])
        for side in (-1,1):
            for i in range(6,11):
                top[16][16+i*side]='w'
            for j in range(11,16):
                top[j][16+6*side]='w'
            for j,line in enumerate(boards.SOCKET[0].split()[1:4]):
                x=15+12*side
                bottom[15+j][x:x+3]=line[1:4].translate(str.maketrans('012','abc'))
        for j,row in enumerate(('.wwww','w....','w.www','w...w','.wwww')):
            for i,c in enumerate(row):
                if c=='w':
                    top[14+j][14+i]=c
        palette=dict(boards.COLOURS['red'],w='FFF5DC')
        palette.update(zip('abc',boards.STEEL.split()))
        for layer,end in zip(m['elements'][:3],('0','1','65')):
            layer['from'][2],layer['to'][2]=-10.5,10.5
            for f in ('east','west'):
                layer['faces'][f]=sprite([c*21 for c in end],palette,f)
            for f in ('up','down'):
                art=top if f=='up' and end=='1' else bottom if f=='down' and end=='0' else ['6'*33]*21
                layer['faces'][f]=sprite(art,palette,f)

    def housing(self):
        # Stationary cradle and the silver motor D pressing, down to its original pixels.
        self.box(0,4,Z,23,1,12,'iron',south='44444444333333333333332')
        cap,lip,shell=MOTOR[3]
        self.box(MOTOR_X,5,Z,7,6,7,WHITE,south=shell,east=shell,north=shell,west=shell)
        self.box(MOTOR_X,11,Z,7,1,7,'black',south='3444443')
        self.box(MOTOR_X,12,Z,7,2,7,WHITE,up=cap,south=lip,east=lip,north=lip,west=lip)
        self.box(AXLE,5,Z,9,1,9,'black')
        self.box(AXLE,6,Z,7,1,7,'iron')
        self.box(AXLE,7,Z,5,5,5,'copper',
                 south='55443 33222 55443 33222 54433',east='43332 22221 43332 22221 43332')
        self.box(AXLE,12,Z,7,1,7,'iron')
        self.box(AXLE,13,Z,3,1,3,'steel')
        for x in (AXLE,MOTOR_X):
            self.box(x,14,Z,1,1,1,'steel')
        self.inside=len(self.data['elements'])
        # Thin clear walls keep the teeth visible and leave the full inside width.
        for x in (-11.5,11.5):
            self.box(x,5,Z,0,14,12,CLEAR,east=['5'*12]+['4'+'3'*10+'2']*12+['2'*12])
        wall=['65555555555555555555554']+['5'+'3'*21+'2']*12+['4'+'2'*22]
        for z in (-10.5,1.5):
            self.box(0,5,z,23,14,0,CLEAR,south=wall,north=wall)
        for x in (-11,11):
            for z in (-10,1):
                self.box(x,5,z,1,14,1,CLEAR,south=['5']*14)
        lid="""66666665555555555555554
               65555333333333333333334
               65553333333333333333334
               55533333333333333333334
               54333333333333333333334
               53333333333333333333334
               53333333333333333333334
               53333333333333333333344
               53333333333333333333444
               53333333333333333334454
               53333333333333333344554
               55555444444444444444442""".split()
        self.box(0,19,Z,23,0,12,CLEAR,up=lid,down=lid)
        self.box(AXLE,19,Z,5,1,5,'iron',up='65554 54443 54443 44443 43332')

    def wheel(self,x,drive):
        # Twelve teeth on the main wheel. The eight-tooth pinion starts half a tooth out.
        teeth={(0,4),(0,5),(2,4)} if drive else {(1,3)}
        core=13 if drive else 5
        for j in range(-5,6):
            row=[i for i in range(-5,6) if (i*i+j*j<=core or tuple(sorted((abs(i),abs(j)))) in teeth)
                 and not (drive and abs(i)==abs(j)==2)]
            while row:
                start=end=row.pop(0)
                while row and row[0]==end+1:
                    end=row.pop(0)
                w=end-start+1
                shade=''.join('5' if i*i+j*j>core else '4' if i+j<2 else '3'
                              for i in range(start,end+1))
                self.box(x+(start+end)/2,15,Z+j,w,2,1,IVORY,up=shade,
                         south=['3'*w,'2'*w],east='3 2')
        self.box(x,17,Z,3,1,3,'steel',up='654 432 333')
        if drive:
            self.box(x,18,Z,1,1,1,'iron')

    def lever(self):
        self.box(AXLE,20,Z,3,2,3,'steel')
        self.box(AXLE,22,Z,7,3,7,'amber',
                 up='6555554 5555444 5544444 5444444 5444444 4444443 4333332',
                 south='5444443 4444333 3333332')
        self.box(AXLE,25,Z,3,1,3,'steel',up='665 222 443')
        self.box(13.5,22,Z,12,3,5,'amber',
                 up='555555555554 555555444443 444444444443 444444444443 333333333332',
                 south='544444444443 444444444333 333333333332')
        x=AXLE+RADIUS
        self.box(x,22,Z,5,3,5,'amber',up='55554 54443 44443 44443 33332')
        self.box(x,25,Z,3,1,3,'steel')
        self.box(x,26,Z,5,7,5,'black',up='65554 55443 54443 44443 43332',
                 south='54443 43332 54332 54332 54332 43332 32221',
                 east='33332 22221 33221 33221 33221 22221 21111')


def check_gears(driver,pinion):
    # Compare the teeth in plan at half-degree steps. Project each pair of
    # unit squares onto the edge normals of both gears to catch intersections.
    def pixels(parts,x):
        return [(p['from'][0]+i+.5-x,p['from'][2]+.5-Z)
                for p in parts if p['from'][1]==15
                for i in range(int(p['to'][0]-p['from'][0]))]
    def turn(cells,angle,x):
        c,s=math.cos(angle),math.sin(angle)
        return [(x+u*c-v*s,u*s+v*c) for u,v in cells]
    left,right=pixels(pinion,MOTOR_X),pixels(driver,AXLE)
    for step in range(1440):
        a=math.radians(step/2)
        b=-1.5*a
        axes=[(math.cos(t),math.sin(t)) for t in (a,b)]
        span=(1+abs(math.sin(a-b))+abs(math.cos(a-b)))/2
        small=turn(left,b,MOTOR_X)
        for x,z in turn(right,a,AXLE):
            if x>0.5:
                continue
            for u,v in small:
                dx,dz=x-u,z-v
                if dx<2 and abs(dz)<2:
                    assert max(max(abs(dx*c+dz*s),abs(dx*s-dz*c)) for c,s in axes)>=span-1e-9


def generate(validate):
    b=Dynamo()
    b.housing()
    m=b.data
    fixed=len(m['elements'])
    groups=[]
    for part,x,speed,draw in [('driver',AXLE,360,lambda:b.wheel(AXLE,True)),
                              ('pinion',MOTOR_X,-540,lambda:b.wheel(MOTOR_X,False)),
                              ('lever',AXLE,360,b.lever)]:
        start=len(m['elements'])
        draw()
        elements=m['elements'][start:]
        groups.append(elements)
        name='dynamo_'+part
        (compose.OUT/(name+'.json')).write_text(json.dumps(dict(id=name,elements=elements)))
        m['movables'].append(dict(part=name,at=[0,0,0],bindingType='rotate',channel='spin',
                                  axis=[0,1,0],pivot=[x,0,Z],degPerUnit=speed))
    validate(m)
    check_gears(groups[0],groups[1])
    assert [c['at'] for c in m['connectors']]==[[-12,0,6],[12,0,6]]
    for x,parts in zip((AXLE,MOTOR_X),groups):
        radius=max(math.hypot(p[k][0]-x,p[h][2]-Z) for p in parts
                   for k in ('from','to') for h in ('from','to'))
        assert radius<6 and abs(x)+radius<11.5
    assert min(p['from'][1] for p in groups[2])==max(p['to'][1] for p in m['elements'][:fixed])
    m['elements']=m['elements'][:fixed]
    b.write()
    inner=deepcopy(m)
    inner['id']='dynamo_inside'
    inner['elements']=inner['elements'][:b.inside]
    inner['movables']=inner['movables'][:2]
    (compose.OUT/'dynamo_inside.json').write_text(json.dumps(inner))
