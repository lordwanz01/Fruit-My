# flat colour background -> transparent, with the background colour removed from soft edges and glow
import sys,numpy as np
from PIL import Image,ImageFilter
def key(src,kind,warm=None):
    a=np.asarray(Image.open(src).convert('RGB')).astype(float)
    R,G,B=a[...,0],a[...,1],a[...,2]
    K=np.array([255,0,255.]) if kind=='m' else np.array([0,255,0.])
    k=((np.minimum(R,B)-G) if kind=='m' else (G-np.maximum(R,B)))/255
    seed=Image.fromarray(((k>.35)*255).astype('uint8')).filter(ImageFilter.MaxFilter(7))
    k=np.where(np.asarray(seed)>0,np.clip((k-.03)/.91,0,1),0)
    al=1-k; f=(a-k[...,None]*K)/np.maximum(al,.02)[...,None]
    al=np.where(al<.04,0,al)
    if warm:
        x0,y0,x1,y1=warm;m=np.zeros(al.shape,bool);m[y0:y1,x0:x1]=True;m&=(al>0)&(al<.75);f[m]=[255,190,96]
    return Image.fromarray(np.dstack([np.clip(f,0,255),al*255]).astype('uint8'),'RGBA')
def fit(i,w,h,pad):
    i=i.crop(i.getchannel('A').point(lambda v:255*(v>20)).getbbox());s=min((w-2*pad)/i.width,(h-2*pad)/i.height)
    i=i.resize((round(i.width*s),round(i.height*s)),Image.LANCZOS);o=Image.new('RGBA',(w,h));o.alpha_composite(i,((w-i.width)//2,(h-i.height)//2));return o
def rim(i,c=(150,232,255),px=9):
    w,h=i.size;s=.94;j=i.resize((int(w*s),int(h*s)),Image.LANCZOS);o=Image.new('RGBA',i.size);o.alpha_composite(j,((w-j.width)//2,(h-j.height)//2))
    a=o.getchannel('A');g=a.filter(ImageFilter.MaxFilter(px)).filter(ImageFilter.GaussianBlur(2.2)).point(lambda v:int(v*.9))
    b=Image.new('RGBA',i.size,c+(0,));b.putalpha(g);b.alpha_composite(o);return b
if __name__=='__main__':
    # python3 potong-latar.py <gambar> <m|g> <keluar.webp> <lebar> <tinggi> [rim]   m: latar magenta, g: latar hijau
    src,kind,out,w,h=sys.argv[1:6];i=fit(key(src,kind),int(w),int(h),8)
    if 'rim' in sys.argv[6:]:i=rim(i)
    i.save(out,quality=86,method=6)
