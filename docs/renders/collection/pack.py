"""Validate geometry and assemble a portable archive of exactly the referenced exports."""
from pathlib import Path
import json
import zipfile

out = Path('display/build/collection')
src = Path('docs/renders/collection')
original = Path('display/src/main/resources/models/parts')
models = list(sorted(original.glob('*.json')))
assert len(models) == 64
sprites = set()
archive = out / 'CircuitsLib-ABCD.zip'
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as package:
    for file in sorted(src.iterdir()):
        if file.suffix in {'.png','.pdf','.java','.py','.md','.sh'}:
            package.write(file)
    for file in ['Artwork.java','base/colours/palettes.txt','base/BC3b.txt','base/shell.txt']:
        package.write(src.parent / file)
    for letter in 'ABCD':
        prefix = letter+'_'
        folder = out/'symbols'/letter
        icons = list(folder.glob('*.png'))
        assert len(icons)==8
        assert (folder/'bjt.png').read_bytes()==(folder/'bj_transistor.png').read_bytes()
        for file in icons:
            package.write(file,file.relative_to(out))
        for file in models:
            path = out/'assets/models/parts'/(prefix+file.name)
            base = json.loads(file.read_text())
            study = json.loads(path.read_text())
            assert study['id']==prefix+base['id']
            study['id']=base['id']
            for moving in study['movables']:
                assert moving['part'].startswith(prefix)
                assert (path.parent/(moving['part']+'.json')).exists()
                moving['part']=moving['part'][2:]
            for b, ref in zip(study['elements'],base['elements']):
                assert b['faces'].keys()==ref['faces'].keys()
                sprites.update(b['faces'].values())
                b['faces']=ref['faces']
            for q, ref in zip(study['quads'],base['quads']):
                sprites.add(q['sprite'])
                q['sprite']=ref['sprite']
            assert study==base, file
            package.write(path,path.relative_to(out))
    assert sprites==set(json.loads((out/'sprites.json').read_text()))
    for key in sorted(sprites):
        path = out/'assets/textures/parts'/(key+'.png')
        package.write(path,path.relative_to(out))

with zipfile.ZipFile(archive) as package:
    assert package.testzip() is None
    assert len(package.namelist())==len(set(package.namelist()))
print(archive, len(models)*4, 'models,',len(sprites),'sprites, 32 symbol files including aliases')
