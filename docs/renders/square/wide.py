"""Extend the BC3b board between its two ends by one 12-pixel stud pitch."""
import holders

# Hand-drawn centre continuation, read from back to front.
MIDDLE = """
222222222233
222222222222
222222222222
222222222288
222222222888
222222228822
222222222222
233322222222
222222222222
222222222222
222222223332
222222233322
222222222222
288822222222
882222222222
222222222222
222222222222
222222229922
222222222222
222222222222
332222222222
""".split()


def extend(b,mode,model):
    # Use the two outer columns of a four-column grid. Each moved stud keeps
    # its original socket geometry, with its print moved to the same position.
    sites=[(18,6,'GND'),(-18,6,'V+')]
    if mode!='tilt':
        sites.append((-18,-6,'H'))
    if mode!='pan':
        sites.append((18,-6,'V'))
    pieces=b.data['elements']
    layers=pieces[:3]
    socket=pieces[3:9]  # (-12,6), including the post
    assert socket[0]['from']==[-13.5,4,4.5]
    b.data['elements']=layers
    b.data['connectors']=[]
    art=model.boards
    palette=dict(art.COLOURS['white'])
    palette.update(zip('abc',art.STEEL.split()))
    top=art.GRID[:5]+art.MID+art.GRID[5:9]
    assert len(top)==len(MIDDLE)==21
    top=[list(a[:16]+mid+a[16:]) for a,mid in zip(top,MIDDLE)]
    bottom=[list('0'+'1'*43+'0')]+[list('1'+'2'*43+'1') for _ in range(19)]
    bottom.append(bottom[0][:])
    for number,(x,z,label) in enumerate(sites):
        layers.extend(model.translated(e,x+12,0,z-6) for e in socket)
        sign=1 if z>0 else -1
        b.data['connectors'].append(dict(at=[x,0,z],axis=[0,0,sign],terminal=number,male=x>0))
        for j,row in enumerate(art.SOCKET[0].split()[1:4]):
            bottom[9+z+j][21+x:24+x]=row[1:4].translate(str.maketrans('012','abc'))
        palette[label]=holders.INK[label][:6]
        top[10+z+3*sign][20+x:25+x]=[label]*5
    for i,layer in enumerate(layers[:3]):
        layer['from'][0],layer['to'][0]=-22.5,22.5
        for face in ('south','north','up','down'):
            if face in ('south','north'):
                rows=[art.GRID[10],art.GRID[9],None]
                if i==2:
                    pixels=['7'*45,'6'*45]
                else:
                    row=rows[i]
                    pixels=[row[:16]+row[16]*12+row[16:]]
            elif face=='up' and i==1:
                pixels=top
            elif face=='down' and i==0:
                pixels=bottom
            else:
                pixels=['6'*45]*21
            layer['faces'][face]=model.assemble.sprite([[palette[c]+'FF' for c in r] for r in pixels],face)
    return sites
