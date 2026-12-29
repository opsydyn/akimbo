"""Cuts the explorer's small pictures from the originals in brand/, on their own pixel grid. Needs Pillow and numpy. Run it only when the art changes."""
from PIL import Image
import numpy as np
from collections import deque
W='brand/logo.png'; M='brand/guns.png'
w=Image.open(W).convert('RGB').resize((276,184),Image.BOX)
a=np.asarray(w).copy(); a[a.sum(2)<36]=0
w=Image.fromarray(a).crop((4,4,274,182)).quantize(40,dither=Image.Dither.NONE); w.save('explorer/art/word.png',optimize=True); print('word',w.size)
m=np.asarray(Image.open(M).convert('RGB')).copy()
Image.fromarray(m).resize((64,64),Image.BOX).quantize(32,dither=Image.Dither.NONE).save('explorer/art/icon.png',optimize=True)
g=m.copy(); g[640:765,412:]=0            # the bar that makes it an A
g=Image.fromarray(g[110:1170,36:618]).resize((65,119),Image.BOX); g=np.asarray(g)
dark=g.sum(2)<48; H,Wd=dark.shape; out=np.zeros_like(dark); q=deque([(y,x) for y in range(H) for x in range(Wd) if (y in (0,H-1) or x in (0,Wd-1)) and dark[y,x]])
for y,x in [(85,34),(83,37)]:
    if dark[y,x]: q.append((y,x))         # through the trigger guard
for s in q: out[s]=True
while q:
    y,x=q.popleft()
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        v,u=y+dy,x+dx
        if 0<=v<H and 0<=u<Wd and dark[v,u] and not out[v,u]: out[v,u]=True; q.append((v,u))
p=Image.fromarray(g).quantize(31,dither=Image.Dither.NONE).convert('RGB')
rgba=np.dstack([np.asarray(p),np.where(out,0,255).astype('uint8')]); Image.fromarray(rgba).quantize(32,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.NONE).save('explorer/art/gun.png',optimize=True)
