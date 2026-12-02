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
put(m,20,22)
top=22+m.height
put(text_img('ISSUE 12',inter5(34)),28,top+18)
# 右の見出し（右寄せ）
R=W-48; y=int(H*0.25)
n=text_img('10',bodI(150,800)); mh=text_img('must-',bodI(60,600)); hv=text_img('have',bodI(60,600))
blk=Image.new('RGBA',(n.width+12+max(mh.width,hv.width),n.height),(0,0,0,0)); blk.alpha_composite(n,(0,0)); blk.alpha_composite(mh,(n.width+12,8)); blk.alpha_composite(hv,(n.width+12,8+mh.height-4))
y+=put(blk,R,y,'r')+2
for s in ['FASHION ITEMS','FOR WINTER']: y+=put(text_img(s,inter7(58),0.72),R,y,'r')+4
y+=60
y+=put(text_img('K-POP',bodI(96,800)),R,y,'r')+4
for s in ['RELEASES TO','ANTICIPATE']: y+=put(text_img(s,inter7(58),0.72),R,y,'r')+4
y+=60
y+=put(text_img('THE ART OF',inter7(50),0.72),R,y,'r')+2
y+=put(text_img('SLOW',bodI(96,800)),R,y,'r')+2
y+=put(text_img('LIVING',inter7(58),0.72),R,y,'r')
# 下の大見出し（中央）
cx=W//2+60; y=int(H*0.78)
y+=put(text_img('ONE ON ONE',inter5(66),0.9),cx,y,'c')+6
y+=put(text_img('IT GIRL',inter8(190),1.0),cx,y,'c')+12
y+=put(text_img('STYLE, MUSIC',inter5(44)),cx,y,'c')+6
put(text_img('& WHAT\'S NEXT',inter5(44)),cx,y,'c')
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
