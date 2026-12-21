"""Pixel treatments for the square pane, from clear tint to silver mirror."""

NAMES = ("Fine bevel", "Open sky", "Polished lip", "Skylight")


def surface(i, w, x, y):
    last = w - 1
    u, v = x / last, y / last

    if i == 0:
        # A single cut catches the light around the otherwise flat pane.
        if x == y == 0:
            return .52, .88
        if y == 0:
            return .26, .57
        if x == 0:
            return .15, .34
        if y == last:
            return -.19, -.34
        if x == last:
            return -.11, -.22
        return (.04, .19) if v < .4 else (0., -.05)

    if i == 1:
        # A broad sky reflection runs right to the edges of the sheet.
        if y == 0 and u < .5:
            return .40, .79
        if y == last or x == last:
            return (-.06, -.14) if u + v < 1.5 else (-.15, -.31)
        if u + v < .55:
            return .19, .53
        if u + v < .88:
            return .08, .28
        return (0., .01) if u + v < 1.4 else (-.04, -.12)

    if i == 2:
        # Refraction brightens the bottom cut opposite the lit top edge.
        if y == 0:
            return (.46, .82) if u < .35 else (.18, .43)
        if y == last:
            return (.18, .43) if .5 <= u < 1 else (.08, .18)
        if x == 0 or x == last:
            return -.14, -.29
        if v < .34:
            return .08, .18
        return (0., -.04) if v < .65 else (-.06, -.18)

    # A window above the pane, with a softer falloff at the far edges.
    if x == last or y == last:
        return -.16, -.30
    if x == 0 or y == 0:
        return (.14, .32) if u + v < .68 else (0., -.06)
    if u <= .45 and v <= .34:
        return .34, .75
    if u <= .61 and v <= .46:
        return .14, .32
    return (0., -.06) if v <= .65 else (-.06, -.17)
