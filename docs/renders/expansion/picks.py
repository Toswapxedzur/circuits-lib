"""Only the requested artwork. Keep both servo types, without specifying ratings."""
from functools import partial
from importlib import import_module

CHOICES = ('C','D','B','D', 'B','','','A', 'H','F','C','B',
           'F','C','A','D', 'BF','H','A','', 'A','B','A','A')


def render(groups, eyes, pairs, build):
    rows=[]
    specs = [spec for group in groups.values() for spec in group]
    assert len(specs)==len(CHOICES)==24
    for n,((key,title,base,count),choices) in enumerate(zip(specs,CHOICES),1):
        for letter in choices:
            i=ord(letter)-65
            assert 0<=i<count
            module=import_module(key+('_a' if i<4 else '_e') if count==8 else key)
            draw=module.draw
            label=letter
            if key=='knife':
                draw=partial(draw,grip=3)
                label='C + D'
            elif key=='bridge':
                draw=partial(draw,solid=True)
                label='C solid'
            # Use separate model IDs so the original comparisons remain reproducible.
            code=letter+'pick'
            build(key,base,code,draw,i%4)
            rows.append('\t'.join(('picks',f'{n:02}  {title}',label,key+'_'+code,
                                    str(eyes.get(key,76)),str(int(key in pairs)))))
    assert len(rows)==22
    return rows
