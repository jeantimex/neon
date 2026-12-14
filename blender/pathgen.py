import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
import json
p,a=np.radians([16,-10])
s,c=np.sin(p),np.cos(p)
R=np.array([[np.cos(a),np.sin(a),0],[-np.sin(a)*s,np.cos(a)*s,c],[np.sin(a)*c,-np.cos(a)*c,s]])
f=4700
cam=R.T@np.array([-10,818,f])
def ray(x,y):return R.T@np.array([x-2128,1197-y,-f])
def at(x,y,d):
 v=ray(x,y)
 return cam+v*((d-cam[1])/v[1])
def proj(pt):
 x,y,z=R@(pt-cam);return np.round([2128-x*f/z,1197+y*f/z],1)
if __name__=='__main__':
 for xx in [-95,95]:
  for z in [0,400,600,770]:print(xx,z,proj((xx,0,z)))
 for x,y in [(1125,775),(1540,570),(1740,900),(2430,830),(3080,743),(2740,310)]:
  print(x,y,at(x,y,-200).round(), proj(at(x,y,-200)+[0,200,0]))
P=[];marks=[]
def add(*pts):
 for x,y,*depth in pts:P.append(at(x,y,depth[0] if depth else -130))
def mark(i):marks.append([len(P)-1,i])
# Matched sockets and upright legs, centered on the turned pedestal.
half_spacing=90.5
def leg(sign):
 return [np.array([sign*x,0.,z]) for x,z in
         [(half_spacing,480),(half_spacing,610),(half_spacing,710),(108,788),(162,855),(272,913)]]
P.extend(leg(-1)[:3])
mark(0)
P.extend(leg(-1)[3:])
add((1300,904,28),(1210,847,40),(1180,773,42),(1215,713,43),(1310,671,44),(1470,624,44),(1524,603,17),(1547,586,-54))
mark(1)
add((1541,553,-108),(1490,530),(1370,520),(1260,548),(1170,628),(1133,728),(1144,865),(1218,976),(1330,1030),(1450,1024),(1531,985),(1551,932),(1529,883),(1458,850),(1378,833),(1352,823,-105),(1347,815,-64))
mark(0)
add((1376,824,-15),(1450,834,2),(1650,865,1),(1726,869,-23),(1749,898,-83))
mark(2)
add((1726,901,-121),(1670,838),(1645,749),(1660,665),(1712,604),(1786,583),(1860,608),(1910,670),(1925,755),(1896,842),(1846,892,-120),(1826,896,-78))
mark(0)
add((1848,860,-8),(1910,849,17),(2040,851,17),(2100,857,-10),(2122,889,-83))
mark(3)
add((2094,877,-124),(2051,790),(2043,697),(2070,610),(2120,566),(2183,557),(2251,593),(2290,675),(2293,753),(2263,818),(2216,866,-119),(2193,871,-79))
mark(0)
add((2211,837,-16),(2260,837,18),(2380,822,18),(2420,816,-20),(2430,835,-85))
mark(1)
add((2405,859,-126),(2340,951),(2339,1025),(2385,1085),(2472,1111),(2567,1086),(2630,1024),(2650,936),(2620,879),(2544,845),(2517,812),(2507,769),(2426,710),(2393,645),(2408,573),(2464,525),(2534,522),(2584,566),(2592,622),(2562,672),(2525,692,-91),(2513,696,-48))
mark(0)
add((2527,703,2),(2598,750,30),(2653,786,21),(2679,826,-46))
mark(4)
add((2701,837,-103),(2735,823),(2756,741),(2771,528),(2772,399),(2759,339,-124),(2741,310,-86))
mark(0)
add((2734,322,-22),(2770,385,25),(2910,560,37),(2942,594,2),(2953,615,-55))
mark(2)
add((2986,622,-111),(3030,600),(3068,524),(3053,482),(3010,461),(2959,478),(2903,551),(2865,658),(2878,749),(2934,809),(3007,818),(3066,787),(3082,748,-105),(3075,737,-56))
mark(0)
add((3028,749,4),(2920,812,26))
P.extend(reversed(leg(1)))
t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]
curve=CubicSpline(t,P,bc_type='natural')
u=np.linspace(0,t[-1],int(t[-1]/3))
A=curve(u)
from scipy.ndimage import gaussian_filter1d
blur=gaussian_filter1d(A,9,axis=0,mode='nearest')
w=np.interp(u,t[[0,3,14,26,29,66,69,87,90,110,114,-4,-1]],[0,0,.4,.1,1,1,.1,.12,1,1,.12,0,0])
A+=(blur-A)*w[:,None]
for sign,dist in [(-1,u),(1,u[-1]-u)]:
 mask=dist<=230
 A[mask,0]=sign*half_spacing
 A[mask,1]=0
 A[mask,2]=480+dist[mask]
v=np.gradient(A,u,axis=0)
np.seterr(divide="ignore")
radius=np.linalg.norm(v,axis=1)**3/np.linalg.norm(np.cross(v,np.gradient(v,u,axis=0)),axis=1)
r=np.interp(u,t,[np.interp(proj(pt)[0],[1120,1570,1920,2300,2630,3090],[39,37,36,33,29,27]) if pt[2]>970 else 34 for pt in P])
for i in range(len(P)-1):
 z=radius[(u>=t[i])&(u<t[i+1])].min()
 if z<38:print('bend',i,proj(P[i]),round(z))
pairs=cKDTree(A).query_pairs(84,output_type='ndarray')
i,j=pairs.T
d=np.linalg.norm(A[i]-A[j],axis=1)-r[i]-r[j]
seen=set()
for k in np.argsort(d):
 if d[k]>0:break
 if j[k]-i[k]<40:continue
 key=tuple(np.searchsorted(t,u[[i[k],j[k]]]))
 if key not in seen:print('clash',key,proj(A[i[k]]),proj(A[j[k]]),round(d[k]));seen.add(key)
json.dump([A.tolist(),r.tolist(),[[int(np.searchsorted(u,t[k])),i] for k,i in marks],P and np.array(P).tolist()],open('tube.json','w'))
