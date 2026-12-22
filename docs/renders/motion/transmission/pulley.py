"""Flat belt pulleys. All radii measure to a flat, including the belt seat."""
import rims
from materials import ALLOY, CHALK, IRON, RUBBER
from socket_art import seat


NAMES = ('Double flange', 'Open cross', 'Rear guide', 'Four windows',
         'Flat drum', 'Deep dish', 'Unequal lips', 'Front guide')

# The Don Dye flat idler section distinguishes the running face from the
# raised guides. FLOHR's flat belt pulleys use solid, plate or spoked centres.
# Lane width, rear/front flange radius (0 = unguided), flange thickness,
# inner rim radius, web depth, web style, rim, web and contact materials.
PROFILES = (
    (5, 13, 13, 2, 8, 3, 'disc',    ALLOY, IRON,  IRON),
    (5, 12, 12, 1, 9, 3, 'cross',   CHALK, CHALK, ALLOY),
    (7, 14,  0, 2, 9, 3, 'x',       IRON,  ALLOY, ALLOY),
    (7, 14, 14, 1, 9, 1, 'windows', ALLOY, CHALK, IRON),
    (9,  0,  0, 0, 9, 3, 'spokes',  ALLOY, ALLOY, RUBBER),
    (7, 12, 12, 2, 7, 1, 'inset',   IRON,  ALLOY, IRON),
    (5, 14, 12, 1, 9, 3, 'broad',   ALLOY, IRON,  ALLOY),
    (7,  0, 13, 1, 8, 1, 'slots',   CHALK, IRON,  ALLOY),
)


def draw(b, v):
    width, rear, front, lip, inner, depth, style, rim, web, track = PROFILES[v]
    seat(b)
    rims.web(b, inner, depth, style, web)

    # The barrel runs under both guides. Only its exposed length gets a
    # contact surface, so no interior faces coincide at the guide roots.
    edge = width / 2
    start = -edge - (lip if rear else 0)
    end = edge + (lip if front else 0)
    rims.ring(b, 10, inner, start, end, rim, skin=False)
    for k in range(8):
        rims.wall(b, k, 10, -edge, edge, track, 'tread')
    if rear:
        rims.ring(b, rear, 10, start, -edge, rim, 'flange', lining=False)
    if front:
        rims.ring(b, front, 10, edge, end, rim, 'flange', lining=False)
