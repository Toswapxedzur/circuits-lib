"""The mechanical orange drive socket. Axle A runs along Z at (0,20)."""
from materials import ORANGE


def seat(b):
    for s in (-1,1):
        b.box(0,16 if s<0 else 22,0,8,2,5,ORANGE,
              south='43333332 32222221' if s<0 else '66555443 55444332')
        b.box(s*3,18,0,2,4,5,ORANGE,
              south='54 54 43 43' if s<0 else '43 33 32 32')
