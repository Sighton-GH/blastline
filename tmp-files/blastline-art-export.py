from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import json, math
root=Path('art-staging/codex-blastline')
masters, runtime, review=[root/name for name in ('masters','runtime','review')]
R=Image.Resampling.LANCZOS
def raw(name): return Image.open(masters/(name+'.png')).convert('RGBA')
def trim(im,cut=12,extra=3):
    alpha=im.getchannel('A')
    box=alpha.point(lambda v:255 if v>=cut else 0).getbbox()
    if not box: raise ValueError('empty alpha')
    x,y,X,Y=box
    return im.crop((max(0,x-extra),max(0,y-extra),min(im.width,X+extra),min(im.height,Y+extra)))
def cell(im,col,row,cols,rows):
    return im.crop((round(col*im.width/cols),round(row*im.height/rows),round((col+1)*im.width/cols),round((row+1)*im.height/rows)))
def fit(im,w,h,fill=False):
    if fill:return im.resize((w,h),R)
    return ImageOps.contain(im,(w,h),R)
def save(name,im):
    p=runtime/(name+'.webp')
    if not p.exists(): im.save(p,lossless=True,method=6)
    return Image.open(p).convert('RGBA')
def over(center,im,pivot,x,y,width,height=None,angle=0,alpha=1):
    w=max(1,round(width)); h=max(1,round(height if height is not None else im.height*width/im.width))
    tile=im.resize((w,h),R)
    if alpha < 1:tile.putalpha(tile.getchannel('A').point(lambda n:round(n*alpha)))
    if angle:
        size=math.ceil(2*math.hypot(w,h))+2
        aligned=Image.new('RGBA',(size,size)); mid=size//2
        aligned.alpha_composite(tile,(round(mid-w*pivot[0]),round(mid-h*pivot[1])))
        tile=aligned.rotate(angle,resample=Image.Resampling.BICUBIC,center=(mid,mid)); pivot=(mid/size,mid/size);w=h=size
    center.alpha_composite(tile,(round(x-w*pivot[0]),round(y-h*pivot[1])))
def font(size):
    return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',size)
def header(out,xy,text,size=16):
    ImageDraw.Draw(out).text(xy,text,font=font(size),fill='#edf6fa')
def compare(name,before,after,box,label,subtitle):
    pieces=[before.crop(box),after.crop(box)]
    width=pieces[0].width;height=pieces[0].height
    out=Image.new('RGB',(max(width*2+30,670),height+90),'#172a35')
    header(out,(10,8),label,16);header(out,(10,30),subtitle,12)
    for i,p in enumerate(pieces):
        x=(out.width-(width*2+10))//2+i*(width+10); header(out,(x,54),['Current','Candidate composite'][i],13);out.paste(p,(x,76))
    out.save(review/(name+'.webp'),lossless=True,method=4)

boat=save('boat-hull',fit(trim(raw('boat-hull')),128,248,True))
ramps={}
for i,state in enumerate(('closed','down')):
    obj=trim(cell(raw('boat-ramp'),i,0,2,1),30,1)
    obj=fit(obj,88,[23,88][i],True)
    layer=Image.new('RGBA',(96,96));layer.alpha_composite(obj,(4,4))
    ramps[state]=save('boat-ramp-'+state,layer)
water=raw('boat-water')
layers={}
for name,region,maxsize,low in [('wake',(0,0,1024,754),(128,144),5),('foam',(0,755,1024,1100),(112,48),7),('shadow',(0,1105,1024,1536),(64,112),5)]:
    layers[name]=save('boat-'+name,fit(trim(water.crop(region),low,4),*maxsize))

