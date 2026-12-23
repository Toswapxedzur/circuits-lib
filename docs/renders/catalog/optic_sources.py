"""Selected optics from the Square and Fibre comparison sheets."""

from pathlib import Path


BUILD = Path(__file__).resolve().parents[3] / 'display' / 'build'
SIZE_EYE = (26, 53, 100)
SETTING_EYE = (28, 59, 100)


def sources():
    """Map catalogue keys to build directory, root model and eye direction."""
    result = {}
    for width in (6, 8, 10, 12, 16, 20, 24):
        result[f'panel{width}'] = ('square', f'both_tint_5_{width}', SIZE_EYE)
        result[f'tube{width}'] = ('square', f'lens_convex_7_{width}', SIZE_EYE)
    result['mirror24'] = ('square', 'both_silver_5_24', SIZE_EYE)
    result['concave24'] = ('square', 'lens_concave_7_24', SIZE_EYE)

    for i in range(7):
        result[f'power{i}'] = ('square', f'power{i}_7_12', (40, 83, 100))
    for i, material in enumerate(('clear', 'tint', 'smoke', 'bronze', 'half', 'silver')):
        result[f'setting{i}'] = ('square', f'both_{material}_5_12', SETTING_EYE)
    for mode in ('pan', 'tilt', 'both'):
        for width in (12, 24):
            result[f'base{mode}{width}'] = ('square', f'base{mode}_{width}', (0, 253, 100))

    # Lead C has transparent oriented quads and separate movable plugs.
    for width in range(1, 5):
        result[f'fibre{width}'] = ('fibre', f'lead2_{width}', (0, 114, 100))
    for name in ('free6', 'free0'):
        result[name] = ('fibre', name, (-113, 50, 63))
    for device in ('laser', 'led', 'spot', 'lamp', 'eye', 'tube'):
        eye = (28, 52, 100) if device in ('led', 'lamp', 'eye') else (91, 85, 66)
        result[f'fit_{device}'] = ('fibre', f'fit0_{device}', eye)
    return result


def poses(directory, stem, eye):
    """Child transforms in model order, as T(x,y,z) Ry(yaw°) Rx(pitch°) T(0,-pivot,0)."""
    if directory == 'fibre':
        rows = (BUILD / directory / 'index.tsv').read_text().splitlines()
        return [tuple(map(float, row.split()[1:])) for row in rows if row.startswith(stem + '\t')]
    if directory != 'square' or not stem.startswith(('both_', 'lens_')):
        return []

    # Rotate the support, then tilt the insert about the axle in that local frame.
    tube = stem.startswith('lens_')
    width = stem.rsplit('_', 1)[1]
    rows = (BUILD / directory / 'index.tsv').read_text().splitlines()
    row = next(row for row in rows if row.startswith(width + '\t'))
    pivot = float(row.split()[2 if tube else 1])
    yaw = -8 if tube else (-14 if eye == SETTING_EYE else -12)
    pitch = -8 if tube else -9
    return [(0, 0, 0, yaw, 0, 0), (0, pivot, 0, yaw, pitch, pivot)]
