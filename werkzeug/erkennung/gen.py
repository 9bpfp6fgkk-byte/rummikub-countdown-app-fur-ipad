import cv2,numpy as np,glob,random,sys,os,math
from PIL import Image,ImageDraw,ImageFont
from multiprocessing import Pool
R=os.path.dirname(os.path.abspath(__file__))+'/ds/rummikub_AI/images/'
S=224;W,H=96,136   # Normgröße eines Steins
CL=[str(i) for i in range(1,14)]+['joker']
def real():
    out=[]
    for f in sorted(glob.glob(R+'separate_initial_images/*.png')):
        im=cv2.imread(f)[:,:,::-1].copy();n=os.path.basename(f).split('_')[0]
        g=cv2.cvtColor(im,cv2.COLOR_RGB2GRAY);sat=im[:,:,2]
        _,m=cv2.threshold(cv2.GaussianBlur(sat,(5,5),0),0,255,cv2.THRESH_OTSU);m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5)))
        c=max(cv2.findContours(m,0,2)[0],key=cv2.contourArea);(x,y),(w,h),a=cv2.minAreaRect(c)
        if w>h:w,h,a=h,w,a-90
        a=(a+90)%180-90
        w-=3;h-=3
        M=cv2.getRotationMatrix2D((x,y),a,1);r=cv2.warpAffine(im,M,im.shape[1::-1],flags=1,borderMode=1)
        r=r[max(0,int(y-h/2)):int(y+h/2),max(0,int(x-w/2)):int(x+w/2)]
        t=cv2.resize(r,(W,H));out.append((t,CL.index(n)))
    return out
