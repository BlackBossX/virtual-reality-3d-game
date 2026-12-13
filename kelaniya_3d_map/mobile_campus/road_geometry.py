"""Small dependency-free 2D polygon operations for the campus road union."""
import math
EPS=1e-7
def cross(a,b):return a[0]*b[1]-a[1]*b[0]
def sub(a,b):return (a[0]-b[0],a[1]-b[1])
def area(poly):return sum(cross(a,b) for a,b in zip(poly,poly[1:]+poly[:1]))/2
def clean(poly):
 out=[]
 for p in poly:
  p=tuple(p[:2])
  if not out or math.dist(p,out[-1])>EPS:out.append(p)
 if len(out)>1 and math.dist(out[0],out[-1])<EPS:out.pop()
 return out if len(out)>=3 and abs(area(out))>EPS else []
def inside(p,poly):
 hit=False;x,y=p
 for a,b in zip(poly,poly[1:]+poly[:1]):
  if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
 return hit
def split(poly,a,b):
 positive=[];negative=[];v=sub(b,a)
 for p,q in zip(poly,poly[1:]+poly[:1]):
  dp=cross(v,sub(p,a));dq=cross(v,sub(q,a))
  if dp>=-EPS:positive.append(p)
  if dp<=EPS:negative.append(p)
  if dp*dq< -EPS*EPS:
   t=dp/(dp-dq);r=(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t);positive.append(r);negative.append(r)
 return clean(positive),clean(negative)
def subtract(poly,clip):
 if area(clip)<0:clip=list(reversed(clip))
 remaining=poly;out=[]
 for a,b in zip(clip,clip[1:]+clip[:1]):
  if not remaining:break
  remaining,exterior=split(remaining,a,b)
  if exterior:out.append(exterior)
 return out
def bounds(poly):return (min(p[0] for p in poly),min(p[1] for p in poly),max(p[0] for p in poly),max(p[1] for p in poly))
def overlap(a,b):return not(a[2]<b[0]-EPS or b[2]<a[0]-EPS or a[3]<b[1]-EPS or b[3]<a[1]-EPS)
def disjoint_union(convex):
 accepted=[];prior=[]
 for poly in convex:
  poly=clean(poly)
  if not poly:continue
  if area(poly)<0:poly.reverse()
  pieces=[poly];box=bounds(poly)
  for clip,cb in prior:
   if not overlap(box,cb):continue
   pieces=[part for piece in pieces for part in subtract(piece,clip)]
   if not pieces:break
  accepted+=pieces;prior.append((poly,box))
 return accepted

def boundary(polygons):
 # Split all crossing/collinear edges. Only edges separating asphalt and grass survive.
 edges=[(a,b) for p in polygons for a,b in zip(p,p[1:]+p[:1]) if math.dist(a,b)>EPS];out={}
 boxes=[bounds(p) for p in polygons]
 def covered(p):return any(bb[0]-EPS<=p[0]<=bb[2]+EPS and bb[1]-EPS<=p[1]<=bb[3]+EPS and inside(p,poly) for poly,bb in zip(polygons,boxes))
 def key(p):return tuple(round(v,5) for v in p)
 for a,b in edges:
  v=sub(b,a);length=math.hypot(*v);cuts=[0.,1.];ll=length*length
  for c,d in edges:
   w=sub(d,c);den=cross(v,w);q=sub(c,a)
   if abs(den)>EPS:
    t=cross(q,w)/den;u=cross(q,v)/den
    if -EPS<=t<=1+EPS and -EPS<=u<=1+EPS:cuts.append(max(0,min(1,t)))
   elif abs(cross(q,v))<EPS*length:
    for p in [c,d]:
     t=sum(x*y for x,y in zip(sub(p,a),v))/ll
     if EPS<t<1-EPS:cuts.append(t)
  cuts=sorted(set(round(t,9) for t in cuts))
  for t0,t1 in zip(cuts,cuts[1:]):
   if (t1-t0)*length<1e-5:continue
   p=(a[0]+v[0]*t0,a[1]+v[1]*t0);q=(a[0]+v[0]*t1,a[1]+v[1]*t1);mid=((p[0]+q[0])/2,(p[1]+q[1])/2);n=(-v[1]/length*.0005,v[0]/length*.0005)
   left=covered((mid[0]+n[0],mid[1]+n[1]));right=covered((mid[0]-n[0],mid[1]-n[1]))
   if left==right:continue
   if not left:p,q=q,p
   out[(key(p),key(q))]=(p,q)
 return list(out.values())

def cells(poly,spacing=4):
 pieces=[poly]
 for axis in [0,1]:
  lo=min(p[axis] for p in poly);hi=max(p[axis] for p in poly)
  for i in range(math.floor(lo/spacing)+1,math.ceil(hi/spacing)):
   c=i*spacing;a=(c,0) if axis==0 else (0,c);b=(c,1) if axis==0 else (-1,c)
   parts=[]
   for p in pieces:
    plus,minus=split(p,a,b)
    if plus:parts.append(plus)
    if minus:parts.append(minus)
   pieces=parts
 return pieces

def ribbon(points,width):
 out=[];r=width/2
 for a,b in zip(points,points[1:]):
  v=sub(b,a);l=math.hypot(*v);n=(-v[1]/l*r,v[0]/l*r)
  out.append([(a[0]+n[0],a[1]+n[1]),(a[0]-n[0],a[1]-n[1]),(b[0]-n[0],b[1]-n[1]),(b[0]+n[0],b[1]+n[1])])
 for x,y in points:out.append([(x+math.cos(i*math.tau/12)*r,y+math.sin(i*math.tau/12)*r) for i in range(12)])
 return out
