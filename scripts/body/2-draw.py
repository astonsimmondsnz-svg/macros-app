"""Step 2. Writes src/ui/body/body.json (outlines) and the four shading pictures."""
from shapes import *
from skimage import measure
import json,io
S=0.25                                           # 4 px to a unit: the figure is about 430 units tall
depth={}
q,a,b=out['FJ2810']
for side,d in(('front',-a),('back',b)):
    D=np.full(W*H,np.nan);D[q]=d;D=half(D);m=np.isnan(D);ix=ni.distance_transform_edt(m,return_distances=False,return_indices=True);depth[side]=D[ix[0],ix[1]]
def path(mask,tol=.9,pull=1/6):
    p=np.pad(mask.astype(float),3);p=ni.gaussian_filter(p,1.1);o=[]
    for c in measure.find_contours(p,.5):
        if len(c)<40:continue
        c=measure.approximate_polygon(c-3,tol)[:-1]
        # drop points that sit almost on top of each other, then run a smooth curve through the rest
        k=[c[0]]
        for t in c[1:]:
            if np.hypot(*(t-k[-1]))>5:k.append(t)
        c=np.array(k)[:,::-1]*S;n=len(c)
        if n<4:continue
        f=lambda v:('%.1f'%v).rstrip('0').rstrip('.').replace('-0','0') if abs(v)<.05 else ('%.1f'%v).rstrip('0').rstrip('.')
        P=lambda p:f(p[0])+' '+f(p[1]);d='M'+P(c[0])
        for i in range(n):
            a,b_,e,g=c[i-1],c[i],c[(i+1)%n],c[(i+2)%n];L=np.hypot(*(e-b_))
            def arm(v):                                # handles never longer than a third of the piece, so corners don't loop
                v=v*pull;l=np.hypot(*v);return v if l<L/3 or l==0 else v*(L/3)/l
            d+='C'+P(b_+arm(e-a))+' '+P(e-arm(g-b_))+' '+P(e)
        o.append(d+'Z')
    return ''.join(o)
def shade(side,sex,L,bs,as_):
    sk=bs|as_;D=depth[side];B=warp_body(D,sex);A=warp_arm(D,sex);use=as_&((L==0)&(ZZ>440)|np.isin(L,[]));
    armz=warp_arm(armskin.astype(int),sex)>0;h=np.where(as_&armz,A,B)
    full=np.concatenate([h[:,::-1],h],1)
    def blend(x,sig,w):
        g=ni.gaussian_filter(x,sig);w=np.concatenate([w[:,::-1],w],1);return x*(1-w)+g*w
    soft=lambda cu,cz,ru,rz:np.clip(1.6-1.6*(((UU-cu)/ru)**2+((ZZ-cz)/rz)**2),0,1)
    full=ni.gaussian_filter(full,7)
    full=blend(full,(26,20),np.clip((270-ZZ)/50,0,1));
    if side=='front':full=blend(full,(34,30),np.exp(-(UU/58)**4-((ZZ-900)/75)**4))
    h=full[:,HW:]
    if sex=='female' and side=='front':
        e=((UU-76)/60)**2+((ZZ-455)/58)**2;h=h+np.where(e<1,30*np.clip(1-e,0,1)**.8,0);h=ni.gaussian_filter(h,5)
    u=np.zeros(h.shape)
    for i in range(1,L.max()+1):
        m=L==i
        if not m.any():continue
        d=ni.distance_transform_edt(m);R=max(d.max(),6);u=np.maximum(u,np.sqrt(np.clip(d*(2*R-d),0,None))*min(1,26/R)*.62)
    d=ni.distance_transform_edt(sk);R=34;d=np.minimum(d,R);u=ni.gaussian_filter(u,2.2)+.5*np.sqrt(d*(2*R-d))
    if side=='front':u=u*(1-.5*np.exp(-(UU/50)**2-((ZZ-910)/60)**2))
    t=h*.55+u
    full=np.concatenate([t[:,::-1],t],1);gz,gx=np.gradient(ni.gaussian_filter(full,1.6));gz,gx=gz[:,HW:],gx[:,HW:]
    n=np.stack([-gx,-gz,np.ones_like(gx)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    l=np.array([-.12,-.5,.86]);l/=np.linalg.norm(l);s=(n@l)/l[2]
    spec=np.clip(n@(np.array([-.06,-.3,.95])/np.linalg.norm([-.06,-.3,.95])),0,1)**18
    dark=np.clip(1-s,0,1)*.78;light=np.clip(s-1,0,1)*.9+spec*.13
    v=light-dark;v[~sk]=0
    a=np.clip(np.abs(v),0,.72);im=np.zeros((H,HW,4),np.uint8);im[...,:3]=np.where(v>0,255,12)[...,None];im[...,3]=(a*255).astype(int)
    e=ni.gaussian_filter(sk.astype(float),1);im[...,3]=(im[...,3]*np.clip(e*2-1,0,1)).astype(int)
    return im
OUT='../../src/ui/body/'
h=H-45
wide=lambda m,a,b,f:round(2*f(np.where(m[z])[0].max() for z in range(a,b) if m[z].any())/h,3)
art={}
for sex in('male','female'):
    art[sex]={}
    for side in('front','back'):
        k,p,L,bs,as_=make(side,sex);sk=bs|as_
        pad=np.concatenate([np.repeat(sk[:,:1],8,1),sk],1)     # runs a little past the middle so the halves overlap
        bd=path(pad,.7);
        pieces=[]
        order=sorted(range(1,len(k)+1),key=lambda i:0)
        for i in order:
            m=L==i
            if m.sum()<420:continue
            m=ni.distance_transform_edt(np.pad(m,((0,0),(1,0)),constant_values=False))[:,1:]>2.1
            d=path(m)
            if d:pieces.append(dict(part=p[i-1],name=k[i-1],d=d))
        im=shade(side,sex,L,bs,as_);Image.fromarray(im).resize((264,1320),Image.LANCZOS).save(OUT+f'{sex}-{side}.webp',quality=60,alpha_quality=62,method=6)
        art[sex][side]=dict(body=bd,pieces=[{k:v for k,v in x.items() if k!='name'} for x in pieces])
        if side=='front':art[sex]['share']=dict(head=wide(bs,20,170,max),neck=wide(bs,200,250,min),shoulders=wide(sk,300,440,max),waist=wide(bs,600,720,min),hips=wide(bs,800,960,max))
json.dump(art,open(OUT+'body.json','w'),separators=(',',':'))