FONTS=['/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf','/usr/share/fonts/truetype/liberation/LiberationSansNarrow-Bold.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf']+glob.glob('/usr/share/fonts/**/*arlito-Bold.ttf',recursive=True)+glob.glob('/usr/share/fonts/**/Inter*.tt[cf]',recursive=True)[:1]
FONTS=[f for f in FONTS if os.path.exists(f)]
def drawn(rs):
    b=rs.randint(205,250);base=(b,b-rs.randint(-6,12),b-rs.randint(-10,45))
    im=Image.new('RGB',(W*2,H*2),tuple(max(0,min(255,v)) for v in base));d=ImageDraw.Draw(im)
    col=rs.choice([(25,25,30),(200,25,35),(235,130,20),(25,120,190),(20,150,165),(30,60,150),(90,75,50)])
    k=rs.randrange(14);cx=W;cy=int(2*H*rs.uniform(.3,.5));
    if rs.random()<.5:
        r=rs.randint(52,66);d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=tuple(int(v*.93) for v in im.getpixel((2,2))),width=3)
    if k<13:
        f=ImageFont.truetype(rs.choice(FONTS),rs.randint(80,120));t=str(k+1);x0,y0,x1,y1=d.textbbox((0,0),t,font=f)
        g=Image.new('L',(x1-x0+4,y1-y0+4),0);ImageDraw.Draw(g).text((2-x0,2-y0),t,font=f,fill=255);sx=min(rs.uniform(.75,1.05),150/g.width)
        g=g.resize((int(g.width*sx),g.height));im.paste(col,(cx-g.width//2,cy-g.height//2),g)
    else:
        r=rs.randint(42,64);lw=rs.randint(4,8);
        fl=rs.choice([None,None,col,(255,205,40)]);ln=(25,25,30) if fl else col
        d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=ln,width=lw,fill=fl)
        for s in(-1,1):
            ex=cx+s*r*.38;ey=cy-r*.25;q=rs.randint(4,9);d.ellipse((ex-q,ey-q*.7,ex+q,ey+q*.7),fill=ln if rs.random()<.6 else None,outline=ln,width=3)
            if rs.random()<.6:d.arc((ex-14,ey-22,ex+14,ey+4),200,340,fill=ln,width=4)
        d.line((cx,cy-r*.1,cx-4,cy+r*.18,cx+4,cy+r*.2),fill=ln,width=4)
        d.arc((cx-r*.6,cy-r*.3,cx+r*.6,cy+r*.62),25,155,fill=ln,width=rs.randint(4,8))
        if rs.random()<.25:
            for s in(-1,0,1):d.polygon([(cx+s*r*.6-18,cy-r*.8),(cx+s*r*.6+18,cy-r*.8),(cx+s*r*1.05,cy-r*1.5)],fill=rs.choice([col,(200,25,35),(30,60,150)]))
    im=np.array(im.resize((W,H),3)).astype(np.float32)
    e=np.zeros((H,W),np.float32);e[2:-2,2:-2]=1;e=cv2.GaussianBlur(e,(0,0),2.2);im*= (.72+.28*e)[...,None]
    if rs.random()<.6:
        y=int(H*rs.uniform(.68,.8));im[y:y+14,18:-18]+=cv2.GaussianBlur(np.random.randn(14,W-36).astype(np.float32),(0,0),1.3)[...,None]*28
    return np.clip(im,0,255).astype(np.uint8),k,cy/2/H
REAL=None
def bg(rs):
    r=rs.random();c=np.array([rs.randint(20,235) for _ in range(3)],np.float32);
    if r<.45: # Holz und Neutrales
        v=rs.randint(35,240);c=np.array([v,v*rs.uniform(.62,1),v*rs.uniform(.4,1)],np.float32)
    im=np.ones((S,S,3),np.float32)*c
    a=rs.uniform(0,40);n=cv2.resize(np.random.randn(rs.choice([6,28,112]),rs.choice([4,14,112])).astype(np.float32),(S,S),interpolation=2)
    if rs.random()<.5:n=n.T
    im+=n[...,None]*a*.6
    for _ in range(rs.choice([0,0,2,6])):
        q=[rs.randint(-20,S+20) for _ in range(4)];cl=tuple(rs.randint(0,255) for _ in range(3))
        z=rs.random()
        if z<.4:cv2.line(im,q[:2],q[2:],cl,rs.randint(1,6))
        elif z<.7:cv2.rectangle(im,q[:2],q[2:],cl,rs.choice([-1,2,4]))
        else:cv2.circle(im,q[:2],rs.randint(3,40),cl,rs.choice([-1,2,4]))
    im=np.clip(im,0,255).astype(np.uint8).copy()
    if rs.random()<.12:cv2.putText(im,rs.choice(['ABC','Rummi','xyz','KLM','EF','Uhr']),(rs.randint(0,120),rs.randint(30,S)),rs.randrange(4),rs.uniform(.6,2),tuple(rs.randint(0,255) for _ in range(3)),rs.randint(1,4))
    return im.astype(np.float32)
def scene(seed):
    global REAL
    rs=random.Random(seed);np.random.seed(seed%2**32)
    if REAL is None:REAL=real()
    im=bg(rs);hm=np.zeros((28,28,14),np.float32);ig=np.ones((28,28),np.float32);sz=np.zeros((28,28),np.float32)
    kind=rs.random();t=math.exp(rs.uniform(math.log(32),math.log(84)))
    if kind<.06:t=rs.uniform(105,230)
    elif kind<.1:t=rs.uniform(12,24)
    turn=0
    if .1<=kind<.24:turn=rs.choice([90,180,180,270])
    valid=t>=30 and t<100 and not turn
    ang=rs.gauss(0,8) if rs.random()<.8 else rs.uniform(-25,25);shear=rs.gauss(0,.06);asp=rs.uniform(.8,1.12) if rs.random()<.7 else rs.uniform(.6,.85)
    tint=np.array([rs.uniform(.8,1.1) for _ in range(3)],np.float32);th=t*H/W*asp
    gap=rs.choice([0,0,.02,.1,.5])*t;rows=int(S/th)+3;cols=int(S/(t+gap))+3;rowg=rs.choice([-.25,0,.05,.3,.8])*th
    A=math.radians(ang+turn);ca,sa=math.cos(A),math.sin(A);ox,oy=rs.uniform(-.5,.5)*t,rs.uniform(-.5,.5)*th;dens=rs.choice([.35,.7,1]);rack=rs.random()<.25;rackc=np.array([rs.randint(20,240)]*3,np.float32)*tint;rackh=rs.uniform(.1,.3)
    usereal=rs.random();mess=rs.random()<.25
    for r in range(-rows//2,rows//2+1):
        if rs.random()>max(dens,.5):continue
        for c in range(-cols//2,cols//2+1):
            if rs.random()>dens:continue
            u,v=c*(t+gap)+ox,r*(th+rowg)+oy+rs.gauss(0,.06)*th;da=math.radians(rs.gauss(0,12 if mess else 2));
            if mess:u+=rs.gauss(0,.15)*t
            if usereal<.6 or rs.random()<.25:tile,k=rs.choice(REAL);fy=.36 if k<13 else .385
            else:tile,k,fy=drawn(rs)
            blank=rs.random()<.03
            if blank:tile=np.ones_like(tile)*tile[8,8]
            c2,s2=math.cos(A+da),math.sin(A+da);X=S/2+u*ca-v*sa;Y=S/2+u*sa+v*ca
            def P(a,b): # Steinkoordinaten -> Bild
                a=(a-.5)*t+(b-.5)*shear*th;b=(b-.5)*th;return X+a*c2-b*s2,Y+a*s2+b*c2
            if not(-t<X<S+t and -th<Y<S+th):continue
            dst=np.float32([P(0,0),P(1,0),P(1,1),P(0,1)]);M=cv2.getPerspectiveTransform(np.float32([[0,0],[W,0],[W,H],[0,H]]),dst)
            src=tile.astype(np.float32)*np.float32([rs.uniform(.94,1.05) for _ in range(3)])
            if rs.random()<.12:
                gx,gy=np.meshgrid(np.arange(W),np.arange(H));src+=(np.exp(-((gx-rs.randint(0,W))**2+(gy-rs.randint(0,H))**2)/2/rs.uniform(8,24)**2)*rs.uniform(40,130))[...,None]
            f=W/t
            if f>1.3:src=cv2.GaussianBlur(src,(0,0),f*.42)
            w=cv2.warpPerspective(src,M,(S,S),flags=1);m=cv2.warpPerspective(np.ones((H,W),np.float32),M,(S,S),flags=1)[...,None]
            sh=cv2.GaussianBlur(np.roll(m[...,0],(rs.randint(0,4),rs.randint(-3,4)),(0,1)),(0,0),2)[...,None]
            im=im*(1-.45*sh*(1-m));im=im*(1-m)+w*m
            # verdeckte Vorgänger löschen, dann eintragen
            gy,gx=np.mgrid[0:28,0:28];cov=m[4::8,4::8,0]>.5;hm[cov]=0;sz[cov]=0;ig[cov]=1
            if blank:continue
            px,py=P(.5,fy)
            if turn==180 and k==7:ig[cov]=0
            if not valid:
                if 24<=t<30 or 90<t<130:ig[cov]=0
                continue
            q=np.exp(-((gx+.5-px/8)**2+(gy+.5-py/8)**2)/2/.75**2)
            if min(px,py)<t*.22 or max(px,py)>S-t*.22:ig[q>.02]=0;ig[cov]=0;continue
            hm[...,k]=np.maximum(hm[...,k],q)
            ix,iy=int(px/8),int(py/8)
            if 0<=ix<28 and 0<=iy<28:hm[iy,ix,k]=1;sz[iy,ix]=math.log(t/50)+1e-6
        if rack and valid and rs.random()<.7:
            v=r*(th+rowg)+oy+th*(.5-rackh);L=S;q=[]
            for a,b in((-L,v),(L,v),(L,v+th*.5),(-L,v+th*.5)):q.append((S/2+a*ca-b*sa,S/2+a*sa+b*ca))
            cv2.fillPoly(im,[np.int32(q)],tuple(float(x) for x in rackc))
    im=im*tint
    gx,gy=np.meshgrid(np.linspace(-1,1,S),np.linspace(-1,1,S));im*=(1+gx*rs.uniform(-.25,.25)+gy*rs.uniform(-.25,.25))[...,None]*rs.uniform(.5,1.12)
    if rs.random()<.25:
        p=[rs.randint(-50,S+50) for _ in range(6)];mk=np.zeros((S,S),np.float32);cv2.fillPoly(mk,[np.int32(p).reshape(3,2)],1);im*=(1-cv2.GaussianBlur(mk,(0,0),rs.uniform(1,12))*rs.uniform(.15,.5))[...,None]
    if rs.random()<.5:im=cv2.GaussianBlur(im,(0,0),rs.uniform(.3,1.5 if t>45 else .9))
    im=im+np.random.randn(S,S,3)*rs.uniform(0,7);im=np.clip(im,0,255).astype(np.uint8)
    if rs.random()<.5:im=cv2.imdecode(cv2.imencode('.jpg',im,[1,rs.randint(35,90)])[1],1)
    return im,(hm*255).astype(np.uint8),ig.astype(np.uint8),sz.astype(np.float32)
def init():cv2.setNumThreads(1)
if __name__=='__main__':
    a,n,o=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
    with Pool(4,init) as p:r=p.map(scene,range(a,a+n),chunksize=50)
    np.savez(o,x=np.stack([q[0] for q in r]),h=np.stack([q[1] for q in r]),i=np.stack([q[2] for q in r]),s=np.stack([q[3] for q in r]))
    if a==0:
        cv2.imwrite('kontrolle-R.png',np.hstack([q[0] for q in real()[::3]])[:,:,::-1])
        G=[]
        for q in r[:40]:
            v=q[0].copy()
            for y,x,k in zip(*np.where(q[1]==255)):cv2.putText(v,CL[k][:2],(x*8-4,y*8+18),0,.5,(255,0,255),2)
            G.append(v)
        cv2.imwrite('kontrolle-G.png',np.vstack([np.hstack(G[i:i+8]) for i in range(0,40,8)])[:,:,::-1])