names=['rifle','ordnance','hostile-shell','reflected-shot']
cores={}; trails={}
for i,name in enumerate(names):
    units=[(18,64),(40,76),(54,70),(36,66)][i]
    cores[name]=save('shot-'+name+'-core',fit(trim(cell(raw('projectile-cores'),i%2,i//2,2,2),30,2),*units))
    units=[(27,60),(46,72),(45,68),(40,64)][i]
    trails[name]=save('shot-'+name+'-trail',fit(trim(cell(raw('projectile-trails'),i%2,i//2,2,2),7,3),*units))
effects=['squad-hit','plate-block','muzzle-flash','shell-impact']
atlases={}
for col,name in enumerate(effects):
    source=[trim(cell(raw('combat-impacts'),col,row,4,3),10,3) for row in range(3)]
    scale=56/max(max(i.size) for i in source)
    out=Image.new('RGBA',(192,64))
    for row,sprite in enumerate(source):
        obj=sprite.resize((round(sprite.width*scale),round(sprite.height*scale)),R)
        y=54-obj.height if name=='muzzle-flash' else (64-obj.height)//2
        out.alpha_composite(obj,(row*64+(64-obj.width)//2,y))
    atlases[name]=save('fx-'+name,out)

for label in ('phone','desktop'):
    def cap(name):return Image.open('/tmp/blastline-art-'+label+'-'+name+'.png').convert('RGBA')
    data=json.load(open('/tmp/blastline-art-'+label+'.json'))
    base=cap('base'); current=base.copy();current.alpha_composite(cap('currentBoats'))
    after=base.copy()
    for b in data['boats']:
        x,y,beam=b['x'],b['screenY'],b['beam']; dock=b['phase']=='unloading'
        over(after,layers['wake'],(.5,.94),x,y+beam*.2,beam*(1.05 if dock else 1.5),beam*(1.3 if dock else 3.0),alpha=.38 if dock else .75)
        over(after,layers['shadow'],(.5,.5),x,y+beam*.24,beam*1.17,beam*2.15,alpha=.75)
        over(after,boat,(.5,.5),x,y,beam,beam*2.40)
        over(after,ramps['down' if dock else 'closed'],(.5,4/96),x,y+beam*.94,beam*.74)
        over(after,layers['foam'],(.5,.5),x,y+beam*(1.43 if dock else 1.22),beam*.70,beam*.18,alpha=.75)
    # Crops preserve CSS pixels and both water channels.
    box=(0,202,390,651) if label=='phone' else (190,30,1170,345)
    compare('boats-'+label,current,after,box,'Landing craft on the '+label+' bridge','Left inbound and right unloading. Cropped at 1 CSS px per sheet pixel.')
    after=base.copy()
    for shot in data['positions']:
        head,tail,name=shot['head'],shot['tail'],shot['name']; x,y=head['x'],head['y']
        width=max(1.0,2*shot['pixelRadius'])
        core=cores[name]
        # Review art only. Keep the projected collision diameter for the transverse extent.
        height=width*({'rifle':3.4,'ordnance':1.65,'hostile-shell':1.15,'reflected-shot':1.12}[name])
        angle=0 if shot['vy']<0 else 180
        length=max(height*.8,math.hypot(x-tail['x'],y-tail['y']))
        over(after,trails[name],(.5,.13),x,y,width*1.1,length,angle,.50)
        over(after,core,(.5,.5),x,y,width,height,angle)
    box=(62,484,328,687) if label=='phone' else (463,222,901,454)
    compare('projectiles-'+label,cap('currentShots'),after,box,'Projectile cores on the '+label+' bridge','Left to right   Rifle / Ordnance / hostile shell / reflection. Actual collision widths.')
    fx=base.copy()
    for i,name in enumerate(effects):
        art=atlases[name].crop((64,0,128,64)); anchor=(.5,54/64 if name=='muzzle-flash' else .5)
        x=(.30+i*.13)*base.width; y=(.83 if label=='phone' else .75)*base.height
        size=[24,28,18,34][i]*(1.15 if label=='desktop' else 1)
        over(fx,art,anchor,x,y,size,size)
    box=(50,582,340,778) if label=='phone' else (328,414,1034,642)
    compare('impacts-'+label,base,fx,box,'Impact effect scale on the '+label+' bridge','Left to right   Squad hit / plate block / muzzle / shell impact. Peak art on identical scene.')
