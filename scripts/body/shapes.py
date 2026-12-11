"""Cuts the projected scan into the muscles the app tracks and fits it to a man's and a woman's measurements.

Widths come from ANSUR II, the US Army's public body survey, using its leaner people with bigger arms: shoulders are
about 0.28 of height for men and 0.27 for women, waist 0.16, hips 0.185 and 0.205.
"""
import pickle,numpy as np,sys
from PIL import Image,ImageDraw
from scipy import ndimage as ni
W,H,HW=720,1760,352
out,names,muscles=pickle.load(open('proj.pkl','rb'))
def half(a):return a.reshape(H,W)[:,360-HW:360][:,::-1]      # column u = distance from the middle
skin=np.zeros(W*H,bool);skin[out['FJ2810'][0]]=1;skin=ni.binary_fill_holes(half(skin))
def ids(side):
    best=np.full(W*H,1e9);im=np.full(W*H,-1);fs=[f for f in out if f!='FJ2810' and not any('platysma' in n for n in names[f])]
    for i,f in enumerate(fs):
        q,a,b=out[f];d=a if side=='front' else -b;m=d<best[q];best[q[m]]=d[m];im[q[m]]=i
    im=half(im);r=np.empty(im.shape,object);t=np.array(fs+['']);return t[im]
# name -> (part, files). Order doesn't matter.
COMMON={'sidedelt':('sidedelt','FJ1467'),
 'tib':(None,'FJ1439 FJ1406 FJ1408 FJ1410 FJ1409 FJ1411'),'sart':(None,'FJ1434'),'tfl':(None,'FJ1438')}
FRONT={**COMMON,'pecup':('chest','FJ1447'),'pec':('chest','FJ1464 FJ1446'),'frontdelt':('frontdelt','FJ1468'),'bilong':('biceps','FJ1478'),'bishort':('biceps','FJ1512'),'brach':('biceps','FJ1486'),
 'tri':('triceps','FJ1477 FJ1479 FJ1480'),'brachiorad':('forearmback','FJ1487 FJ1490 FJ1489'),'flex1':('forearmfront','FJ1496 FJ1474 FJ1516 FJ1499'),'flex2':('forearmfront','FJ1502 FJ1473 FJ1518 FJ1475 FJ1497'),
 'obl':('obliques','FJ1452'),'serr':(None,'FJ1459 FJ1451'),'scm':(None,'FJ1595'),'rf':('quads','FJ1433'),'vl':('quads','FJ1442'),'vm':('quads','FJ1443'),'add':(None,'FJ1402 FJ1427 FJ1421 FJ1403 FJ1422 FJ1431 FJ1401'),
 'calfin':('calves','FJ1397 FJ1437 FJ1414'),}
BACK={**COMMON,'reardelt':('reardelt','FJ1513'),'infra':('upperback','FJ1500 FJ1508'),'teres':('upperback','FJ1507'),'rhom':('upperback','FJ1536 FJ1537 FJ1506'),'trilong':('triceps','FJ1479 FJ1480'),'trilat':('triceps','FJ1477'),
 'ext1':('forearmback','FJ1492 FJ1490 FJ1487 FJ1489 FJ1491'),'ext2':('forearmback','FJ1472 FJ1517 FJ1485'),'fcu':('forearmfront','FJ1518 FJ1473 FJ1475'),
 'obl':('obliques','FJ1452'),'gmax':('glutes','FJ1418'),'gmed':('glutes','FJ1419'),'bf':('hamstrings','FJ1395 FJ1444'),'st':('hamstrings','FJ1436 FJ1435'),'vl':('quads','FJ1442'),'add':(None,'FJ1421 FJ1403'),
 'galat':('calves','FJ1394'),'gamed':('calves','FJ1397'),'sol':('calves','FJ1437 FJ1415 FJ1429 FJ1414')}
