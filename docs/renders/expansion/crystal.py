"""Two common heights of the two-pin quartz resonator in a sealed metal can."""

NAMES = ('Full height', 'Low profile')

NICKEL = '364459 5A697D 8897A9 B4C2D2 CCD8E2 E4EDF5 F8FDFF'


def draw(b, v, active):
    height, lift = ((11, 2), (5, 1))[v]
    for x in (-4, 4):
        b.box(x, 4, 0, 1, lift, 1, 'steel')
    # Flange at the seam between the can and the pin header.
    y = 4 + lift
    b.box(0, y, 0, 15, 1, 7, NICKEL,
          up=['666665554444444'] * 6 + ['555554444444443'],
          south=['334455433332221'])
    # The narrow end faces step back from the two long sides.
    for x in (-6, 6):
        b.box(x, y + 1, 0, 1, height, 3, NICKEL, up=['5', '4', '4'],
              east=['322'] * (height - 1) + ['211'])
    b.box(0, y + 1, 0, 11, height, 5, NICKEL,
          up='66666655554 44566544444 44565444444 45665444444 45554444443',
          south=['44555444443'] + ['34554333332'] * (height - 2) + ['23443222221'],
          east=['33332'] * (height - 1) + ['22221'])
