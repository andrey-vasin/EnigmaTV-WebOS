"""Generate webOS font metrics and the case-sensitive skin asset index."""
from pathlib import Path
from fontTools.ttLib import TTFont
import json,os,shutil
root=Path('app/skins')
assets=Path(os.environ['W'])/'bundle'
assets.mkdir(exist_ok=True)
faces={}
for i,f in enumerate(sorted((root/'fonts').glob('*.ttf'))):
    tt=TTFont(f,recalcTimestamp=False)
    m=tt['hmtx'].metrics
    corrected=0
    if 'glyf' in tt:
        for glyph in tt.getGlyphOrder():
            g=tt['glyf'][glyph]
            if g.isComposite():
                for c in g.components:
                    if c.flags & 0x200:
                        if m[glyph]!=m[c.glyphName]:
                            m[glyph]=m[c.glyphName];corrected+=1
                        break
    if corrected:
        print(f.name,corrected)
        tt.save(assets/f.name)
    h=tt['hhea'];u=tt['head'].unitsPerEm
    faces[f.name]=['skin'+str(i),h.ascent/u,-h.descent/u,bool(corrected)]
    tt.close()
def emit(k,v):return 'window.'+k+'='+json.dumps(v,ensure_ascii=False,separators=(',',':'))+';\n'
items=sorted(str(p.relative_to(root)) for p in root.rglob('*') if p.is_file())
(assets/'catalog.js').write_text(emit('FACES',faces)+emit('ASSETS',items)+emit('SKIN_NAMES',sorted([p.parent.name for p in root.glob('*/skin.xml')],key=str.lower)))
for name in ['logo.webp','title.webp']:
    shutil.copyfile(Path(os.environ['SRC']).parents[2]/'res/drawable-nodpi'/name,assets/name)
