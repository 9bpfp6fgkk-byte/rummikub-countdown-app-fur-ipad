# Prüfzeilen aus fremden Fotos: (Datei, Mitte x,y, Drehung in Grad (cw), Breite, Höhe, Sollwerte)
from PIL import Image,ImageOps
import os
D=os.path.dirname(os.path.abspath(__file__))+'/ds/'
H=D+'Rummikub-helper/sample_photos/';N=D+'NilRummikub/RummykubReader/rummySearch/'
k=1280/388
C=[(H+'28.jpg',90,212,-3,115,75,[7,13,6,2]),(H+'28.jpg',191,205,3,115,75,[8,1,12,6]),(H+'28.jpg',297,225,-19,145,85,[8,9,12,2,13]),(H+'28.jpg',201,146,15,95,70,[11,5,12]),(H+'28.jpg',230,95,36,115,70,[3,4,8,13]),
(H+'36.jpg',130,65,-8,115,70,[9,12,7,3]),(H+'36.jpg',254,72,19,95,70,[1,8,1]),(H+'36.jpg',118,136,-22,90,65,[5,6,2]),(H+'36.jpg',215,130,-17,95,65,[5,12,5]),(H+'36.jpg',325,152,3,110,65,[13,8,1,2]),(H+'36.jpg',192,190,-5,95,65,[11,13,6]),(H+'36.jpg',105,228,3,115,75,[6,4,12,8]),(H+'36.jpg',249,227,-4,90,65,[11,13,12]),(H+'36.jpg',335,220,-15,95,65,[12,6,2]),
(H+'40.jpg',214,38,10,80,60,['J',8,8]),(H+'40.jpg',305,96,-4,80,60,[3,9,8]),(H+'40.jpg',146,130,-5,110,60,[1,13,10,9,2]),(H+'40.jpg',159,178,-6,130,60,[3,8,11,5,12,4]),
(H+'58.jpg',205,30,2,95,65,[12,12,12]),(H+'58.jpg',291,45,4,110,65,[10,13,13,8]),(H+'58.jpg',202,99,-4,115,65,[6,3,8,5]),(H+'58.jpg',285,145,-3,90,65,[12,13,8]),(H+'58.jpg',106,177,-7,95,65,[4,7,3]),(H+'58.jpg',201,240,3,115,65,[3,11,6,5]),
(H+'27.jpg',172,318,2,80,55,[12,5,8]),(H+"27.jpg",45,230,88,150,60,[12,10,12,4,3]),
(N+'all_black_tiles.jpg',114,219,90,290,75,[9,10,11,12,13]),(N+'all_black_tiles.jpg',181,212,90,310,70,[1,2,3,4,5,6,7]),
(D+'rummikub-vision/figures/hero_before_after.jpg',0,0,0,0,0,None)]
def crops():
    for f,x,y,a,w,h,l in C:
        if not w: continue
        im=ImageOps.exif_transpose(Image.open(f)).convert('RGB');s=max(im.size)/(388 if im.width>im.height else 377)
        # Kachelblatt: 14px Kopfzeile bereits abgezogen
        x,y,w,h=x*s,y*s,w*s,h*s;r=im.rotate(a,center=(x,y),resample=3)
        yield r.crop((int(x-w/2),int(y-h/2),int(x+w/2),int(y+h/2))),l
if __name__=='__main__':
    S=Image.new('RGB',(1500,1500));i=0
    for c,l in crops():
        c.thumbnail((370,185));S.paste(c,(i%4*375,i//4*187));i+=1
    S.save('kontrolle.png')
