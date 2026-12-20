"""The two small dipped packages use one body in two colours."""
PARTS = {'film20':('0.02 µF','green',3), 'film100':('0.1 µF','green',3)}


def draw(b,key,v):
    dark = key=='film100'
    body = 'black' if dark else '0A3730 0C5745 107457 0F905E 23AC73 62D899 A2F6B6'
    for x in (-2,2):
        b.box(x,4,0,1,2,1,'steel')
        b.print_on_board(x,0,['q']*5,{'q':'E9F4F3'})
    b.box(0,6,0,7,6,3,body,south='5554443 5444443 4444443 4444432 3333322 2222111')
    b.box(0,12,0,5,1,3,body,up='66654 55544 44433')
