"""One existing blue board for scale. The ground itself carries no snap geometry."""
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'baseboard'))
from plain import tile,preview

work=Path('display/build/ground')
out=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=work/'assets/models/parts'
out.mkdir(parents=True,exist_ok=True)
board=preview.Study('ground_board')
tile(board,7,5,False,-42,-30,'cloud')
board.finish()
preview.write_preview(work,[])
