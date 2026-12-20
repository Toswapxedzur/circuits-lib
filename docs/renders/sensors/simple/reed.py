"""Small open-contact reed switches. All dimensions are in board pixels."""

NAMES = ("Bare leads", "Silver leaf", "Amber seals", "Ribbon contacts",
         "Raised tube", "Ceramic chip", "Long glass", "Upright glass")
STOPS = [8, 6, 8, 7, 8, 5, 8, 4]

# A bright reflection at the rear edge leaves a nearly clear view of the tips.
CLEAR = "2060899A 3891B267 60C9EB49 9DEBFA20 B9F4FF52 DBFAFFA2 F7FFFFE0"
SMOKE = "102C5EAF 1D518B99 3582AB68 74B6E436 96E3FF60 CEEFFF96 F6FFFFDC"


def _tube(b, width, y, height, depth, glass=CLEAR):
    rim = "56665" + "4" * (width - 8) + "554"
    clear = "4" + "3" * (width - 2) + "2"
    lip = "5444" + "2" * (width - 6) + "41"
    foot = "1" + "2" * (width - 2) + "0"
    b.box(0, y, 0, width, height, depth, glass,
          up=[rim] + [clear] * (depth - 2) + [lip],
          south=[lip] + [clear] * (height - 2) + [foot],
          east=["4" * depth] + ["2" * depth] * (height - 2) + ["1" * depth])


def _leaves(b,width,y,metal,*,rise=0,ribbon=1,lap=3,tips=None):
    # Thin ribbons meet the end seals. The elevated pair overlaps in plan.
    length=(width+lap)//2
    for s in (-1,1):
        row='345'+'4'*(length-5)+('pp' if tips else '66')
        inner='23'+'3'*(length-4)+('qq' if tips else '44')
        if s==1:
            row,inner=row[::-1],inner[::-1]
        rows=[row] if ribbon==1 else [row,inner]
        if tips:
            rows=(rows,dict(p=tips[0],q=tips[1]))
        z=0 if rise==2 else s*(ribbon+1)/2
        b.box(s*(width-lap)/4,y+.5+(rise if s==-1 else 0),z,
              length,0,ribbon,metal,up=rows)


def _leads(b,start,y,stop=8):
    for s in (-1,1):
        b.box(s*stop,4,0,1,y-3,0,"steel",south=['5']*(y-4)+['4'])
        b.box(s*(start+stop-1)/2,y,0,stop-start,1,0,"steel",south='4'*(stop-start))


def _bare(b):
    _leads(b, 7, 6)
    for s in (-1, 1):
        b.box(s * 6, 6, 0, 1, 1, 3, "iron", up="5 4 3")
    _leaves(b, 11, 6, "iron")
    _tube(b, 13, 5, 3, 5)


def _silver(b):
    b.box(0, 4, 0, 11, 1, 5, "black", up="33333333332 22222222221 11111111111 22222222221 22222222221")
    for s in (-1, 1):
        b.box(s * 6.5, 4, 0, 2, 4, 5, "steel",
              up="65 54 54 43 33", south="54 43 33 22")
    _leaves(b, 11, 6, "steel", lap=5)
    _tube(b, 11, 5, 3, 5, SMOKE)


def _amber(b):
    _leads(b, 6, 6)
    for s in (-1, 1):
        b.box(s * 5, 5, 0, 1, 4, 5, "amber", up="6 5 4 4 3", south="4 3 3 2")
    _leaves(b, 9, 6, "iron", rise=1, tips=("FFF0A4", "E8AA41"))
    _tube(b, 9, 5, 4, 5)


def _ribbon(b):
    for s in (-1, 1):
        b.box(s * 7, 4, 0, 1, 3, 5, "copper", up="6 5 4 4 3", south="4 3 2")
    _leaves(b, 13, 5, "iron", ribbon=2, tips=("F6FCFF", "ADCDDE"))
    _tube(b, 13, 4, 3, 7)


def _raised(b):
    _leads(b, 7, 8)
    for s in (-1, 1):
        b.box(s * 6, 7, 0, 1, 3, 3, "black", up="5 4 3", south="4 3 2")
    _leaves(b, 11, 7, "steel", rise=2, ribbon=2)
    _tube(b, 11, 6, 5, 5, SMOKE)


def _chip(b):
    b.box(0, 4, 0, 9, 1, 7, "white", south="444443332")
    for s in (-1, 1):
        b.box(s * 5.5, 4, 0, 2, 3, 7, "steel",
              up="65 54 44 54 54 43 33", south="44 43 32")
    _leaves(b, 9, 6, "copper", ribbon=2)
    _tube(b, 9, 5, 3, 7)


def _long(b):
    for s in (-1, 1):
        b.box(s * 8, 4, 0, 1, 3, 3, "steel", up="6 5 4", south="4 3 2")
    _leaves(b, 15, 6, "iron", lap=5, tips=("FFE999", "DCA935"))
    _tube(b, 15, 5, 3, 5)


def _upright(b):
    # The upper return bends down outside the glass. Show the leaf overlap in elevation.
    b.box(0, 4, 0, 9, 1, 3, "black", south="433333222")
    b.box(-1, 5, 0, 5, 1, 3, "black")
    b.box(-1, 6, 0, 5, 9, 3, SMOKE,
          up="65554 54333 44442", south=["54444"]+["43332"]*7+["32221"])
    b.box(-2, 6, 0, 1, 6, 0, "gold", south="6 5 4 4 3 3")
    b.box(0, 9, 0, 1, 6, 0, "steel", south="3 3 4 4 5 6")
    b.box(-1, 15, 0, 5, 1, 3, "black", up="55444 44333 33332")
    b.box(2, 17, 0, 4, 0, 1, "steel", up="6654")
    b.box(0, 16, 0, 1, 1, 0, "steel",south="5")
    b.box(4, 5, 0, 1, 12, 0, "steel", south="5 4 4 3 3 3 4 4 4 3 3 2")


def draw(b, v):
    (_bare, _silver, _amber, _ribbon, _raised, _chip, _long, _upright)[v](b)
