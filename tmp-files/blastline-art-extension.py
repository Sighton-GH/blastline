exec(open('/tmp/blastline-art-export.py').read())
reports=next(Path('docs/visual-audit/recovery-2026-12-07').glob('devin-stable-route-exact-*'))
fog_atlas=raw('bridge-fog')
fog={}
for row,name in enumerate(('far','mid','near','ripple')):
    fog[name]=save(('sea-fog-' if row<3 else 'sea-')+name,fit(trim(cell(fog_atlas,1,row,4,4),9,3),192,44))
parts=raw('bridge-furniture-gates')
lamp=save('bridge-lamp',fit(trim(cell(parts,0,0,2,2)),70,144))
gates={name:save('gate-frame-'+name,fit(trim(cell(parts,col,1,2,2)),160,114)) for col,name in enumerate(('blue','red'))}
wrecks={name:save(name+'-wreck',fit(trim(cell(raw('battlefield-wrecks'),col,0,2,1)),176,176)) for col,name in enumerate(('technical','transport'))}
equipment={}
for i,name in enumerate(('veteran-twin-emitters','veteran-field-pack','warden-chestpiece','enemy-shield-face')):
    equipment[name]=(Image.open(review/'reject-enemy-shield-face.webp').convert('RGBA') if name=='enemy-shield-face' else save(name,fit(trim(cell(raw('battlefield-equipment'),i%2,i//2,2,2)),96,96)))
bosses={name:save('boss-'+name,fit(trim(cell(raw('boss-silhouettes'),i,0,3,1)),240,260)) for i,name in enumerate(('bridge-reaper','iron-marshal','scarlet-engine'))}

for label in ('phone','desktop'):
    phone=label=='phone'
    data=json.load(open('/tmp/blastline-art-'+label+'.json'))
    def cap(key):return Image.open('/tmp/blastline-art-'+label+'-'+key+'.png').convert('RGBA')
    original=cap('base')
    candidate=original.copy()
    w,h=original.size
    for side in (-1,1):
        for i,(name,opacity) in enumerate((('far',.25),('mid',.17),('near',.12),('ripple',.26))):
            y=([282,362,473,598] if phone else [76,160,265,446])[i]
            x=w*(.12 if side==-1 else .88)
            width=(72 if phone else 240)*(1+i*.17)
            over(candidate,fog[name],(.5,.5),x,y,width,width*.12,alpha=opacity)
    envbox=(0,158,390,622) if phone else (130,35,1235,492)
    compare('water-'+label,original,candidate,envbox,'Layered sea mist on the '+label+' bridge','Three sea-only depth bands and one surface ripple. Suggested opacity varies 12–26%.')
    gate_current=Image.open(reports/('portrait-gate.png' if phone else 'landscape-gate.png')).convert('RGBA')
    composite=gate_current.copy()
    points=[(138,453,'red'),(251,453,'blue')] if phone else [(599,175,'red'),(764,175,'blue')]
    for x,y,kind in points:
        over(composite,gates[kind],(.5,.5),x,y,43 if phone else 55,37 if phone else 50)
    compare('gates-'+label,gate_current,composite,(92,393,299,517) if phone else (520,115,846,232),'Gate frame details on the '+label+' bridge','Candidate wraps current gate text and fill. Text belongs to the existing gameplay renderer.')
    blank=original.copy(); baseline=cap('wrecks')
    # Preserve the renderer's two different body scales at the captured depth.
    for i,name in enumerate(('technical','transport')):
        p=data['wreckPoints'][i]
        near_height=min(122,h*.17,w*.28)
        full_height=near_height*p['scale']*[1.35,1.9][i]
        body_height=full_height*[.448,.56][i]
        body_width=body_height*[461/412,479/410][i]
        over(blank,wrecks[name],(.5,.98),p['x'],p['y']+full_height*[.048,.06][i],body_width,body_height,alpha=.25/.28)
    compare('wrecks-'+label,baseline,blank,(93,420,291,662) if phone else (480,188,900,447),'Wreck silhouette on the '+label+' bridge','Technical and transport. Compare the ground-contact edge at the existing vehicle depth.')
    # Raw art sizes are matched to the visible encounter height while both choices remain on the same bridge.
    nominal_h=90 if phone else 125
    old=Image.open('assets/blastline/characters/boss.webp').convert('RGBA')
    old=trim(old,16)
    for i,(name,asset) in enumerate(bosses.items(),1):
        x=w/2;y=(459 if phone else 322)
        before=original.copy(); after=original.copy()
        over(before,old,(.5,.98),x,y,nominal_h*old.width/old.height,nominal_h)
        over(after,asset,(.5,.98),x,y,nominal_h*asset.width/asset.height,nominal_h)
        crop=(100,330,290,480) if phone else (510,170,855,342)
        compare('boss-'+str(i)+'-'+label,before,after,crop,'Boss silhouette on the '+label+' bridge','Static pose and footprint review only. The current boss rig uses one shared source.')
    # Familiar scale references for outfit overlays. Actor images remain unchanged.
    left=original.copy(); right=original.copy()
    team_size=26 if phone else 32
    foot=[(w*.41,h*.77),(w*.49,h*.77),(w*.56,h*.52),(w*.64,h*.52)]
    source=[Path('assets/blastline/characters/player-run-heavy-1.webp')]*2+[Path('assets/blastline/characters/enemy-special-1.webp')]*2
    for (x,y),name,p in zip(foot,equipment,source):
        actor=trim(Image.open(p).convert('RGBA'),14)
        for view in (left,right):over(view,actor,(.5,1),x,y,team_size,team_size*1.2)
        gear=equipment[name]
        over(right,gear,(.5,.55),x,y-team_size*.55,team_size*.60,team_size*.60*gear.height/gear.width)
    compare('equipment-'+label,left,right,(85,400,311,691) if phone else (395,326,977,617),'Equipment socket paint at '+label+' scale','Four isolated swatches on the existing actor art. Use sockets only after alignment review.')
    # Native falloff and generated lamp are shown on the same live road context.
    candidate=original.copy()
    p=(82,468) if phone else (282,335)
    lamp_height=34 if phone else 44
    over(candidate,lamp,(.23,.96),*p,lamp_height*lamp.width/lamp.height,lamp_height)
    compare('lamp-'+label,original,candidate,(23,377,165,526) if phone else (215,238,404,387),'Bridge lamp at '+label+' scale','Candidate near the existing rail. Attach at the base to the bridge lamp pose.')
    # Pair each real feedback case with its new peak frame at the same road location.
    tile_w=128 if phone else 180
    out=Image.new('RGB',(4*(tile_w+8)+12,302),'#172a35')
    header(out,(10,7),'Current and candidate impact feedback',16)
    header(out,(10,30),'1 CSS pixel per output pixel. Current FX from their live damage or firing path.',12)
    for i,name in enumerate(effects):
        bx=original.width//2
        by=round((.85 if phone else .76)*h)
        if name=='shell-impact':bx+=round(w*.09)
        if name=='muzzle-flash':by-=round(h*.11)
        x=10+i*(tile_w+8); box=(bx-tile_w//2,by-55,bx+tile_w//2,by+55)
        header(out,(x,56),name.replace('-',' '),12);out.paste(cap(name).crop(box),(x,77))
        staged=original.copy();rank=atlases[name].crop((64,0,128,64));size=[24,28,18,34][i]*(1 if phone else 1.15)
        over(staged,rank,(.5,54/64 if i==2 else .5),bx,by,size,size)
        out.paste(staged.crop(box),(x,190))
    out.save(review/('impacts-'+label+'.webp'),lossless=True,method=5)

# Inventory sheet includes every distributed image, with actor and card previews at runtime-like CSS sizes.
assetroot=Path('assets/blastline')
groups={'Blue role sprites':[],'Red actors and vehicles':[],'Bridge and sea surfaces':[],'UI, brand and hero':[]}
for p in sorted(assetroot.rglob('*.webp')):
    if p.name.startswith('player-'): group='Blue role sprites'
    elif p.name.startswith(('enemy-','boss.')): group='Red actors and vehicles'
    elif p.parent.name=='environment':group='Bridge and sea surfaces'
    else:group='UI, brand and hero'
    groups[group].append(p)
width=980
height=35+sum(39+math.ceil(len(items)/8)*93 for items in groups.values())
board=Image.new('RGB',(width,height),'#223746')
header(board,(11,7),'Current production inventory at representative draw sizes',16)
y=35
for group,items in groups.items():
    header(board,(11,y+4),group,15);y+=32
    for i,p in enumerate(items):
        x=9+i%8*121; row=y+i//8*93
        im=Image.open(p).convert('RGBA')
        bounds=(105,59) if group=='Bridge and sea surfaces' or p.name.startswith(('logo','home')) else ((76,65) if p.name.startswith(('enemy-technical','enemy-transport','boss')) else (31,35) if p.parent.name=='ui' else (43,54))
        im=fit(im,*bounds)
        board.paste(im,(x+(105-im.width)//2,row+(67-im.height)//2),im)
        from textwrap import wrap
        for k,line in enumerate(wrap(p.stem,19)[:2]):header(board,(x+3,row+66+k*11),line,9)
    y+=math.ceil(len(items)/8)*93+7
board.save(review/'current-art-inventory.webp',lossless=True,method=5)