P=lambda s:[tuple(map(float,q.split(','))) for q in s.split()]
# The scan has no separate latissimus, upper/lower trapezius surface or rectus abdominis, so these are placed on its bones and neighbours.
DRAW={'front':[('traf','upperback','42,232 56,256 76,272 112,287 150,301 118,307 84,303 62,312 50,300'),
  ('ser1',None,'112,470 136,448 152,446 152,474 126,494 110,496'),('ser2',None,'110,500 126,497 152,478 152,510 126,530 109,530'),('ser3',None,'109,534 126,533 152,514 152,540 132,560 112,562'),
  ('ab1','abs','2,484 22,490 44,505 64,508 68,530 66,552 40,558 2,556'),('ab2','abs','2,556 40,558 66,552 69,580 67,612 40,620 2,619'),('ab3','abs','2,619 40,620 67,612 69,640 66,674 42,686 2,687'),
  ('ab4','abs','2,687 42,686 66,674 66,716 56,768 36,822 16,862 2,868')],
 'back':[('lat','lats','12,440 60,452 104,462 150,436 152,470 148,540 134,608 112,660 90,694 76,704 54,648 32,572 12,505'),
  ('trap','upperback','2,196 30,200 38,220 50,248 80,272 118,288 158,303 146,318 104,334 70,350 54,384 36,446 18,508 2,552'),
  ('low','lowerback','2,552 10,530 16,506 32,572 54,648 77,704 64,716 50,738 28,772 12,800 2,806')]}
ARM={'sidedelt','frontdelt','reardelt','bilong','bishort','brach','tri','trilong','trilat','brachiorad','flex1','flex2','ext1','ext2','fcu'}
ZZ,UU=np.mgrid[0:H,0:HW].astype(float)
def poly(pts):
    im=Image.new('L',(HW*4,H*2));ImageDraw.Draw(im).polygon([(x*4,y*2) for x,y in pts],fill=255);return np.array(im.resize((HW,H),Image.BOX))>127
interp=lambda xs,v:np.interp(v,[a for a,_ in xs],[b for _,b in xs])
def labels(side):
    T=FRONT if side=='front' else BACK;idm=ids(side);keys=list(T);L=np.zeros((H,HW),int)
    for i,k in enumerate(keys):L[np.isin(idm,T[k][1].split())]=i+1
    parts=[T[k][0] for k in keys]
    for n,p,s in DRAW[side]:
        keys.append(n);parts.append(p);m=poly(P(s));soft=[keys.index(k)+1 for k in('sidedelt','reardelt','frontdelt','scm') if k in keys]
        if n=='traf':m&=~np.isin(L,[keys.index('scm')+1])
        if n in('lat','trap'):m&=~np.isin(L,soft)
        if n.startswith('ser'):m&=np.isin(L,[keys.index(k)+1 for k in('obl','serr')])|(L==0)
        if n.startswith('ab'):m&=~np.isin(L,[keys.index('pec')+1])
        L[m]=len(keys)
    return keys,parts,L
# arm: everything on the far side of the armpit line
armline=interp([(0,400),(285,400),(300,172),(330,160),(400,155),(440,156),(470,152),(560,150),(700,160),(780,168),(860,178),(1010,178),(1011,400)],ZZ[:,0])[:,None]
armskin=skin&(UU>armline)
def clean(L,n,sigma):
    best=np.zeros(L.shape);r=np.zeros(L.shape,int)
    for i in range(n+1):
        g=ni.gaussian_filter((L==i).astype(float),sigma);m=g>best;best[m]=g[m];r[m]=i
    return r
def grow(L,sk,far,margin):
    d,ix=ni.distance_transform_edt(L==0,return_indices=True);g=L[ix[0],ix[1]];ok=(d<far)&(ni.distance_transform_edt(sk)>margin)
    return np.where(L>0,L,np.where(ok,g,0))*(ni.distance_transform_edt(sk)>margin)
# ---- shape of each sex. height -> multiplier on distance from the inner edge of the body or leg
SHAPE={'male':dict(w=[(0,1.02),(200,1.02),(240,1.06),(300,1.04),(380,1.07),(460,1.09),(540,1.06),(620,1.0),(690,.97),(760,.94),(850,.93),(930,.95),(1000,1.07),(1150,1.08),(1260,1.03),(1400,1.1),(1520,1.04),(1640,1.0),(1760,1.0)],arm=dict(t=[(0,1.12),(120,1.16),(230,1.1),(320,1.14),(430,1.04),(520,1.0),(760,1.0)],du=9,dz=2,long=1)),
 'female':dict(w=[(0,1.0),(180,.96),(235,.9),(300,.89),(400,.9),(480,.9),(560,.89),(640,.9),(700,.96),(760,1.02),(850,1.05),(930,1.06),(1050,1.06),(1180,1.04),(1260,1.0),(1400,1.06),(1520,1.0),(1640,.95),(1760,.95)],arm=dict(t=[(0,1.0),(120,1.02),(230,.97),(320,1.0),(430,.93),(520,.93),(760,.93)],du=-16,dz=0,long=.985))}
