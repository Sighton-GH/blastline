from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps,ImageEnhance
from math import hypot,ceil
import json, sys
root=Path('art-staging/codex-blastline')
masters, runtime, review=[root/name for name in ('masters','runtime','review')]
captures=Path('/tmp/blastline-raster-phase2')
R=Image.Resampling.LANCZOS
metadata={}
imgs={}
def cell(atlas, i, cols, rows):
    x=i%cols;y=i//cols
    return atlas.crop((round(x*atlas.width/cols),round(y*atlas.height/rows),
        round((x+1)*atlas.width/cols),round((y+1)*atlas.height/rows)))
def raw(name):
    return Image.open(masters/(name+'.png')).convert('RGBA')
def fitted(im,bounds):
    return ImageOps.contain(im,bounds,R)
def trim(im, threshold=12, margin=3):
    alpha=im.getchannel('A').point(lambda v:255 if v>=threshold else 0)
    box=alpha.getbbox()
    if not box:raise RuntimeError('sprite has no content')
    x,y,X,Y=box
    return im.crop((max(0,x-margin),max(0,y-margin),min(im.width,X+margin),min(im.height,Y+margin)))
def stage(name, im, master, pivot, footprint=None, frame=None, role='test'):
    path=runtime/(name+'.webp')
    a=im.getchannel('A').point(lambda n:0 if n<=3 else n)
    im.putalpha(a)
    if not path.exists():
        im.save(path,lossless=True,method=6)
        path.chmod(0o644)
    im=Image.open(path).convert('RGBA');imgs[name]=im
    entry={'source':f'masters/{master}.png','dimensions':list(im.size),'pivotPx':list(pivot),'reviewStatus':role}
    if footprint:entry['reviewCss']=footprint
    if frame:entry['frames']=frame
    metadata['runtime/'+path.name]=entry
    return im
def layer(name,group,i,cols,rows,limit,where=(.5,.5),css=None,threshold=10,role='test'):
    sample=fitted(trim(cell(raw(group),i,cols,rows),threshold),limit)
    pivot=(round(sample.width*where[0]),round(sample.height*where[1]))
    return stage(name,sample,group,pivot,css,role=role)
