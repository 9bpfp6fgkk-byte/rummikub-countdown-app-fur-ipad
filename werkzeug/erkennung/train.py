import jax,jax.numpy as jnp,numpy as np,optax,time,sys,glob,pickle
SPEC=[(3,16,2,1),(16,32,2,1),(32,48,2,1),(48,48,1,1),(48,48,1,2),(48,48,1,1),(48,48,1,2)]
def conv(x,w,b,s,d):
    p=d
    return jax.lax.conv_general_dilated(x,w,(s,s),((p,p),(p,p)),rhs_dilation=(d,d),dimension_numbers=('NHWC','HWIO','NHWC'))+b
def net(P,x):
    for i,(a,b,s,d) in enumerate(SPEC):
        y=conv(x,P[i][0],P[i][1],s,d);y=jax.nn.relu(y);x=x+y if (a==b and s==1) else y
    return jnp.einsum('nhwc,cd->nhwd',x,P[-1][0])+P[-1][1]
def init(k):
    P=[]
    for (a,b,s,d) in SPEC:k,q=jax.random.split(k);P.append((jax.random.normal(q,(3,3,a,b))*np.sqrt(2/9/a)*(.5 if a==b else 1),jnp.zeros(b)))
    return P+[(jax.random.normal(k,(48,15))*.01,jnp.full(15,-4.).at[14].set(0))]
def loss(P,x,h,ig,s):
    o=net(P,x.astype(jnp.float32)/255-.5);p=o[...,:14];h=h.astype(jnp.float32)/255;lp=jax.nn.log_sigmoid(p);ln=jax.nn.log_sigmoid(-p);q=jax.nn.sigmoid(p)
    pos=h>.999
    L=jnp.where(pos,-(1-q)**2*lp,-(1-h)**4*q**2*ln)*ig[...,None]
    n=pos.sum()+1;m=pos.any(-1)
    return L.sum()/n+.3*(jnp.abs(o[...,14]-s)*m).sum()/n
if __name__=='__main__':
    T=float(sys.argv[1]);fs=sorted(glob.glob('d[1-9]*.npz'));D=[np.load(f) for f in fs];X,HH,I,Z=[np.concatenate([d[k] for d in D]) for k in 'xhis'];print(X.shape,flush=True)
    V=[np.load('d0.npz')[k][:128] for k in 'xhis'];B=16
    steps=int(sys.argv[2]);opt=optax.chain(optax.clip_by_global_norm(1.),optax.adamw(optax.warmup_cosine_decay_schedule(0,2e-3,300,steps,2e-5),weight_decay=1e-3))
    P=init(jax.random.PRNGKey(0))
    if len(sys.argv)>3:P=pickle.load(open(sys.argv[3],'rb'))
    S=opt.init(P)
    @jax.jit
    def step(P,S,*b):
        l,g=jax.value_and_grad(loss)(P,*b);u,S=opt.update(g,S,P);return optax.apply_updates(P,u),S,l
    vl=jax.jit(loss);r=np.random.default_rng(1);t=time.time();a=[]
    for i in range(steps):
        j=np.sort(r.integers(0,len(X),B));x=X[j]
        if i%4==1:x=np.clip(x*r.uniform(.8,1.15,(B,1,1,3)),0,255).astype(np.uint8)
        P,S,l=step(P,S,x,HH[j],I[j],Z[j]);a.append(l)
        if i%250==249 or i==20:print(i+1,'%.3f'%np.mean([float(q) for q in a]),'val %.3f'%vl(P,*V),'%ds'%(time.time()-t),flush=True);a=[];pickle.dump(jax.tree.map(np.array,P),open('P.pkl','wb'))
