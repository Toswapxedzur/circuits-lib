"""Hand-pixelled surface motifs for the joinable baseboard comparison."""

NAMES = ("Square weave", "Broken traces", "Ripples")

# Each stamp sits between four posts. The corners stay clear of the studs.
# Transposing the stamp interchanges horizontal and vertical runs while
# keeping the highlights on the upper left.
_WEAVE = (
    "....m..s....",
    "....l..s....",
    "............",
    "...mmLLmm...",
    "mmml....lmmm",
    "............",
    "...ssssss...",
    "sss......sss",
    "............",
    "....l..s....",
    "....m..s....",
    "....m..s....",
)
_TRACES = (
    "............",
    "............",
    "............",
    ".Lm.........",
    ".llmmm......",
    "...lllm.....",
    "...ssslm....",
    "......slmmm.",
    "..ll...slll.",
    "...sll..s...",
    "....ss......",
    "............",
)
_RIPPLES = (
    "............",
    "............",
    ".....mm.....",
    "...mml......",
    "..ll........",
    "......mLLl..",
    "....mml.....",
    "..lll....ss.",
    ".......ssd..",
    ".....ssd....",
    "............",
    "............",
)
_TONES = {".": 0, "L": -4, "m": -3, "l": -1, "s": 2, "d": 3}


def tone(index, x, z):
    col, u = divmod(x + 6, 12)
    row, v = divmod(z + 6, 12)
    stamp = (_WEAVE, _TRACES, _RIPPLES)[index]
    if index != 2 and (col + row) % 2:
        u, v = v, u
    return _TONES[stamp[v][u]]
