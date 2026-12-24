import json,sys
sys.path.insert(0,'.')
from crops import crops,D
from PIL import Image,ImageOps
L=[]
for i,(c,l) in enumerate(crops()):
    c.save(f'val/{i:02}.jpg',quality=92);L.append([f'{i:02}.jpg',l])
R=D+'rummikub_AI/images/prediction_test/'
for n,f,l in(('t1','lined_up.jpg',[10,11,12,13,10,10,10,11,12,13]),('t2','pred_pic.jpg',[7,8,9,10,4,4,4,9,10,11,12])):
    im=ImageOps.exif_transpose(Image.open(R+f)).convert('RGB');im.thumbnail((1600,1600));im.save(f'val/{n}.jpg');L.append([n+'.jpg',l])
# gedreht aufgenommene Fotos
for n,a in(('00',90),('16',180),('22',270)):
    Image.open(f'val/{n}.jpg').rotate(a,expand=True).save(f'val/{n}r.jpg');L.append([f'{n}r.jpg',dict((x[0],x[1]) for x in L)[n+'.jpg']])
json.dump([[f,[14 if v=='J' else v for v in l]] for f,l in L],open('val/labels.json','w'));print(len(L),sum(len(l) for _,l in L))