def atlas(name,group,parts,cols,rows,pivot=(32,32),css=None,role='test'):
    source=raw(group)
    seq=[trim(cell(source,i,cols,rows),10) for i in parts]
    scale=min(1,56/max(max(s.size) for s in seq))
    canvas=Image.new('RGBA',(64*len(seq),64))
    for j,img in enumerate(seq):
        img=img.resize((max(1,round(img.width*scale)),max(1,round(img.height*scale))),R)
        offset_y=(64-img.height)//2 if pivot[1]==32 else pivot[1]-img.height
        canvas.alpha_composite(img,(j*64+(64-img.width)//2,offset_y))
    return stage(name,canvas,group,pivot,css,{'tile':[64,64],'order':['onset','peak','fade']},role=role)
def tex(name):
    return Image.open(runtime/(name+'.webp')).convert('RGBA')
def draw(at,img,x,y,w,h=None,pivot=(.5,.5),angle=0,alpha=1):
    w=max(1,round(w));h=max(1,round(h if h is not None else w*img.height/img.width))
    tile=img.resize((w,h),R)
    if alpha < 1:tile.putalpha(tile.getchannel('A').point(lambda v:round(v*alpha)))
    if angle:
        big=ceil(2*hypot(w,h))+4; mid=big//2
        aligned=Image.new('RGBA',(big,big)); aligned.alpha_composite(tile,(round(mid-w*pivot[0]),round(mid-h*pivot[1])))
        tile=aligned.rotate(angle,resample=Image.Resampling.BICUBIC,center=(mid,mid));w=h=big;pivot=(mid/big,mid/big)
    at.alpha_composite(tile,(round(x-w*pivot[0]),round(y-h*pivot[1])))
def pv(name):
    im=imgs[name]; key=metadata['runtime/'+name+'.webp']; p=key['pivotPx']
    dims=key.get('frames',{}).get('tile',im.size)
    return p[0]/dims[0],p[1]/dims[1]
def pick(name,frame=1):
    im=imgs[name]; entry=metadata['runtime/'+name+'.webp']
    return im.crop((64*frame,0,64*(frame+1),64)) if 'frames' in entry else im
def txt(c,xy,s,fs):
    ImageDraw.Draw(c).text(xy,s,font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',fs),fill='#eef5f7')
def compare(id,before,after,box,title,sub,headings=('Current','Raster candidate composite')):
    a,b=[p.crop(box) for p in (before,after)]
    w,h=a.size;c=Image.new('RGB',(max(680,2*w+30),h+88),'#172a35')
    txt(c,(12,7),title,16);txt(c,(12,31),sub,11)
    anchor=(c.width-2*w-10)//2
    for i,im in enumerate((a,b)):
        x=anchor+i*(w+10)
        txt(c,(x,53),headings[i],12);c.paste(im,(x,72))
    file=review/(id+'.webp');c.save(file,lossless=True,method=4);file.chmod(0o644)
def batch(master,f):
    if (masters/(master+'.png')).exists():f()
def hostile():
    for i,n in enumerate(('enemy-rifle','suppression','artillery')):
        layer('shot-'+n+'-core','p2-hostile-fire',i,3,2,(46,68),css='2 × projected radius',threshold=20)
        layer('shot-'+n+'-trail','p2-hostile-fire',i+3,3,2,(38,83),(.5,.13),css='native streak duration',threshold=7)
def contacts():
    for i,n in enumerate(('critical','pierce','ricochet','shock-arc','frost','taming')):
        role='test' if n!='shock-arc' else 'Needs paired-contact alignment'
        layer('fx-ammo-'+n,'p2-ammo-impact',i,3,2,((112,61) if n=='shock-arc' else (70,70)),css=[18,18,20,'endpoint distance',23,24][i],threshold=8,role=role)
def hit_vfx():
    for i,n in enumerate(('enemy-muzzle','artillery-muzzle','protection','light-ground-hit')):
        atlas('fx-'+n,'p2-hit-motion',[i,i+4,i+8],4,3,(32,54 if i<2 else 32),[16,27,28,22][i])
def warnings():
    for i,n in enumerate(('warn-suppression-chevron','warn-artillery-ground','warn-strafe-mark','fx-ground-scorch','fx-impact-smoke','fx-debris-spark')):
        if i==0:
            grid=cell(raw('p2-warning-ground'),0,3,2)
            area=trim(grid,12)
            # The master has a stack of chevrons. Take the first full V and leave the rest in the original.
            mark=fitted(trim(area.crop((0,0,area.width,round(area.height*.31))),15), (54,43))
            stage(n,mark,'p2-warning-ground',(round(mark.width*.5),round(mark.height*.55)),18)
            continue
        layer(n,'p2-warning-ground',i,3,2,((115,62) if i==1 else (84,78)),css=[18,42,30,25,22,18][i],threshold=6)
def extra_fx():
    for i,n in enumerate(('reserve-redeploy','arrival-reinforcement','frenzy-edge','debris-red-armor','debris-steel','boss-defeat-embers')):
        layer('fx-'+n,'p2-battlefield',i,3,2,(90,68),css=[42,23,53,12,12,34][i],threshold=9)
def mods():
    for i,n in enumerate(('critical','frost','shock','taming','frost-shock','frenzy')):
        layer('shot-mod-'+n+'-core','p2-special-ammo',i,3,2,(20,48),css='parent projectile diameter',threshold=20)
def boss_fx():
    atlas('fx-boss-defeat-wave','p2-boss-defeat-fx',[0,1,2],3,2,css='ground-projected; outside collision logic')
    atlas('fx-boss-defeat-shards','p2-boss-defeat-fx',[3,4,5],3,2,css='scaled to dying boss')
def rig():
    for i,n in enumerate(('torso','arm-left','arm-right','leg-left','leg-right','emitter')):
        layer('rig-reaper-'+n,'p2-reaper-rig',i,3,2,(102,128),[(.5,.55),(.48,.13),(.52,.13),(.5,.12),(.5,.12),(.5,.65)][i],css='sprite rig only',role='Rig study, attachment unverified')
def high_chevron():
    layer('warn-suppression-chevron-bright','p2-warning-chevron-high-contrast',1,3,1,(74,39),(.5,.53),18,threshold=16)
def tex_warnings():
    for i,n in enumerate(('suppression','artillery')):
        layer('warn-'+n+'-lane','p2-lane-textures',i,2,1,(48,192),css='warp to existing lane coverage',threshold=5)
for group,fn in [('p2-hostile-fire',hostile),('p2-ammo-impact',contacts),('p2-hit-motion',hit_vfx),('p2-warning-ground',warnings),('p2-battlefield',extra_fx),('p2-special-ammo',mods),('p2-boss-defeat-fx',boss_fx),('p2-reaper-rig',rig),('p2-lane-textures',tex_warnings),('p2-warning-chevron-high-contrast',high_chevron)]:
    batch(group,fn)
old=tex('shot-ordnance-core').resize((4,9),R)
a=old.getchannel('A')
ord_mip=ImageEnhance.Brightness(old.convert('RGB')).enhance(1.43).convert('RGBA');ord_mip.putalpha(a)
stage('shot-ordnance-core-micro',ord_mip,'projectile-cores',(2,4.5),'use below 3 CSS px without changing projected core width')
old=tex('shot-rifle-core')
stage('shot-rifle-core-micro',old.resize((3,9),R),'projectile-cores',(1.5,4.5),'use below 2 CSS px without changing projected core width')
(review/'raster-candidate-manifest.json').write_text(json.dumps(metadata,indent=2)+'\n')
groups=[
('ammo impacts',['fx-ammo-'+x for x in ('critical','pierce','ricochet','shock-arc','frost','taming')]),
('launch and protection',['fx-'+x for x in ('enemy-muzzle','artillery-muzzle','protection','light-ground-hit','ground-scorch','impact-smoke')]),
('battlefield feedback',['fx-'+x for x in ('reserve-redeploy','arrival-reinforcement','frenzy-edge','debris-red-armor','debris-steel','boss-defeat-embers')]),
('special ammo cores',['shot-mod-'+x+'-core' for x in ('critical','frost','shock','taming','frost-shock','frenzy')])]
for view in ('phone','desktop'):
    data=json.loads((captures/(view+'.json')).read_text()); assert not data['errors'],data['errors']
    def cap(s):return Image.open(captures/(view+'-'+s+'.png')).convert('RGBA')
    phone=view=='phone';w=data['width'];h=data['height']
    target=cap('clean')
    mapping={'rifle':('rifle-core-micro','rifle',3.0),'ordnance':('ordnance-core','ordnance',1.7),
      'ordinary-hostile':('enemy-rifle-core','enemy-rifle',1.6),'suppression':('suppression-core','suppression',1.5),
      'heavy-shell':('artillery-core','artillery',1.15),'reflected-shot':('reflected-shot-core','reflected-shot',1.2)}
    if 'shot-artillery-core' in imgs:
        for shot in data['projectiles']:
            head=shot['head']; tail=shot['tail']; core,trail,ratio=mapping[shot['name']]
            x,y=head['x'],head['y']
            width=2*shot['radius']; height=width*ratio
            alpha=.45 if shot['vy']>0 else .60
            angle=180 if shot['vy']>0 else 0
            draw(target,tex('shot-'+trail+'-trail'),x,y,width*.98,max(height*.8,hypot(x-tail['x'],y-tail['y'])),(.5,.13),angle,alpha)
            draw(target,tex('shot-'+('ordnance-core-micro' if shot['name']=='ordnance' and width<3 else core)),x,y,width,height,angle=angle)
        box=(69,466,321,663) if phone else (441,219,928,442)
        compare('raster-hostile-fire-'+view,cap('projectiles'),target,box,'Friendly and hostile projectiles · '+view,
            'Left to right   rifle / Ordnance / hostile rifle / suppression / heavy artillery / reflection.')
    if 'warn-artillery-ground' in imgs:
        a0=cap('warnings');a1=a0.copy(); coords=data['warnings']
        for mark in coords['suppression']:
            n='warn-suppression-chevron-bright' if 'warn-suppression-chevron-bright' in imgs else 'warn-suppression-chevron';draw(a1,imgs[n],mark['x'],mark['y'],2*max(4,20*mark['scale']),pivot=pv(n),alpha=.85)
        for name,ident,size in [('shell','warn-artillery-ground',41),('strafe','warn-strafe-mark',25)]:
            m=coords[name];draw(a1,imgs[ident],m['x'],m['y'],size if phone else size*1.25,pivot=pv(ident),alpha=.92)
        box=(63,374,328,736) if phone else (430,155,943,485)
        compare('raster-warning-'+view,a0,a1,box,'Attack cues on the true warned lanes · '+view,
            'Raster markers shown over the existing lane bounds. Safe lane stays open.')
    if 'fx-boss-defeat-wave' in imgs:
        n='fx-boss-defeat-wave'; fg=cap('defeat'); pos=data['defeat'];x,y=pos['x'],pos['y']
        staged=fg.copy();draw(staged,pick(n),x,y,125 if phone else 160,45 if phone else 58,pivot=pv(n),alpha=.82)
        n='fx-boss-defeat-shards';draw(staged,pick(n),x+12,y-22,82 if phone else 110,62 if phone else 80,pivot=pv(n),alpha=.78)
        box=(58,374,332,690) if phone else (490,150,890,440)
        compare('raster-boss-defeat-'+view,fg,staged,box,'Ground shock and armor shards · '+view,
            'Source defeat frame with raster overlay study. Final renderer should draw only one ground shock.')
    for group,names in groups:
        chosen=[n for n in names if n in imgs]
        if not chosen:continue
        specimen=cap('clean')
        # A cropped strip of the actual runtime bridge in each card preserves scale and real color contrast.
        panel=Image.new('RGB',(720,342),'#172a35');txt(panel,(14,6),group.title()+' · '+view,16)
        txt(panel,(14,29),'Raster candidates at native CSS scale over actual crowded combat.',11)
        for i,n in enumerate(chosen):
            x=8+i%3*236;y=54+i//3*140
            pt=data['fx'][i]; sx,sy=round(pt['x']),round(pt['y']+28)
            if not phone:sy+=22
            w0,h0=(182,111)
            if phone:w0=148
            x0=max(0,min(w-w0,sx-w0//2)); y0=max(0,min(h-h0,sy-h0//2))
            crop=specimen.crop((x0,y0,x0+w0,y0+h0))
            asset=pick(n); css=metadata['runtime/'+n+'.webp']['reviewCss']; size=css if isinstance(css,int) else (34 if 'shock-arc' in n else 3)
            if not phone:size*=1.2
            height=size*3.1 if n.startswith('shot-') else None
            draw(crop,asset,sx-x0,sy-y0,size,height,pivot=pv(n))
            txt(panel,(x+4,y),n.removeprefix('fx-').removeprefix('shot-mod-').removesuffix('-core'),13)
            panel.paste(crop,(x+4,y+20))
        p=review/('raster-'+group.replace(' ','-')+'-'+view+'.webp')
        panel.save(p,lossless=True,method=4);p.chmod(0o644)
    if 'fx-protection' in imgs:
        staged=cap('clean');p=data['protection'];n='fx-protection'
        draw(staged,pick(n),p['x'],p['y'],28 if phone else 33,pivot=pv(n))
        box=(96,571,300,796) if phone else (506,391,860,588)
        compare('raster-protection-'+view,cap('protection'),staged,box,'Temporary protection · '+view,
            'Artwork sits at the actual intercept. Existing PROTECTED feedback remains separate.')
if 'rig-reaper-torso' in imgs:
    parts=['torso','arm-left','arm-right','leg-left','leg-right','emitter']
    p=Image.new('RGB',(870,402),'#172a35')
    txt(p,(12,7),'Bridge Reaper · detached rig artwork',17)
    txt(p,(12,34),'Anchor dots show suggested art sockets. Check weapon tips and fit on the real rig before using.',12)
    for i,k in enumerate(parts):
        x=12+i%3*285;y=75+i//3*155;n='rig-reaper-'+k
        tex0=imgs[n]; w0=tex0.width*.80;h0=tex0.height*.80
        draw((piece:=Image.new('RGBA',(185,123))),tex0,92,61,w0,h0)
        pos=pv(n);xx=92-w0/2+w0*pos[0];yy=61-h0/2+h0*pos[1]
        ImageDraw.Draw(piece).ellipse((xx-3,yy-3,xx+3,yy+3),fill='#38e2e7')
        p.paste(piece,(x+46,y+21),piece);txt(p,(x+46,y),k,14)
    p.save(review/'raster-reaper-rig.webp',lossless=True,method=4)
print(len(metadata),'raster candidates')
