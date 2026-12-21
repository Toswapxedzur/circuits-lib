"""Push-to-reset thermal and exposed trip mechanisms."""
NAMES=('Pop-up reset','Panel mount','Trip bar','Spring contact')


def _popup(b, trip):
    b.box(0,4,0,15,4,7,'black')
    for x in (-6,6):
        b.box(x,8,0,3,1,3,'gold',up='655 111 444')
    b.box(0,8,0,9,5,9,'black')
    b.box(0,13,0,7,1,7,'steel')
    if trip:
        b.box(0,14,0,5,5,5,'red')
    b.box(0,19 if trip else 14,0,5,2,5,'cream',up='66555 55554 54444 44443 44333')


def _panel(b, trip):
    b.box(0,4,0,13,8,7,'cream')
    for x in (-7,7):
        b.box(x,4,0,1,5,3,'copper')
    b.box(0,12,0,13,1,9,'steel')
    for x in (-5.5,5.5):
        b.box(x,13,0,2,1,3,'iron',up='65 11 43')
    b.box(0,13,0,7,2,7,'black')
    if trip:
        b.box(0,15,0,5,3,5,'white')
    b.box(0,18 if trip else 15,0,7,2,5,'red')
    b.box(0,7,4,5,2,1,'red' if trip else 'green')


def _bar(b,trip):
    b.box(0,4,0,17,3,7,'iron')
    for x in (-6,6):
        b.box(x,7,0,5,4,7,'black')
        b.box(x,11,0,3,1,3,'steel',up='655 111 444')
    b.box(0,7,0,7,2,5,'black')
    if trip:
        b.box(0,9,0,5,5,5,'red')
    b.box(0,14 if trip else 9,0,7,2,5,'blue')
    for x in (-2,0,2):
        b.box(x,16 if trip else 11,0,1,1,5,'blue')


def _spring(b,trip):
    b.box(0,4,0,17,2,7,'white')
    for x in (-6,6):
        b.box(x,6,0,3,3,5,'iron')
        b.box(x,9,0,3,1,3,'gold')
    b.box(0,6,0,5,3,5,'black')
    b.box(0,9,0,3,5 if trip else 1,3,'red')
    b.box(0,14 if trip else 10,0,15,1,3,'copper')
    b.box(0,15 if trip else 11,0,5,3,5,'red')


def draw(b,v,on):
    (_popup,_panel,_bar,_spring)[v](b,on)
