"""Editable motion models and camera directions for the catalog plates."""
from pathlib import Path
import re


MOTION = Path(__file__).resolve().parents[1] / 'motion'
BUILD = MOTION.parents[2] / 'display' / 'build'


def sources():
    """Map each included catalog key to (build directory, model stem, eye)."""
    # Match the selected views in each family's Java renderer. For fitted
    # assemblies use the catalog part itself, without the supporting hardware.
    result = {
        'pickup': ('fleet', 'lift_0', (95, 42, 90)),
        'frame0': ('frame', 'column_0', (54, 65, -100)),
        'frame1': ('frame', 'foot_5', (54, 65, 100)),
        'frame2': ('frame', 'elbow_1', (54, 65, 100)),
        'frame3': ('frame', 'tee_3', (54, 65, 100)),
        'frame4': ('frame', 'pivot_4', (54, 65, 100)),
        'shaft0': ('shaft', 'coupling_2', (125, 60, 100)),
        'shaft1': ('shaft', 'flywheel_2', (44, 25, 100)),
        'shaft2': ('shaft', 'brake_0', (44, 46, 100)),
        'railway0': ('railway', 'selected_track', (54, 104, 100)),
        'railway1': ('railway', 'detail', (78, 67, 100)),
        'road': ('octagon', 'road_1', (39, 24, 100)),
        'rail': ('octagon', 'rail_0', (39, 24, 100)),
        'axle': ('octagon', 'axle_0', (127, 54, -105)),
        'bearing': ('octagon', 'bearing_2', (46, 44, 100)),
        'hub': ('octagon', 'hub_7', (50, 37, 100)),
        'crank': ('linkage', 'crank_4', (-56, 42, 100)),
        'rod': ('linkage', 'rod_0', (9, 46, 100)),
        'slide': ('linkage', 'slide_5', (-44, 41, 100)),
        'gear': ('transmission', 'spoke_24', (18, 15, 100)),
        'pulley': ('transmission', 'drum_36', (48, 27, 100)),
        'belt': ('transmission', 'rubber_36', (17, 42, 100)),
        'kart1': ('kart', 'bumper_0', (20, 54, 100)),
        'kart2': ('kart', 'carrier_4', (124, 155, 100)),
        'f0': ('field', 'colour_0', (36, 95, 100)),
        'f1': ('field', 'rangefinder_0', (36, 70, 100)),
        'f2': ('field', 'wind_5', (36, 70, 100)),
        'f3': ('field', 'pressure_0', (36, 95, 100)),
        'f4': ('field', 'compact_1', (36, 95, 100)),
        'f5': ('field', 'torque_5', (36, 95, 100)),
    }

    for step in (1,2,4,5):
        for key,stem,count in [('gear','spoke',8),('pulley','drum',12),('belt','rubber',12)]:
            directory,_,eye=result[key]
            result[key+str(step)]=(directory,f'{stem}_{step*count}',eye)

    # catalog.py takes the variant letter from the design tables. The build
    # index supplies the model stem and camera shared by that row's variants.
    for group, numbers in (
        ('mechanics', [3, 5, 6, 7, *range(12, 19)]),
        ('automation', range(21, 41)),
        ('fleet', [41, *range(43, 48), *range(49, 57), *range(73, 81)]),
    ):
        table = (MOTION / group / 'README.md').read_text(encoding='utf-8')
        picks = dict(re.findall(r'^\| (\d\d) \[[^]]+\].*?\| ([A-H]) ·', table, re.M))
        rows = (BUILD / group / 'index.tsv').read_text(encoding='utf-8').splitlines()
        index = {r[0]: r for r in (line.split('\t') for line in rows) if r[0].isdigit()}
        for n in numbers:
            row = index[str(n)]
            variant = ord(picks[f'{n:02}']) - ord('A')
            result[str(n)] = (group, f'{row[1]}_{variant}', tuple(map(int, row[3:6])))
    return result
