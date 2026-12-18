# Reuse the export's read/placement functions without re-encoding initial assets.
exec(open('/tmp/blastline-art-export.py').read().split("boat=save")[0])
files={name:Image.open(runtime/('boat-'+name+'.webp')).convert('RGBA') for name in ('hull','ramp-down','ramp-closed','wake','foam','shadow')}
for label in ('phone','desktop'):
    prefix='/tmp/blastline-art-swapped-'+label
    data=json.load(open(prefix+'.json'))
    old=Image.open(prefix+'-base.png').convert('RGBA'); new=old.copy()
    old.alpha_composite(Image.open(prefix+'-currentBoats.png').convert('RGBA'))
    for b in data['boats']:
        x,y,beam=b['x'],b['screenY'],b['beam']; dock=b['phase']=='unloading'
        over(new,files['wake'],(.5,.94),x,y+beam*.2,beam*(1.05 if dock else 1.5),beam*(1.3 if dock else 3.0),alpha=.38 if dock else .75)
        over(new,files['shadow'],(.5,.5),x,y+beam*.24,beam*1.17,beam*2.15,alpha=.75)
        over(new,files['hull'],(.5,.5),x,y,beam,beam*2.40)
        over(new,files['ramp-down' if dock else 'ramp-closed'],(.5,4/96),x,y+beam*.94,beam*.74)
        over(new,files['foam'],(.5,.5),x,y+beam*(1.43 if dock else 1.22),beam*.70,beam*.18,alpha=.75)
    box=(0,202,390,651) if label=='phone' else (190,30,1170,345)
    compare('boats-swapped-'+label,old,new,box,'Landing craft on the '+label+' bridge','Left unloading and right inbound. Cropped at 1 CSS px per sheet pixel.')
