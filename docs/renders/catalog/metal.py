"""Painted reflections in face-local pixels. Positive steps catch the light."""

_CAP = (
    "++*+....",
    ".++.....",
    ".....++.",
    "...++..-",
    "..---.--",
)
_TAB = (
    "++..++**++......",
    "...++++......--.",
    ".+++.......---..",
    "..........--...+",
    "....--......+++.",
    "..---.....+++...",
    "..-....+++....--",
    ".....++....----.",
)
_SHAFT = (
    "++..++**+++......+++..",
    "....++++.....---......",
    "..++.......--....++..-",
    "......---......++..---",
)
_RAIL = (
    "++++....+++**+++++.........++.............++++++..++.........+++**++........",
    ".....+++++++.........----......+++.....++++.............---..++++.......++..",
    "...+++..........------......++++....---..........----......+++.....----.....",
    ".........---............--.......----.....--.------............------.....--",
)
_PLATE = (
    "++++....+++**+++++...........+++++.....",
    "......+++++++.............++++......--.",
    "....++++...++......----..........---...",
    "..++.....++.....-----...........--...++",
    "..............---.......+++++.....+++..",
    ".....---............++++**+............",
    "..----..........++++++........---....--",
    "..........++..+++.........------..----.",
    ".......+++..........---.---.....--.....",
)
_STEP = {'.': 0, '+': 1, '*': 2, '-': -1}


def relief(w, h, variant, kind):
    """Fit one continuous reflection along the long axis, never tile the face."""
    length, depth = max(w, h), min(w, h)
    if not depth:
        return [[] for _ in range(h)]
    if length <= 8:
        art = _CAP
    elif depth >= 6 and length <= 18:
        art = _TAB
    elif depth >= 6:
        art = _PLATE
    elif length <= 28:
        art = _SHAFT
    else:
        art = _RAIL

    # Crop a different window on each face. Iron has a softer specular peak.
    if depth == 1:
        art = ("+++.....+++++.....---.....++....---..",)
    elif depth == 3 and length > 28:
        art = art[:3]
    offset = variant % 4
    span = len(art[0]) - 3
    columns = [offset + (2*x + 1)*span//(2*length) for x in range(length)]
    peak = 1 if kind == 'iron' else 2
    rows = []
    for y in range(depth):
        line = art[(2*y + 1)*len(art)//(2*depth)]
        rows.append([min(peak, _STEP[line[x]]) for x in columns])
    return rows if w >= h else [list(row) for row in zip(*rows)]
