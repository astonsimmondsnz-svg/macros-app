"""Step 1. Projects a scanned body into flat front and back views, one millimetre to a pixel.

Data: BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International.
https://dbarchive.biosciencedbc.jp/en/bodyparts3d/  Put isa_element_parts.txt in bp3d/ and unzip
isa_BP3D_4.0_obj_99.zip into bp3d/obj/ here first. Needs numpy, scipy, pillow and scikit-image.
"""
import numpy as np, glob, os, pickle, colorsys
from PIL import Image, ImageDraw
names={}
for l in open('bp3d/isa_element_parts.txt'):
    a=l.rstrip('\n').split('\t'); names.setdefault(a[2],[]).append(a[1])
mus=set()
for l in open('bp3d/isa_element_parts.txt'):
    a=l.rstrip('\n').split('\t')
    if a[1] in('muscle organ','skeletal muscle organ','zone of muscle organ','muscle','zone of skeletal muscle organ','bone organ','zone of bone organ','long bone','rib','costal cartilage'): mus.add(a[2])
bones={f for f,n in names.items() if any(('bone' in x or x in('rib','hip bone','vertebra','sternum','costal cartilage','skull')) for x in n)}
muscles={f for f,n in names.items() if any('muscle' in x for x in n)}
def load(f):
    V=[];F=[]
    for l in open('bp3d/obj/'+f+'.obj'):
        if l[:2]=='v ':V.append([float(x) for x in l.split()[1:4]])
        elif l[0]=='f':
            p=[int(x.split('/')[0])-1 for x in l.split()[1:]]
            for i in range(1,len(p)-1):F.append([p[0],p[i],p[i+1]])
    return np.array(V),np.array(F)
X0,Z1,W,H=-360,1660,720,1760
def raster(V,F,step=0.6):
    T=V[F];e=np.maximum(np.linalg.norm(T[:,1]-T[:,0],axis=1),np.maximum(np.linalg.norm(T[:,2]-T[:,0],axis=1),np.linalg.norm(T[:,2]-T[:,1],axis=1)))
    n=np.clip(np.ceil(e/step).astype(int),1,200);P=[]
    for k in np.unique(n):
        t=T[n==k];i,j=np.meshgrid(np.arange(k+1),np.arange(k+1));m=i+j<=k;u=(i[m]/k)[None,:,None];v=(j[m]/k)[None,:,None]
        P.append((t[:,0:1]*(1-u-v)+t[:,1:2]*u+t[:,2:3]*v).reshape(-1,3))
    return np.concatenate(P)
if __name__=='__main__':
    out={}
    files=[os.path.basename(p)[:-4] for p in glob.glob('bp3d/obj/*.obj')]
    use=[f for f in files if f in muscles or f in bones or f=='FJ2810']
    print(len(use),len(muscles),len(bones))
    for f in use:
        V,F=load(f)
        if not len(F):continue
        P=raster(V,F);x=((P[:,0]-X0)).astype(int);z=((Z1-P[:,2])).astype(int);ok=(x>=0)&(x<W)&(z>=0)&(z<H);idx=z[ok]*W+x[ok];y=P[ok,1]
        fr=np.full(W*H,1e9,np.float32);np.minimum.at(fr,idx,y);bk=np.full(W*H,-1e9,np.float32);np.maximum.at(bk,idx,y)
        q=np.unique(idx);out[f]=(q,fr[q],bk[q])
    pickle.dump((out,{f:names[f] for f in out},muscles),open('proj.pkl','wb'));print('done',len(out))
