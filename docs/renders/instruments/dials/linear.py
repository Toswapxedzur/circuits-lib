"""Sliding indices over a five-mark scale, printed at board resolution."""
from face import stamp, pointer

NAMES = ("Short strip", "Upright scale")
STOPS = (9, 7)


def _strip(b, kind):
    # The unit is printed directly on the broad left shoulder. Only the
    # right-hand window is recessed, with the index emerging from its sill.
    b.box(0, 4, 0, 19, 3, 9, "black",
          up=("""
              4444444444444444333
              4444444ppppppppppp4
              4444444pkpkpkpkpkp4
              4444444pkpppkpppkp4
              4444444ppppppppppp4
              4444444ppppppppppp4
              4444444ppppppppppp4
              4444444ppppppppppp4
              3333333333333333322
          """, {"p": "FFF2CC", "k": "253144"}),
          south="4444444333333333332 3333333333333333222 2222222222222222111")
    b.box(-6, 7, 0, 7, 1, 9, "black",
          up=stamp("""
              5555555
              4444444
              4@44444
              4444444
              4444444
              4444444
              4444444
              4444444
              4333333
          """, kind, {}, "FFF9E9"), south="4444443")
    b.box(3.5, 7, -4, 12, 1, 1, "black", up="555444444443")
    b.box(3.5, 7, 4, 12, 1, 1, "black", up="333333333332")
    b.box(9, 7, 0, 1, 1, 7, "black", up="4 3 3 3 3 3 2")
    pointer(b, kind, 4, 7.5, 3.5, 4, 0)


def _upright(b, kind):
    # The left edge carries the graduations. The index travels up the
    # dark vertical slot, leaving a blank column before the unit.
    b.box(0, 4, 0, 15, 3, 15, "amber",
          up=stamp("""
              555555555444444
              5ppppppppppppp4
              5pppppsppppppp4
              5pkkkpsppppppp4
              5pppppsppppppp4
              5pkpppsp@ppppp4
              5pppppsppppppp4
              5pkkkpsppppppp4
              5pppppsppppppp4
              5pkpppsppppppp4
              5pppppsppppppp4
              5pkkkpsppppppp4
              5pppppsppppppp4
              5ppppppppppppp4
              433333333333333
          """, kind, {"p": "FFFCED", "k": "253144", "s": "738292"}),
          south="444443333333332 433333333333322 222222222222211")
    b.box(0, 7, -7, 15, 1, 1, "amber", up="666665555555544")
    b.box(0, 7, 7, 15, 1, 1, "amber", up="544444444444333")
    b.box(-7, 7, 0, 1, 1, 13, "amber", up="6 5 5 5 5 5 5 5 5 4 4 4 4")
    b.box(7, 7, 0, 1, 1, 13, "amber", up="4 4 4 4 4 4 4 4 4 4 3 3 3")
    pointer(b, kind, -0.5, 7.5, -1, 4, -90)


def draw(b, v, kind):
    (_strip, _upright)[v](b, kind)
