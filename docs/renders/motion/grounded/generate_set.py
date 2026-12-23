"""Use the existing fleet checker and renderer with an isolated set of proposals."""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
sys.path.insert(0,str(ROOT/'fleet'))
import build as fleet
sys.path[:0]=[str(HERE),str(ROOT.parent/'catalog'),str(ROOT/'fleet'),str(ROOT/'mechanics')]
WORK=Path('display/build/grounded')
fleet.Assembly.limits=(360,360,160)
PARTS={42:('switchrail','Turnout'),48:('deck','Rail turntable'),
       2:('wormdrive','Worm screw'),4:('splitdrive','Differential'),8:('chainwheel','Sprocket')}

def generate(out,keys,check):
    preview=fleet.preview
    models=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=out/'assets/models/parts'
    models.mkdir(parents=True,exist_ok=True)
    assert set(keys)<=set(k for k,_ in PARTS.values())
    rows=[]
    for n,(k,title) in PARTS.items():
        if keys and k not in keys:continue
        row=fleet.family(k,title,n)
        assert int(row.split('\t')[6])>0
        rows.append(row)
        m=sys.modules[k]
        if hasattr(m,'verify_design'):m.verify_design(fleet.Assembly)
        if k=='chainwheel':
            b=fleet.Assembly('engagement_0')
            m.example(b)
            b.finish()
            rows.append('fit\tengagement\tChain detail\t26\t68\t100\t10')
    if not check:
        from surface import finish_studies
        preview.write_preview(out,rows)
        finish_studies(out,[r.split("\t")[1] for r in rows])
        if not keys or "deck" in keys:
            detail=(models/"deck_7.json").read_text().replace("deck_7","curb_0")
            (models/"curb_0.json").write_text(detail)
            with (out/"index.tsv").open("a") as fp:fp.write("\nfit\tcurb\tOctagon\t24\t100\t100\t4")

if __name__=='__main__':
    if sys.argv[1:2]==['--check']:
        with TemporaryDirectory() as tmp:generate(Path(tmp),sys.argv[2:],True)
    else:generate(WORK,sys.argv[1:],False)
