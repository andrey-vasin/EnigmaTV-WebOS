"""Build-time bridge to the adjacent Android project. Never writes to E2Tv."""
import os,re
from pathlib import Path
src=Path(os.environ['SRC'])
if not re.search(r"""versionName\s+['"]0\.9\.10['"]""",(src.parents[4]/'build.gradle').read_text()):
    raise SystemExit("Expected Enigma TV Android 0.9.10. Set SRC to its java/ru/e2tv folder.")
out=Path(os.environ['W'])/'gen'
out.mkdir(exist_ok=True)
def read(n):return (src/(n+'.kt')).read_text(encoding='utf-8')
def between(s,a,b):return s[s.index(a):s.index(b,s.index(a))]
def swap(s,a,b,new):return s.replace(between(s,a,b),new)
def write(n,s):
    s=re.sub(r'^import (android|org.json|org.xmlpull|java)\..*$', '',s,flags=re.M)
    s=s.replace('android.util.Log.', 'Log.').replace('System.currentTimeMillis()', 'clock()')
    s=s.replace('Locale.ROOT','ru').replace('lowercase(ru)','lowercase()').replace('uppercase(ru)','uppercase()')
    s=s.replace('putIfAbsent(', 'putFirst(').replace('@Volatile ','').replace('Math.round(', 'iround(').replace('Math.PI','kotlin.math.PI')
    s=s.replace('Action.entries','Action.values().toList()').replace('Kind.entries','Kind.values().toList()')
    (out/(n+'.kt')).write_text(s,encoding='utf-8')
for n in ('ChannelWindows','GuideWindows','Controls','Core','Options','Reminders','Watch'):
    s=read(n)
    if n=='ChannelWindows':
        s=swap(s,'        inner class Actions','    inner class CatScr',Path("port/Actions.kt.in").read_text()+'\n')
        s=swap(s,'    private fun addTo(', '    fun searchChannel(', Path("port/AddTo.kt.in").read_text())
        s=s.replace('Категории   (держать ОК — действия)', 'Категории   3 — создать   ОК держать — действия')
        s=s.replace('                OK -> { val x = g ?: return true;', '                KeyEvent.KEYCODE_3 -> createGroup()\n                OK -> { val x = g ?: return true;')
        s=s.replace('        private fun rename(x:', '        private fun createGroup() = name("") { n -> lib.create(n); again(lib.groups().indexOf(n)) }\n        private fun rename(x:')
        s=s.replace('if (lib.hasGroup(n))','if (lib.hasGroup(n) || n == ALL || n == FAV || n == Library.FOUND || lib.all.any { it.group == n })')
        s=s.replace('name("") { n -> lib.create(n); again() }','createGroup()')
        s=s.replace('nav.open(nav.ActScr("ChoiceBox", lib.shownGroup(x), listOf(', 'val acts = listOfNotNull<Pair<String, () -> Unit>>(')
        s=s.replace('"Удалить категорию" to { remove(x) },', 'if(lib.isOwn(x) || x == FAV) "Удалить категорию" to { remove(x) } else null,')
        s=s.replace('            ), sel))','            )\n            nav.open(nav.ActScr("ChoiceBox", lib.shownGroup(x), acts, if(sel in acts.indices)sel else 0))')
        s=re.sub(r'^ +const val NEW = .*\n','',s,flags=re.M)
        assert s.count("KeyEvent.KEYCODE_3 -> createGroup()")==1
    if n=='Controls':
        s=re.sub(r'^ +.*core.setup.PrivacyScr.*\n','',s,flags=re.M)
        marker='page("Инфопанель", Options.INFO),'
        assert marker in s
        s=s.replace(marker,marker+'\n            "Часы" to { TV.editClock(); Unit },')
    if n=='Core':
        s=re.sub(r'^ +fun assetText.*\n','',s,flags=re.M)
    if n=='Watch':
        s=s.replace('val i = v.indexOf(cur)', 'val i = if(v===lib.all)v.indexOf(cur) else lib.index(cur)')
    if n=='Options':
        s,count=re.subn(r'^ +Opt\("(?:smooth|decoder|buffer)",.*\n','',s,flags=re.M)
        assert count==3
    if n=='GuideWindows':
        s=s.replace('init {\n            val ev =','init { refresh() }\n        fun refresh(){\n            val keep=e?.start\n            val ev =',1)
        s=s.replace('list.top = max(0, list.sel - 4)', 'if(keep!=null)ev.indexOfFirst{it.start==keep}.takeIf{it>=0}?.let{list.sel=it}\n            list.top = max(0, list.sel - 4)',1)
        s=s.replace('if (ev.isEmpty()) nav.say','if (ev.isEmpty() && TV.guideBusy()!=true) nav.say',1)
    write(n,s)
