import pickle,struct,numpy as np,sys
from train import SPEC
P=pickle.load(open('P.pkl','rb'));o=open('../../steine.bin','wb');o.write(struct.pack('<II',0x4b4d5552,len(P)))
for i,(w,b) in enumerate(P):
    if w.ndim==2:w=w[None,None];s,d=1,1
    else:s,d=SPEC[i][2:]
    k,_,a,c=w.shape;w=w.transpose(3,2,0,1).reshape(c,-1);sc=np.abs(w).max(1)/127+1e-12
    q=np.round(w/sc[:,None]).astype(np.int8).tobytes();q+=b'\0'*(-len(q)%4)
    o.write(struct.pack('<5I',k,a,c,s,d)+sc.astype('<f4').tobytes()+b.astype('<f4').tobytes()+q)
o.close()
