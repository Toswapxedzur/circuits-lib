"""Use the existing strip, snap, enamel and iron artwork for the power studies."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'magnetics'))
import generate as preview

WORK = Path('display/build/power')
OUT = WORK/'assets/models/parts'
OUT.mkdir(parents=True, exist_ok=True)
preview.model.OUT = preview.compose.OUT = preview.assemble.ART = OUT

SPECS = {
    'transformer': ('Transformers', 'corners:red', '2 × 3', '4 snaps'),
    'fuse': ('Fuses', 'orange', '1 × 3', '2 snaps'),
    'breaker': ('Circuit breakers', 'lime', '1 × 3', '2 snaps'),
}
STATES = {'fuse': ('INTACT', 'BLOWN'), 'breaker': ('CLOSED', 'TRIPPED')}


class PowerPart(preview.Study):
    def finish(self):
        elements = self.data['elements']
        panel = self.data['id'].startswith('transformer_')
        snaps = {(x, z) for x in (-12, 12) for z in ((-6, 6) if panel else (0,))}
        for x,z in snaps:
            assert any(e['from']==[x-1.5,4,z-1.5] and e['to']==[x+1.5,5,z+1.5]
                       for e in elements), (self.data['id'],x,z)
        # Stop each printed trace under the first mounting foot. The transformer's
        # four leads use the underside and have no exposed traces between coils.
        if not panel and not self.data['id'].startswith('fuse_pick_'):
            for sign in (-1, 1):
                edges = [max(sign*e['from'][0], sign*e['to'][0]) for e in elements
                         if e['from'][1]==4 and e['from'][2]<0<e['to'][2]
                         and abs(e['from'][0])<=9.5 and abs(e['to'][0])<=9.5]
                stop = int(max(edges,default=7))
                if 0 < stop <= 9:
                    self.print_on_board(sign*(10+stop)/2,0,['w'*(11-stop)],{'w':'F8FAEF'})
        super().finish()


def main():
    lines = []
    for key in sys.argv[1:] or [*SPECS, 'picks']:
        if key == 'picks':
            import picks
            lines.append(picks.generate(PowerPart))
            continue
        fields = preview.family(key, SPECS[key], key in STATES, PowerPart)
        lines.append('\t'.join([fields,*STATES.get(key,())]))
    preview.write_preview(WORK, lines)


if __name__=='__main__':
    main()
