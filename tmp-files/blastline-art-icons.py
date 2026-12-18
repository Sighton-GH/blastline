from pathlib import Path
from PIL import Image, ImageDraw, ImageOps, ImageFont
root=Path('art-staging/codex-blastline')
outdir=root/'runtime';review=root/'review'
master=Image.open(root/'masters/armory-icons.png').convert('RGBA')
pairs=[
 ('reserve','armor','Reserve'),('pierce','spread','Pierce'),('critical','power','Critical'),
 ('taming','spread','Taming Rounds'),('logistics','rate','Logistics'),('veteranize','troops','Veteranize'),
 ('ricochet','spread','Ricochet'),('shock','power','Shock Rounds'),('frost','rate','Frost Rounds')]
resample=Image.Resampling.LANCZOS
icons={}
def alpha_trim(im):
    alpha=im.getchannel('A')
    return im.crop(alpha.point(lambda v:255 if v>=16 else 0).getbbox())
for i,(name,old,label) in enumerate(pairs):
    x=i%3; y=i//3
    tile=alpha_trim(master.crop((x*512,round(y*1024/3),(x+1)*512,round((y+1)*1024/3))))
    sprite=ImageOps.contain(tile,(86,86),resample)
    out=Image.new('RGBA',(96,96));out.alpha_composite(sprite,((96-sprite.width)//2,(96-sprite.height)//2))
    p=outdir/('upgrade-'+name+'.webp')
    if not p.exists():out.save(p,lossless=True,method=6)
    icons[name]=out
report=next(Path('docs/visual-audit/recovery-2026-12-07').glob('devin-stable-route-exact-*'))
def text(board,xy,value,size):
    draw=ImageDraw.Draw(board); font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',size)
    draw.text(xy,value,font=font,fill='#edf6fa')
for label,shot,size in [('phone','portrait-armory.png',31),('desktop','landscape-armory.png',40)]:
    image=Image.open(report/shot).convert('RGB')
    portion=(5,93,385,225) if label=='phone' else (435,75,925,207)
    shot=image.crop(portion)
    out=Image.new('RGB',(700,487),'#172a35')
    text(out,(12,8),label.title()+' armory · '+str(size)+' CSS px shop icons',16)
    out.paste(shot,((700-shot.width)//2,35))
    text(out,(16,180),'Current shared picture → dedicated icon',13)
    for i,(name,old,title) in enumerate(pairs):
        x=14+i%3*228;y=208+i//3*90
        card=ImageDraw.Draw(out)
        card.rounded_rectangle((x,y,x+215,y+76),radius=7,fill='#234255')
        text(out,(x+8,y+5),title,13)
        existing=Image.open('assets/blastline/ui/upgrade-'+old+'.webp').convert('RGBA')
        for k,pic in enumerate((existing,icons[name])):
            icon=ImageOps.contain(pic,(size,size),resample)
            out.paste(icon,(x+41+k*81+(size-icon.width)//2,y+28+(size-icon.height)//2),icon)
        text(out,(x+96,y+39),'→',13)
    out.save(review/('armory-icons-'+label+'.webp'),lossless=True,method=5)
