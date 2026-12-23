"""Train on CIFAR-10 binary batch 1. Run from airdex with Python, numpy and scikit-learn."""
import sys,json
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, confusion_matrix

def features(images):
    # Same 4x4 spatial bins and unsigned gradients as aircraft.ts
    rgb=images.reshape(-1,3,32,32).astype(float)/255
    gray=rgb.mean(axis=1)
    dx=gray[:,1:-1,2:]-gray[:,1:-1,:-2]
    dy=gray[:,2:,1:-1]-gray[:,:-2,1:-1]
    mag=np.hypot(dx,dy)
    angle=np.floor(np.arctan2(dy,dx)*8/np.pi+.5).astype(int)%8
    hist=np.zeros((len(rgb),4,4,8))
    for k in range(8):
        out=np.pad(mag*(angle==k),((0,0),(1,1),(1,1)))
        hist[:,:,:,k]=out.reshape(-1,4,8,4,8).sum(axis=(2,4))
    hist=np.sqrt(hist/(.5+hist.sum(axis=3,keepdims=True)))
    return np.c_[hist.reshape(len(rgb),-1),rgb.reshape(-1,3,4,8,4,8).mean(axis=(3,5)).reshape(len(rgb),-1)]

data=np.fromfile(sys.argv[1],dtype=np.uint8,count=3073*10000).reshape(10000,3073)
x=features(data[:,1:])
y=data[:,0]==0
model=LogisticRegression(C=1,class_weight='balanced',max_iter=500).fit(x[:8000],y[:8000])
p=model.predict_proba(x[8000:])[:,1]
print('ROC AUC',roc_auc_score(y[8000:],p))
for threshold in [.25,.5,.75,.95]:
    print(threshold,confusion_matrix(y[8000:],p>=threshold))
with open('supabase/functions/ingest/weights.json','w') as f:
    json.dump(dict(bias=model.intercept_[0],weights=model.coef_[0].round(7).tolist()),f)