s=read('Library').split('        fun importFile')[0]+'    }\n}\n'
s=s.replace("    fun view() = channelsOf(group)",Path("port/ViewCache.kt.in").read_text())
s=s.replace('view().indexOfFirst { it === ch }','index(ch)')
for marker in ('fun set(p: Playlist) {','fun clear() {','fun toggleFav(ch: Channel) {','private fun saveOwn() {','fun search(q: String) {'):
    s=s.replace(marker,marker+' invalidateChannels();')
s=s.replace('names -> return names.mapNotNull { byName[it] } } ?: all.filter { it.group == g && !locked(it) }','names -> names.mapNotNull { byName[it] }.filterNot { locked(it) } } ?: providerChannels(g)')
assert '?: providerChannels(g)' in s
s=swap(s,'    fun ownWithout(', '    fun add(ch:',Path("port/Membership.kt.in").read_text()+'\n')
s=swap(s,'        return if (opt["sort"]','    private var numCh','        return ordered(g,l)\n    }\n\n')
s=swap(s,'    fun move(ch:','    fun drop(ch:',Path("port/Ordering.kt.in").read_text()+'\n')
s=s.replace('val m = own.toList();','TV.orderRename(g,n); val m = own.toList();')
s=s.replace('own.remove(g); saveOwn()', 'TV.orderRemove(g); own.remove(g); saveOwn()')
write('Library',s)
s=read('SetupWindows').replace('store.open("$s/prev.png")?.use { BitmapFactory.decodeStream(it) }','store.bitmap("$s/prev.png")')
s=swap(s,'    inner class PrivacyScr','    inner class SetupScr','')
s=s.replace('if (s != shown)', 'if (s != shown || pic == null)')
write('SetupWindows',s)
s=read('Nav').replace('private val act: Activity, ','').replace('Handler(Looper.getMainLooper())','Handler()')
s=s.replace('fun say(s: String) {','fun say(s: String, duration: Long = 4000) {').replace('ui.postDelayed(hush, 4000)', 'ui.postDelayed(hush, duration)')
s=swap(s,'    fun measure','    private val hush','    fun measure(what: String) {}\n')
write('Nav',s.split('        val e = EditText')[0]+'''        Web.edit(title, value, pin) { v: String -> done(v.trim()); osd.invalidate() }
    }
}
''')
s=read('Data').split('object Http')[0]
s=swap(s,'    fun decode','    fun parse','')
write('Data',s)
s=read('Source').replace('private val ctx: Context, ','')
s=swap(s,'    private val saved','    private fun get','')
s=swap(s,'    fun forget()', '    private fun enc', '''    fun forget() { Web.forget() }
    fun localFiles() = emptyList<LocalFile>()

''')
s=s.replace('private fun address','fun address').replace('URLEncoder.encode(s, "UTF-8")','Web.enc(s)')
s=s.replace('File(v).name','v.substringAfterLast("/")')
s=swap(s,'    fun update(force','        val pl = M3u.parse(text.replace',r'''    fun bundled()="edem$edemList.txt"
    fun parse(text:String):Playlist {
        if(kind!=Kind.EDEM){
            val pl=M3u.parse(text)
            if(kind!=Kind.XTREAM || pl.epgUrls.isNotEmpty())return pl
            return Playlist(pl.channels, listOf("\${get("xtServer")}/xmltv.php?username=\${enc(get("xtUser"))}&password=\${enc(get("xtPass"))}"))
        }
'''.replace('\\$', '$'))
s=re.sub(r" или файл на приставке| или файл .m3u из папки .*?\}", "", s)
write('Source',s)
s=read('Skin')
s=swap(s,'class SkinStore','class Skin(val name','')
s=s.replace("synchronized(bitmaps)","run")
s=swap(s,'        val root = store.open','        for (n in root.children)', '''        val root = store.tree("$name/$file") ?: run {
            if(depth==0) throw IllegalArgumentException("нет $name/skin.xml")
            return
        }
''')
s=swap(s,'    private fun parse','    fun color(s:','')
s=swap(s,'        val ins = store.open','    fun borderBitmap','''        store.face(name,base)
    }

''')
s=swap(s,'        val b = sequenceOf','    fun preload()', '''        val b = sequenceOf(p,"$name/$p", "$name/"+p.substringAfter('/')).firstNotNullOfOrNull { store.bitmap(it) }
        if(b!=null)bitmaps[path]=b
        return b
    }
''')
s=s[:s.index('\n}',s.index('    fun preload()'))+2]+'\n'+s[s.index('fun coord('):]
write('Skin',s)
s=read('Osd').replace('ctx: Context, ','').replace(': View(ctx)',': View()')
s=swap(s,'    private val probeM','    private fun text(c: Canvas','''    private fun note(c: Canvas, drawn:String, full:String?, x:Float, base:Float, size:Float) {}
''')
s=s.replace('val sel = i == m.sel','c.hit(scr,rr,i)\n            val sel = i == m.sel')
s=s.replace('init { setLayerType(LAYER_TYPE_NONE, null); if (Build.VERSION.SDK_INT >= 26) focusable = NOT_FOCUSABLE }','')
s=s.replace("val win = l.win","val win = l.win\n        if(scr.bar)c.bar(win) else c.header(scr,win)")
s=s.replace("text(c, keys[i], Rect(x,", "c.hit(scr,Rect(x,y,x+cw,y+rh), -listOf(38,37,13,39,40)[i])\n            text(c, keys[i], Rect(x,")
s=re.sub(r'^( +val r = box(?:At)?\(c, .*scr.title\))$',r'\1\n        c.header(scr,r)',s,flags=re.M)
s=swap(s,'            c.save(); c.clipRect(x0, y0, x1, y1)','        }\n        blit(tl',"""            TV.tile(bm.img,x0,y0,x1-x0,y1-y0)
""")
s=s.replace('    private fun listbox(c:',"""    private var rapid=false
    private var previous=-1
    private var lastTop=-1
    private var baseColor=Color.BLACK
    fun scroll(c:Canvas,scr:Scr):Boolean{
        if(!scr.channels && !scr.guide)return false
        val l=layout(scr)?:return false
        val e=l.els.filter(::isList).maxByOrNull{it.r.width()*it.r.height()}?:return false
        val win=l.win
        c.save()
        c.scale(width/skin.width.toFloat(),height/skin.height.toFloat())
        c.header(scr,win)
        c.translate(win.left.toFloat(),win.top.toFloat())
        originY=win.top
        baseColor=skin.color(skin.screens[scr.name]?.get("backgroundColor"),skin.styleColor("Background",Color.BLACK))
        rapid=true
        try{listbox(c,e.n,e.r,scr)}finally{rapid=false;c.restore()}
        return true
    }
    private fun listbox(c:""")