S0=np.array([190.,330.]);S1=np.array([268.,860.]);AX=(S1-S0)/np.linalg.norm(S1-S0);PR=np.array([AX[1],-AX[0]])   # along, outward
inner=np.zeros(H)
for z in range(H):
    r=np.where(skin[z]&~armskin[z])[0];inner[z]=r.min() if len(r) else 0
inner[:880]=0;inner=ni.gaussian_filter1d(inner,6)
def samp(A,u,z):
    ui,zi=np.rint(u).astype(int),np.rint(z).astype(int);ok=(ui>=0)&(ui<HW)&(zi>=0)&(zi<H);r=np.zeros(u.shape,A.dtype);r[ok]=A[zi[ok],ui[ok]];return r
def warp_body(A,sex):
    w=interp(SHAPE[sex]['w'],ZZ[:,0])[:,None];i=inner[:,None];return samp(A,np.where(UU<i,np.where(i>1,UU,0),i+(UU-i)/w),ZZ)
def warp_arm(A,sex):
    a=SHAPE[sex]['arm'];du,dz=UU-S0[0]-a['du'],ZZ-S0[1]-a['dz'];v=(du*AX[0]+dz*AX[1])/a['long'];o=du*PR[0]+dz*PR[1];o=o/np.interp(v,[q for q,_ in a['t']],[q for _,q in a['t']])
    return samp(A,S0[0]+v*AX[0]+o*PR[0],S0[1]+v*AX[1]+o*PR[1])
def make(side,sex):
    keys,parts,L=labels(side)
    if sex=='female' and side=='front':
        c=keys.index('pec')+1;m=(((UU-78)/68)**2+((ZZ-458)/62)**2<1)&(UU>6)&(ZZ>400);L[m&~np.isin(L,[keys.index(k)+1 for k in('frontdelt','bishort','bilong','pecup')])]=c
    armk=[keys.index(k)+1 for k in ARM if k in keys];body=np.where(np.isin(L,armk),0,L)
    bsk=skin&~(armskin&(ZZ>436));arm=np.where(np.isin(L,armk),L,0);ask=armskin|np.isin(L,armk)
    # stop at wrist and ankle
    v=(UU-S0[0])*AX[0]+(ZZ-S0[1])*AX[1];o=(UU-S0[0])*PR[0]+(ZZ-S0[1])*PR[1]
    arm[v>470-(o/34)**2*26]=0;body[ZZ>(1600 if side=='front' else 1620)]=0
    if 'sart' in keys:body[(body==keys.index('sart')+1)&(ZZ>1262)]=0
    for k in('rf','vl','vm','add'):
        if k in keys:body[(body==keys.index(k)+1)&(ZZ>1275)]=0
    if side=='front':body[(body==keys.index('scm')+1)&(ZZ<232)]=0
    body=grow(body,bsk,13,6);arm=grow(arm,ask,12,5);mid=(UU-inner[:,None]-45)/38;body[ZZ>1600-mid**2*26]=0
    if side=='front':body[((UU-inner[:,None]-60)**2/30**2+(ZZ-1280)**2/27**2)<1]=0
    n=len(keys);b=warp_body(body,sex);bs=warp_body(bsk.astype(int),sex)>0;a=warp_arm(arm,sex);as_=warp_arm(ask.astype(int),sex)>0
    b=clean(b,n,5);a=clean(a,n,4);bs=ni.gaussian_filter(bs.astype(float),3)>.5;as_=np.where(ZZ>850,ni.gaussian_filter(as_.astype(float),1.6),ni.gaussian_filter(as_.astype(float),3))>.5
    b[as_&(a==0)&(ZZ>440)]=0;b=np.where(a>0,a,b);b[~(bs|as_)]=0
    b[UU<1.2]=0
    for i in range(1,n+1):
        c,m=ni.label(b==i)
        for j in range(1,m+1):
            if (c==j).sum()<(1500 if keys[i-1]=='calfin' else 420):b[c==j]=0
    ear=(((UU-(80 if sex=='male' else 77)+(ZZ-128)*.12)/8.5)**2+((ZZ-128)/23)**2)<1
    bs=bs|ear
    return keys,parts,b,bs,as_
