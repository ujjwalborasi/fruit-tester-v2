from pathlib import Path
import argparse
import numpy as np
from PIL import Image, ImageOps
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report
import joblib

CLASSES = ['freshapples','freshbanana','freshoranges','rottenapples','rottenbanana','rottenoranges']

def features(image):
    a = np.asarray(ImageOps.exif_transpose(image).convert('RGB').resize((32,32)), dtype=np.float32)/255
    hist = [np.histogram(a[:,:,i], bins=16, range=(0,1))[0]/1024 for i in range(3)]
    return np.concatenate([a.reshape(8,4,8,4,3).mean(axis=(1,3)).ravel(), *hist, a.std(axis=(0,1))])

def train(root):
    x,y=[],[]
    rng=np.random.default_rng(42)
    for label in CLASSES:
        folders=[p for p in root.rglob(label) if p.is_dir()]
        if not folders: raise ValueError(f'Missing class folder: {label}')
        # Prefer official training split when present; avoid mixing official test data.
        folders=[p for p in folders if 'train' in [s.lower() for s in p.parts]] or folders
        files=[p for folder in folders for p in folder.iterdir() if p.suffix.lower() in {'.jpg','.jpeg','.png','.webp'}]
        rng.shuffle(files)
        for p in files[:500]:
            try:
                with Image.open(p) as im: x.append(features(im)); y.append(label)
            except OSError: continue
        print(label, y.count(label), flush=True)
        if y.count(label)<10: raise ValueError('Need at least 10 readable images per class')
    Xtr,Xte,ytr,yte=train_test_split(np.array(x),y,test_size=.2,stratify=y,random_state=42)
    model=RandomForestClassifier(n_estimators=100,n_jobs=-1,random_state=42,class_weight='balanced')
    model.fit(Xtr,ytr)
    print(classification_report(yte,model.predict(Xte)))
    joblib.dump(model,Path(__file__).with_name('model.joblib'))

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('dataset',type=Path); train(p.parse_args().dataset)