s=s.replace('if (!n.flag("transparent")) fill(c, r,', 'if (!rapid && !n.flag("transparent")) fill(c, r,')
s=s.replace('            val sel = i == m.sel',"""            if(rapid){
                if(lastTop==m.top && i!=previous && i!=m.sel)continue
                c.drawRect(rr,clear)
                fill(c,rr,baseColor)
                if(look.dark>0)fill(c,rr,if(look.dark==1)0xA0000000.toInt() else Color.BLACK)
                if(!n.flag("transparent"))fill(c,rr,skin.color(n["backgroundColor"],skin.styleColor("ListboxBackground",Color.BLACK)))
            }
            val sel = i == m.sel""")
s=s.replace('        if (m.items.size > m.rows &&',"""        if(scr.channels||scr.guide){previous=m.sel;lastTop=m.top}
        if (m.items.size > m.rows &&""")
s=s.replace('text(c, t[i], Rect(x, y + 64, x + cw, y + rh), f, Color.WHITE, "center", "top", true)',"""val cell=Skin.Font(f.face,min(f.size, (cw-14)*1.6f/t[i].length))
            text(c, t[i], Rect(x, y + 64, x + cw, y + rh), cell, Color.WHITE, "center", "top", true)""")
s=s.replace('    private fun draw(c: Canvas, scr: Scr) {',Path("port/ColorHints.kt.in").read_text()+'\n    private fun draw(c: Canvas, scr: Scr) {')
s=s.replace('private class Layout2(val win: Rect, val els: List<El>, val pig: Rect?)','private class Layout2(val win: Rect, val els: List<El>, val pig: Rect?, val hints:HintRow?=null)')
s=s.replace('els, pr).also', 'els, pr, if(scr.overlay)null else hintRow(els,w)).also')
s=s.replace('            if (isList(e) && e !== main)', '            if(l.hints?.pairs?.any{it.icon===e||it.caption===e}==true)continue\n            if (isList(e) && e !== main)')
s=s.replace('        if (scr.bar) seekPreview(c, l)','        l.hints?.let { drawHints(c,it,scr) }\n        if (scr.bar) seekPreview(c, l)')
s=s.replace('val w = min(tp.measureText(s).toInt() + 80, skin.width * 3 / 4)', 'val w = min(tp.measureText(s).toInt() + 80, if(s.startsWith("Канал «"))skin.width-80 else skin.width*3/4)')
s=s.replace('f, Color.WHITE, "center", "center", true)\n    }\n\n    companion object', 'if (s.startsWith("Канал «")) Skin.Font(f.face,min(f.size, f.size*(w-84)/max(1f,tp.measureText(s)))) else f, Color.WHITE, "center", "center", true)\n    }\n\n    companion object')
write('Osd',s)
s=read('MainActivity')
pieces=[between(s,'    private var warmed','    override val channel'),
        between(s,'    override fun applyOptions','    override fun assetText'),
        between(s,'    override fun loadSkin','    override fun say('),
        between(s,'    private fun setPlaylist','    private var pig'),
        between(s,'    override val channel','    private var voicePlay').split('    // --- voice')[0],
        between(s,'    private fun longOk()', '    companion object')]
t='\n'.join(pieces).replace('voiceIo.execute { Phrase.warm(p.channels) }','').replace('picons.forget()','Web.forgetLogos()').replace('picons.get(c)','Web.logo(c)').replace('picons.get(ch)','Web.logo(ch)')
t=t[:t.index('    override fun badges()')]+t[t.index('    override fun badges()'):].split('        ).filter { it.first.isNotEmpty() }')[0]+'        ).filter { it.first.isNotEmpty() }\n    }\n'+pieces[-1]
t=t.replace('String.format(ru, "%.1f Мбит/с", it / 1000f)','(it / 1000f).asDynamic().toFixed(1).toString().replace(".",",")+" Мбит/с"')
t=t.replace('player.smooth = opt["smooth"] == 1','')
t=t.replace('osd.useSkin(Skin(name, store)); true','osd.useSkin(Skin(name, store)); osd.skin.preload(); true')
host=Path('port/Host.kt.in').read_text().replace('/*ANDROID*/',t)
write('Host',host)

norm=between(read('Data'),'    companion object {\n        private val JUNK','        /** "202612')
write('Guide',Path('port/Guide.kt.in').read_text().replace('/*NORM*/',norm+'    }'))
