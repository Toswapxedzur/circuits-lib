"""Precast concrete. Local x runs along a slab, d from the sky edge down.
Staggered patches of aggregate, chipped lips and aligned casting joints.
All coordinates are model pixels.
"""
CAST='343D4D 565C68 787E87 989B9C B8B9B5 D6D6CA F3EEDF'
MARKS=(
 ('...++++++','..++++++.', '++++.....'),
 ('---....','------.','..-----'),
 ('..+++','++++.'),
 ('..----','----..'),
 ('++++....','..++++++','.....+++'),
 ('..+++....','..+++++++','++++++...','+++......'),
 ('----.....','-------..','....-----','......---'),
 ('..---','---..'),
)
PLANS=(
 ((2,2,0),(13,4,3),(16,1,2),(6,5,7)),
 ((2,4,2),(7,1,4),(3,1,3),(14,4,1)),
 ((3,2,1),(12,1,0),(8,5,2),(17,5,7)),
 ((2,1,2),(5,4,0),(12,2,7),(16,3,2)),
 ((4,4,3),(2,1,4),(14,3,0),(17,1,7)),
 ((1,3,0),(10,4,7),(15,1,1),(8,1,3)),
)
def mark(index,a,b):
    tile=MARKS[index]
    if 0<=b<len(tile) and 0<=a<len(tile[0]):
        return {'+':1,'-':-1,'.':0}[tile[b][a]]
    return 0

def stone(u,d,h,flat,wall=False):
    x=u%24
    bay=u//24
    value=3 if wall else 4
    pattern=(flat*5+bay*7+flat//3+int(wall)*2)%len(PLANS)
    if wall and d>=h-2:value-=1
    if d==h-1:value-=1
    if d==0:value+=1
    if x==0:return 1 if wall else 2
    if x==1:return min(6,value+1)
    if x==23 and d in (0,1,h-1):value-=1
    if d==0 and (x in (4,5,6) or 14<=x<=17):value+=1
    if d==1 and x in (5,6):value+=1
    if d==h-2 and 9<=x<=11:value-=1
    for left,top,index in PLANS[pattern]:
        delta=mark(index,x-left,d-top)
        if delta:
            value+=delta
            break
    if wall:
        value+=mark((5,6,4,6,0,1)[pattern],x-3,d-7)
        value+=mark((7,2,0,2,7,4)[pattern],x-14,d-7)
    return min(6,max(0,value))
