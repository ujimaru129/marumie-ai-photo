# 雑誌 Y2K の表紙の文字（白）を 1344×1792 の透明 PNG に描く
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random
F='/tmp/claude-0/-home-user/4e59b631-5ff4-53e7-95b0-ef760e78924e/scratchpad/font/package/files/'
A='/home/user/marumie-ai-photo/app/assets/fonts/'
W,H=1344,1792
WHITE=(255,255,255,255)
def text_img(s, font, sx=1.0, fill=WHITE):
    b=font.getbbox(s); im=Image.new('RGBA',(b[2]-b[0]+8,b[3]-b[1]+8),(0,0,0,0))
    ImageDraw.Draw(im).text((4-b[0],4-b[1]),s,font=font,fill=fill)
    if sx!=1.0: im=im.resize((max(1,int(im.width*sx)),im.height),Image.LANCZOS)
    return im
layer=Image.new('RGBA',(W,H),(0,0,0,0))
def put(im,x,y,anchor='l'):
    if anchor=='r': x=x-im.width
    if anchor=='c': x=x-im.width//2
    layer.alpha_composite(im,(int(x),int(y))); return im.height
inter8=lambda s: ImageFont.truetype(A+'Inter-800ExtraBold.ttf',s)
inter7=lambda s: ImageFont.truetype(A+'Inter-700Bold.ttf',s)
inter5=lambda s: ImageFont.truetype(A+'Inter-500Medium.ttf',s)
bodI=lambda s,w=700: ImageFont.truetype(F+f'bodoni-moda-latin-{w}-italic.woff',s)
# 題字: 横いっぱいの太い MARUMIE
m=text_img('MARUMIE',inter8(400))
m=m.resize((W-40,int(m.height*(W-40)/m.width*1.05)),Image.LANCZOS)
# 題字は人物の後ろに敷くので、別の PNG（y2k-masthead.png）に描く
mast=Image.new('RGBA',(W,H),(0,0,0,0)); mast.alpha_composite(m,(20,22))
ms=Image.new('RGBA',(W,H),(0,0,0,0)); ms.putalpha(mast.split()[3].filter(ImageFilter.GaussianBlur(10)).point(lambda a:int(a*0.45)))
mo=Image.new('RGBA',(W,H),(0,0,0,0)); mo.alpha_composite(ms); mo.alpha_composite(mast)
mo.save('/home/user/marumie-ai-photo/app/assets/brand/y2k-masthead.png',optimize=True)
top=22+m.height
put(text_img('ISSUE 12',inter5(34)),28,top+18)
# 右の見出し（右寄せ）
R=W-48; y=int(H*0.25)
y+=put(text_img('Freer,',bodI(104,800)),R,y,'r')-6
y+=put(text_img('cuter.',bodI(104,800)),R,y,'r')+6
for s in ['THE ME I WANT','TO SHOW']: y+=put(text_img(s,inter7(56),0.72),R,y,'r')+4
y+=64
for s in ['CULTURE','PHOTO','FASHION']: y+=put(text_img(s,inter7(56),0.72),R,y,'r')+4
y+=put(text_img('& music',bodI(80,800)),R,y,'r')
# 下の大見出し（中央）
cx=W//2+60; y=int(H*0.775)
y+=put(text_img('OFF TO MEET',inter5(62),0.9),cx,y,'c')+6
y+=put(text_img('NEW ME',inter8(190),1.0),cx,y,'c')+12
y+=put(text_img("THE ONE I DON'T",inter5(44)),cx,y,'c')+6
put(text_img('KNOW YET',inter5(44)),cx,y,'c')
# 読みやすさのための、ごく薄い影（文字の後ろ）
alpha=layer.split()[3]
sh=Image.new('RGBA',(W,H),(0,0,0,0)); sh.putalpha(alpha.filter(ImageFilter.GaussianBlur(10)).point(lambda a:int(a*0.45)))
out=Image.new('RGBA',(W,H),(0,0,0,0)); out.alpha_composite(sh); out.alpha_composite(layer)
# 左下のバーコード（白い箱）
d=ImageDraw.Draw(out); bx,by,bw,bh=32,H-196,250,120
d.rectangle([bx,by,bx+bw,by+bh+36],fill=WHITE)
random.seed(7); x=bx+14
while x<bx+bw-14:
    w=random.choice([2,3,4,6]); d.rectangle([x,by+12,x+w-1,by+bh],fill=(0,0,0,255)); x+=w+random.choice([2,3,4])
d.text((bx+14,by+bh+4),'4 912345 678904',font=inter5(22),fill=(0,0,0,255))
out.save('/home/user/marumie-ai-photo/app/assets/brand/y2k-cover.png',optimize=True)
print('ok', top)
