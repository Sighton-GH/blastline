# Use export helpers without re-exporting source art.
exec(open('/tmp/blastline-raster-phase2-export.py').read().split('for group,fn')[0])
def lane_layer(target, fname, quad, strength):
    # Map the painted alpha to the game's actual straight-sided trapezoid.
    art=tex(fname)
    a,b,c,d=(quad[k] for k in ('farLeft','farRight','nearLeft','nearRight'))
    y0=round(a['y']);y1=round(c['y'])
    height=y1-y0
    if height<=0:return
    texture=art.resize((art.width,height),R)
    for i in range(height):
        t=i/(height-1)
        left=round((1-t)*a['x']+t*c['x']);right=round((1-t)*b['x']+t*d['x'])
        if right<=left:continue
        scan=texture.crop((0,i,texture.width,i+1)).resize((right-left,1),R)
        scan.putalpha(scan.getchannel('A').point(lambda v:round(v*strength)))
        target.alpha_composite(scan,(left,y0+i))
def candidate_on(frame,points):
    mapping={'rifle':('rifle-core-micro','rifle',3.0),'ordnance':('ordnance-core','ordnance',1.7),
        'ordinary-hostile':('enemy-rifle-core','enemy-rifle',1.6),'suppression':('suppression-core','suppression',1.5),
        'heavy-shell':('artillery-core','artillery',1.15),'reflected-shot':('reflected-shot-core','reflected-shot',1.2)}
    for shot in points:
        head,tail=shot['head'],shot['tail']
        if not head['visible']:continue
        core,trail,ratio=mapping[shot['name']]
        x,y=head['x'],head['y']
        width=2*shot['radius']; height=width*ratio
        opacity=.45 if shot['vy']>0 else .60
        angle=180 if shot['vy']>0 else 0
        draw(frame,tex('shot-'+trail+'-trail'),x,y,width*.98,max(height*.8,hypot(x-tail['x'],y-tail['y'])),(.5,.13),angle,opacity)
        draw(frame,tex('shot-'+('ordnance-core-micro' if shot['name']=='ordnance' and width<3 else core)),x,y,width,height,angle=angle)
for viewport in ('phone','desktop'):
    d=json.loads((captures/(viewport+'.json')).read_text());phone=viewport=='phone'
    if 'motion' not in d:continue
    def view(name):return Image.open(captures/(viewport+'-'+name+'.png')).convert('RGBA')
    base=view('bossClean');a=base.copy()
    for quad,n in zip(d['lanes'],('suppression','artillery')):
        lane_layer(a,'warn-'+n+'-lane',quad,.63 if n=='artillery' else .67)
    for q in d['warnings']['suppression']:
        draw(a,tex('warn-suppression-chevron-bright'),q['x'],q['y'],2*max(4,20*q['scale']),alpha=.98)
    q=d['warnings']['shell']
    draw(a,tex('warn-artillery-ground'),q['x'],q['y'],34 if phone else 47,alpha=.95)
    box=(59,380,333,735) if phone else (425,148,952,484)
    compare('raster-lanes-'+viewport,view('warnings'),a,box,'Raster lane materials · '+viewport,
            'Same lane geometry. Textured suppression left, heavier artillery right, safe center.')
    box=(76,449,318,673) if phone else (445,216,925,438)
    x,y,X,Y=box
    static=view('clean')
    candidate_on(static,d['projectiles'])
    compare('raster-hostile-fire-'+viewport,view('projectiles'),static,box,'Friendly and hostile projectiles · '+viewport,
        'Left to right   rifle / Ordnance / hostile rifle / suppression / heavy artillery / reflection.')
    frames=[]
    for i,positions in enumerate(d['motion']):
        a=view('clean')
        candidate_on(a,positions)
        before=view('motion-'+str(i)).crop(box);after=a.crop(box)
        board=Image.new('RGB',(2*(X-x)+28,Y-y+57),'#172a35')
        txt(board,(12,6),'Projectile motion · '+viewport,16)
        txt(board,(12,31),'Current engine',12);txt(board,(X-x+20,31),'Raster composite',12)
        board.paste(before,(9,50));board.paste(after,(X-x+18,50));frames.append(board)
    if frames:
        path=review/('raster-shot-motion-'+viewport+'.webp')
        frames[0].save(path,save_all=True,append_images=frames[1:],duration=[135]*(len(frames)-1)+[410],loop=0,quality=84,method=4)
        path.chmod(0o644)
