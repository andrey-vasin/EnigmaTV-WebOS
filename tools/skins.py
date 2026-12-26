from pathlib import Path
import re,json,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[1]/'app'
skins=[]
for path in sorted((root/'skins').glob('*/skin.xml')):
    name=path.parent.name
    s=path.read_text('utf-8',errors='replace')
    def tags(t,src=s):
        return [dict(re.findall(r'([\w-]+)\s*=\s*"([^"]*)"',x)) for x in re.findall(r'<'+t+r'\b[^>]*>',src)]
    colors={v.get('name'):v.get('value',v.get('color','')) for v in tags('color')}
    def color(k,d):
        v=colors.get(k,'')
        for _ in range(4):v=colors.get(v,v)
        return '#'+v[-6:] if re.fullmatch('#(?:[0-9a-fA-F]{2})?[0-9a-fA-F]{6}',v) else d
    def asset(files):
        for f in files:
            if f and (root/'skins'/f).is_file():return 'skins/'+f
        return ''
    def art(screen):
        m=re.search(r'<screen\b[^>]*name="'+screen+r'".*?</screen>',s,re.S)
        if not m:return ''
        return asset([x.get('pixmap') for x in tags('ePixmap',m[0]) if int(x.get('size','0').split(',')[0] or 0)>(1200 if screen=='InfoBar' else 300)])
    font=asset(['fonts/'+x.get('filename','') for x in tags('font') if x.get('name')=='Regular'])
    skins.append(dict(name=name,font=font,bg=color('ListboxBackground',color('Background','#101923')),fg=color('ListboxForeground',color('Foreground','#ffffff')),sel=color('ListboxSelectedBackground','#09546e'),hi=color('ListboxSelectedForeground','#ffffff'),bar=art('InfoBar'),menu=art('Menu')))
(root/'skins.js').write_text('window.SKINS='+json.dumps(skins,ensure_ascii=False,indent=2)+';\n','utf-8')
print(len(skins), 'themes',sum(bool(x['bar']) for x in skins),'bars',sum(bool(x['menu']) for x in skins),'menus')


