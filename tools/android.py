"""Build-time bridge to the adjacent Android project. Never writes to E2Tv."""
import os,re
from pathlib import Path
src=Path(os.environ['SRC'])
# The LG platform adapters still use the published 0.9.10 data and skin APIs.
# Read only those files directly from Git, without changing the Android checkout.
import subprocess
baseline='2fca3762fb0791552d994ef2d9a7b00a78b424d9'
def classic(n):
    path='app/src/main/java/ru/e2tv/'+n+'.kt'
    return subprocess.check_output(['git','-C',str(src),'show',baseline+':'+path]).decode()
out=Path(os.environ['W'])/'gen'
out.mkdir(exist_ok=True)
def current(n):return (src/(n+'.kt')).read_text(encoding='utf-8')
def read(n):return current(n) if n in ('Controls','Options','ChannelWindows','GuideWindows','Osd','TvStore') else classic(n)
def between(s,a,b):return s[s.index(a):s.index(b,s.index(a))]
def swap(s,a,b,new):return s.replace(between(s,a,b),new)
def required(s,old,new):
    if s.count(old)!=1:
        raise ValueError(f'Expected one platform hook, found {s.count(old)} for {old!r}')
    return s.replace(old,new)
def write(n,s):
    s=re.sub(r'^import (android|org.json|org.xmlpull|java)\..*$', '',s,flags=re.M)
    s=s.replace('android.util.Log.', 'Log.').replace('System.currentTimeMillis()', 'clock()')
    s=s.replace('Locale.ROOT','ru').replace('lowercase(ru)','lowercase()').replace('uppercase(ru)','uppercase()')
    s=s.replace('putIfAbsent(', 'putFirst(').replace('@Volatile ','').replace('Math.round(', 'iround(').replace('Math.PI','kotlin.math.PI')
    s=s.replace('Action.entries','Action.values().toList()').replace('Kind.entries','Kind.values().toList()')
    (out/(n+'.kt')).write_text(s,encoding='utf-8')
for n in ('ChannelWindows','GuideWindows','Controls','Core','Options','Reminders','Watch','TvStore'):
    s=read(n)
    if n=='ChannelWindows':
        s=s.replace('it != ALL && it != Library.FOUND &&\n            (it == FAV || lib.isOwn(it) || ch.origin == core.prov.id)','it != ALL && it != Library.FOUND')
        s=s.replace('else if (it.origin == core.prov.id) watch.preview(it)', 'else watch.preview(it)').replace(', KeyEvent.KEYCODE_NUMPAD_4','')
        s=swap(s,'        private fun toggleLock()', '        private fun ok()', '        private fun toggleLock() { ch?.let { lib.toggleLock(it); reload() } }\n')
        s=s.replace('private fun toggleLock() { ch?.let { lib.toggleLock(it); reload() } }', '''private fun toggleLock() {
            val c = ch ?: return
            nav.edit("PIN-код", "", true) {
                if (lib.unlock(it)) { lib.toggleLock(c); reload() } else nav.say("Неверный PIN-код")
            }
        }''')
        s=s.replace('lib.access.channels','opt["adult"] == 1')
        s=s.replace('.format(UiLanguage.locale, n)', '.format(n ?: 0)')
        s=s.replace('if (lib.hasGroup(n))','if (lib.hasGroup(n) || n == ALL || n == FAV || n == Library.FOUND || lib.all.any { it.group == n })')
    if n=='Controls':
        s=swap(s,'    private fun settings()', '    private fun hideMenu', between(classic(n),'    private fun settings()', '    private fun hideMenu'))
        s=s.replace('core.parental.settings { nav.open(core.setup.SkinScr()) }','nav.open(core.setup.SkinScr())')
        s=re.sub(r'^ +.*core.setup.PrivacyScr.*\n','',s,flags=re.M)
        s=required(s,'nav.open(nav.ActScr("Menu", "Настройки", listOf(', 'settingsMenu(listOf(')
        s=required(s,'        )))\n    }\n\n    /** Visible main menu items.', '        ))\n    }\n\n    /** Visible main menu items.')
        marker='page("Инфопанель", Options.INFO),'
        assert marker in s
        s=s.replace(marker,marker+'\n            "Часы" to { TV.editClock(); Unit },')
        s=s.replace('nav.osd.displayTime.hm(', 'hm(')
    if n=='Core':
        s=required(s,'    val setup = SetupWindows(this)', '    val setup = SetupWindows(this)\n    val sources = SourceWindows(this)')
        s=re.sub(r'^ +fun assetText.*\n','',s,flags=re.M)
    if n=='Watch':
        new=current(n)
        s=s.replace('    /** App in foreground.',between(new,'    // Preview never','    /** App in foreground.')+'    /** App in foreground.')
        s=swap(s,'    fun sleep()', '    fun tick()',between(new,'    fun sleep()', '    fun tick()').replace('cancelLink(); ', ''))
        s=s.replace('    fun tick() {','    fun tick() {\n        if (previewChannel != null) return\n        if (arcEvent != null && opt.on("resumeArchive") && now - lastSave >= 10) savePosition()')
        s=s.replace('    fun rebind(): Boolean {', '    fun rebind(): Boolean {\n        if (previewChannel != null) cancelPreview()')
        s=s.replace('    fun ended(): Boolean {','    fun ended(): Boolean {\n        if (previewChannel != null) return false')
        s=s.replace('        onStart()', '        prepare(ch, !fresh)\n        onStart()')
        s=s.replace('    fun playArchive(ch: Channel, ev: Event, offset: Long) {', '    fun playArchive(ch: Channel, ev: Event, offset: Long) {\n        if (lib.locked(ch)) return')
        s=s.replace('    fun play(ch: Channel, info: Boolean) {','    fun play(ch: Channel, info: Boolean) {\n        if (lib.locked(ch)) return\n        previewChannel = null\n        if (resumeArchive(ch)) return')
        s=s.replace('        rememberChannel(ch)\n        start(ch.url, ch)','        confirmed(ch)\n        start(ch.url, ch)')
        s=s.replace('        arcEvent = ev; arcOffset = offset; arcPlayed = 0\n        start(u, ch, true)','        previewChannel = null\n        arcEvent = ev; arcOffset = offset; arcPlayed = 0\n        start(u, ch, true)\n        confirmed(ch)')
        s=s.replace('fun arcPos() = arcOffset +','fun arcPos() = if (previewChannel != null) beforePreview else arcOffset +')
        s=s.replace('a.start == ev.start && player.seekable','a.start == ev.start && t >= a.start + arcOffset && player.seekable')
        s=swap(s,'    fun back()','    fun toLive()',between(new,'    fun back()', '    fun toLive()'))
        s=s.replace('val i = v.indexOf(cur)', 'val i = if(v===lib.all)v.indexOf(cur) else lib.index(cur)')
        # Use the same live and archive button labels as Android, including remapped keys.
        bar='    private inner class Bar('
        end='    fun showInfo(stay:'
        sharedBar=between(new,bar,end)
        if '"key_red"' not in sharedBar or 'opt.archiveHint(' not in sharedBar:
            raise ValueError('Use the Android revision with Default-FHD playback actions (see BUILD.md)')
        s=swap(s,bar,end,sharedBar)
        s=required(s,'val key = was?.key ?: prefs.getString("last", null)','val key = was?.ref ?: prefs.getString("last", null)')
        s=required(s,'lib.all.firstOrNull { it.key == key }', 'key?.let(lib::local)?.takeUnless(lib::locked)')
        s=required(s,'putString("last", c.key)','putString("last", c.ref)')
        s=required(s,'apply { epgId = s("epg") }','apply { epgId = s("epg"); ref = prefs.getString("last", key) ?: key }')
        s=s.replace('prov.kind.name','prov.scope')
        s=required(s,'.put("days", c.catchupDays)', '.put("days", c.catchupDays).put("seconds",c.archiveSeconds).put("zone",c.serverZone).put("restricted",c.restricted)')
        s=required(s,'apply { epgId = s("epg");', '''apply {
            origin = prov.id
            restricted = j.optBoolean("restricted")
            serverZone = j.optString("zone").ifBlank { null }
            archiveSeconds = j.optString("seconds").toLongOrNull() ?: archiveSeconds
            epgId = s("epg");''')
    if n=='Options':
        s=re.sub(r'^ +Opt\("(?:afr|afrRate|smooth|decoder|buffer|timezone|height|bitrate)",.*\n','',s,flags=re.M)
    if n=='GuideWindows':
        s=required(s, '        val by = lib.all.filter { !lib.locked(it) }.groupBy { it.epgId }', '''        epg.bind(lib.all)
        val by = lib.all.filter { !lib.locked(it) }.groupBy { it.epgId }''')
        s=required(s, '        val hits = epg.search(q, now - 4 * 86400L)', '''        val window = nav.top
        epg.search(q, now - 4 * 86400L, { nav.top === window }) { results ->
            val hits = results''')
        s=required(s, 'else nav.open(Found(q, hits))', 'else nav.open(Found(q, hits))\n        }')
        s=s.replace('    private val time = nav.osd.displayTime','').replace('time.hm(', 'hm(').replace('time.day(', 'day(')
        s=s.replace('if (ev.isEmpty()) nav.say','if (ev.isEmpty() && TV.guideBusy()!=true) nav.say',1)
    if n=='TvStore':
        s=required(s,'else "tv:$key"', 'else "tv:${prefs.scope}:$key"')
    if n=='Reminders':
        s=swap(s,'    fun due(', '        val (t, name', between(current(n),'    fun due(',"        val body = item.substringAfter('|')\n        val at ="))
        s=s.replace('due.last().split','item.split').replace('t.toLong()', '(t.toLongOrNull() ?: return null)')
    write(n,s)
s=read('Library').split('        fun importFile')[0]+'    }\n}\n'
s=required(s,"    fun view() = channelsOf(group)",Path("port/ViewCache.kt.in").read_text())
s=s.replace('view().indexOfFirst { it === ch }','index(ch)')
for marker in ('fun set(p: Playlist) {','fun clear() {','fun toggleFav(ch: Channel) {','private fun saveOwn() {','fun search(q: String) {'):
    s=s.replace(marker,marker+' invalidateChannels();')
s=required(s,'names -> return names.mapNotNull { byName[it] } } ?: all.filter { it.group == g && !locked(it) }','names -> names.mapNotNull { byName[it] }.filterNot { locked(it) } } ?: providerChannels(g)')
assert '?: providerChannels(g)' in s
s=swap(s,'    fun ownWithout(', '    fun add(ch:',Path("port/Membership.kt.in").read_text()+'\n')
s=swap(s,'        return if (opt["sort"]','    private var numCh','        return ordered(g,l)\n    }\n\n')
s=swap(s,'    fun move(ch:','    fun drop(ch:',Path("port/Ordering.kt.in").read_text()+'\n')
s=s.replace('    fun add(ch: Channel, g: String) { own.', '    private fun addOwn(ch: Channel, g: String) { own.')
s=s.replace('    fun drop(ch: Channel): Boolean {\n        val m = own', '    private fun dropOwn(ch: Channel): Boolean {\n        val m = own')
s=required(s,'    private fun saveOwn()',between(current('Library'),'    // Shared channel actions','    // End shared actions').replace('favs.addAll(refs); saveFavorites()', 'favs.addAll(refs); prefs.edit().putStringSet("favs",HashSet(favs)).apply(); invalidateChannels()') + '    private fun saveOwn()')
s=s.replace('val x = l[i]; l[i] = l[i + d]; l[i + d] = x','l.add((i + d + l.size) % l.size, l.removeAt(i))').replace('i + d !in l.indices','l.size < 2')
s=s.replace('prefs.getString("cat:$g", null) ?: g','prefs.getString("cat:$g", null) ?: if(g==FAV) activeFavorite else g')
s=s.replace('val m = own.toList();','TV.orderRename(g,n); val m = own.toList();')
s=s.replace('own.remove(g); saveOwn()', 'TV.orderRemove(g); own.remove(g); saveOwn()')
s=required(s,'&& adult(c.group)', '&& (c.restricted || adult(c.group) || c.key in prefs.getStringSet("channelLocks", emptySet())!!)')
s=required(s,'tv.save("fav/names", favoriteNames.map', 'TV.orderRename(orderGroup(FAV), "fav/$name"); tv.save("fav/names", favoriteNames.map')
s=required(s,'selectFavorite(rest.first())', 'TV.orderRemove(orderGroup(FAV)); selectFavorite(rest.first())')
s=required(s,'    init {\n        try {','    init { loadOwn() }\n    private fun loadOwn() {\n        try {')
s=required(s,'        if (view().isEmpty()) group = ALL','        indexChannels()\n        if (view().isEmpty()) group = ALL')
s=required(s,'fun clear() { invalidateChannels(); all = emptyList() }','fun clear() { invalidateChannels(); byRef.clear(); all = emptyList() }')
s=required(s,'    fun channelsOf(g: String): List<Channel> {','    fun channelsOf(g: String) = displayOrder(g, baseRows(g))\n    private fun baseRows(g: String): List<Channel> {')
s=required(s,'private fun orderChanged() { numCh = null }','private fun orderChanged() { invalidateChannels() }')
s=required(s,'TV.orderRename(g,n);','moveAlphabet(g,n); TV.orderRename(g,n);')
s=required(s,'TV.orderRemove(g);','moveAlphabet(g,null); TV.orderRemove(g);')
s=required(s,'c.key in prefs.getStringSet("channelLocks"', 'c.ref in prefs.getStringSet("channelLocks"')
s=required(s,'it.key in favs', 'it.ref in favs')
s=required(s,'ch.key in favs','ch.ref in favs')
s=required(s,'favs.remove(ch.key)) favs.add(ch.key)','favs.remove(ch.ref)) favs.add(ch.ref)')
s=required(s,'names.mapNotNull { byName[it] }','names.mapNotNull { local(it) ?: byName[it] }')
s=required(s,'channelsOf(g).mapTo(ArrayList()) { it.name }','channelsOf(g).mapTo(ArrayList()) { it.ref }')
s=required(s,'if (ch.name !in it) it.add(ch.name)','if (ch.ref !in it) it.add(ch.ref)')
s=required(s,'m.remove(ch.name)','m.remove(ch.ref)')
write('Library',s)
s=read('SetupWindows').replace('store.open("$s/prev.png")?.use { BitmapFactory.decodeStream(it) }','store.bitmap("$s/prev.png")')
s=swap(s,'    inner class PrivacyScr','    inner class SetupScr','')
s=swap(s,'        private fun provider()', '            Row(listOf("Программа передач (XMLTV)"', '''        private fun provider() = listOf(
            Row(listOf("Сменить провайдера", prov.title), "provider"),
            Row(listOf("Настройки провайдера", if (prov.m3u) prov.label else ""), "configure"),
''')
s=swap(s,'                "provider" -> prov.kind.hint','                "epg" ->', '''                "provider" -> "Выберите плейлист, портал или провайдера"
                "configure" -> "Изменить параметры подключения"
''')
s=swap(s,'        /** Invalidate previous channels','        private fun ok()', '')
s=swap(s,'                "provider" -> nav.choice(', '                "epg" ->', '''                "provider" -> core.sources.choose()
                "configure" -> core.sources.settings()
''')
s=required(s,'if (core.host.loadSkin(s)) prefs.edit().putString("skin", s).apply()', '''if (core.host.loadSkin(s)) {
                        prefs.edit().putString("skin", s).apply()
                        core.host.applyOptions()
                    }''')
s=s.replace('if (s != shown)', 'if (s != shown || pic == null)')
s=s.replace('                is Source.Field -> d.hint\n', '')
s=required(s,'KeyEvent.KEYCODE_PROG_RED -> nav.close(this)\n                else', 'KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_PROG_RED -> nav.close(this)\n                else')
s=required(s,'KeyEvent.KEYCODE_DPAD_LEFT -> turn(-1)', 'KeyEvent.KEYCODE_DPAD_LEFT -> nav.close(this)')
s=required(s,'◄ ► Изменить    ОК Выбрать','◄ Назад    ► Изменить    ОК Выбрать')
write('SetupWindows',s)
s=read('Nav').replace('private val act: Activity, ','').replace('Handler(Looper.getMainLooper())','Handler()')
s=s.replace('fun say(s: String) {','fun say(s: String, duration: Long = 4000) {').replace('ui.postDelayed(hush, 4000)', 'ui.postDelayed(hush, duration)')
s=s.replace('osd.stack.remove(s); osd.update()', 'if (osd.stack.remove(s)) s.closed(); osd.update()').replace('osd.stack.clear(); osd.update()', 'val old=osd.stack.toList(); osd.stack.clear(); old.forEach { it.closed() }; osd.update()')
s=swap(s,'    inner class ActScr','    /** Enter text via TV keyboard.',between(current('Nav'),'    inner class ActScr','    /** Enter text via TV keyboard.'))
s=swap(s,'    fun measure','    private val hush','    fun measure(what: String) {}\n')
write('Nav',s.split('        val e = EditText')[0]+'''        Web.edit(title, value, pin) { v: String -> done(v.trim()); osd.invalidate() }
    }
}
''')
from providers import emit
emit(current, write, required, between, swap)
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
write('ClassicLayout',current('ClassicLayout'))
classicSkin=current('ClassicSkin')
classicSkin=required(classicSkin,'    private fun hit(c: Canvas, scr: Scr, r: Rect, index: Int) {}',
    '''    private fun hit(c: Canvas, scr: Scr, r: Rect, index: Int) {
        if (index == -1) c.bar(r) else c.hit(scr,r,index)
    }''')
write('ClassicSkin',classicSkin)
write('StudioLayout',current('StudioLayout'))
# webOS currently has one interface language and no Android language catalog.
write('StudioHelp', required(current('StudioHelp'), 'UiLanguage.locale.language == "ru"', 'true'))
write('StudioSkin',required(current('StudioSkin'),
    '    private fun hit(c: Canvas, scr: Scr, r: Rect, index: Int) {}',
    '''    private fun hit(c: Canvas, scr: Scr, r: Rect, index: Int) {
        if (index == -1) c.bar(r) else c.hit(scr,r,index)
    }'''))
write('DescriptionScroll',current('DescriptionScroll'))
s=read('Osd').replace('ctx: Context, ','').replace(': View(ctx)',': View()')
# Android's inline setup hint is for HDMI refresh-rate switching. The LG
# setup adapter has no such setting, so preserve the original list geometry.
if 'scr.text("inlineHelp")' in s:
    s=swap(s,'            if (name == "description" && scr.text("inlineHelp")','            val auto = if (name in DESC)','')
    s=required(s,', fitHelp: Boolean = false','')
    s=swap(s,'        if (fitHelp &&','        if (auto != null)','')
    s=swap(s,'    private fun setupHelp(', '    private fun listbox(', '')
    s=swap(s,'        // Legacy XML skins without a description slot','        // Consistent row and text sizes','')
    s=required(s,'if (inline == null) r else area','r')
    s=swap(s,'        if (inline != null && help != null) setupHelp(', '        rowLight = lightAt(', '')
s=s.replace(' || this is PinScreen','').replace('        if (scr is PinScreen) return pin(c, scr)','')
s=swap(s,'    private fun pin(', '    private fun legend(', '')
s=swap(s,'        if (session.protectedChannel(ch))', '        val nw = min(tp.measureText(ch.name)', '')
s=required(s,'internal fun classicLocked(c: Channel) = session.protectedChannel(c)', 'internal fun classicLocked(c: Channel) = (session as Host).lib.locked(c)')
s=s.replace('    fun protectedChannel(ch: Channel): Boolean','')
s=s.replace('    val displayTime = DisplayTime()','').replace('displayTime.', '').replace('Calendar.getInstance(zone)','Calendar.getInstance()')
s=s.replace('tp.measureText(label,0,it)', 'tp.measureText(label.take(it))').replace('tp.measureText(label,it + 1,label.length)', 'tp.measureText(label.drop(it+1))')
s=s.replace('            val label = row.cols.first()', '            c.hit(scr,cell,i)\n            val label = row.cols.first()')
s=swap(s,'    private val probeM','    private fun text(c: Canvas','''    private fun note(c: Canvas, drawn:String, full:String?, x:Float, base:Float, size:Float) {}
''')
# Draw just the lines inside the measured clip. StaticLayout on webOS takes
# the source offset and height, so clipped title lines need no canvas calls.
s=required(s,'c.translate(0f, -top.toFloat()); sl.draw(c); c.restore()', 'sl.draw(c,top,h); c.restore()')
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
        painter.beginFrame()
        descriptions.beginFrame()
        if (design != null) {
            if (scr.guide || look.dark != 0) return false
            c.save()
            try {
                c.scale(width/skin.width.toFloat(),height/skin.height.toFloat())
                studio.rows(c,scr,geometry(scr),now,true)
            } finally { c.restore() }
            return true
        }
        if (classicMode) {
            c.save()
            try {
                c.scale(width/skin.width.toFloat(),height/skin.height.toFloat())
                classic.rows(c, scr, now, true)
            } finally { c.restore() }
            return true
        }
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
                if(look.dark in 1..2)fill(c,rr,if(look.dark==1)0xA0000000.toInt() else Color.BLACK)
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
s=swap(s,'    private fun subtitles(c: Canvas)', '    private fun drawMessage(', '    private fun subtitles(c: Canvas) {}\n')
s=s.replace('    private fun hms(', '    private val ru = Locale("ru")\n' + between(classic('Osd'),'    private val cal = Calendar.getInstance()', '    private fun hms(')+'    private fun hms(')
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
# On a source change webOS may still report the last stream's dimensions and
# rate at HAVE_METADATA. Keep the native Dreambox indicators dark until the
# current stream has data, including the aspect check which reads vw/vh directly.
t=required(t,'    override val videoSize get() = player.video', '''    private val pendingDreamStream get() = osd.skin.name == "Default-FHD" && !player.ready
    override val videoSize get() = if (pendingDreamStream) null else player.video''')
t=required(t,'    override fun info(what: String): Boolean {','''    override fun info(what: String): Boolean {
        if (osd.skin.name == "Default-FHD") {
            if (!player.ready) return what == "IsStream"
            if ((vw <= 0f || vh <= 0f) && (what == "IsHD" || what == "Is4K" || what == "IsWidescreen")) return false
        }''')
t=required(t,'"Bitrate" -> player.bitrate.let','"Bitrate" -> if (pendingDreamStream) "" else player.bitrate.let')
t=t.replace('player.smooth = opt["smooth"] == 1','')
t=t.replace('osd.useSkin(Skin(name, store)); true','osd.useSkin(Skin(name, store)); osd.skin.preload(); true')
modern=current('MainActivity')
t=t[:t.index('    private fun longOk(')] + between(modern, '    private fun longOk(', '    companion object')
t=swap(t,'    private fun remind()', '    private fun setPlaylist',between(modern,'    private fun remind()', '    // --- channel updates').replace(' || nav.top is PinScreen || nav.editing','').replace('.filterNot { lib.hiddenChannel(it.first) }','.filterNot { lib.locked(it.first) }'))
t=required(t,'noButtons = !opt.on("colors")','noButtons = !opt.on("colors"); digits = opt.on("digits")')
t=t.replace('dark = opt["opacity"]', 'dark = opt["opacity"]; side = opt["side"]; gap = opt.num("gap") ?: 0; description = opt.on("description"); player.limits(opt)')
host=Path('port/Host.kt.in').read_text().replace('/*ANDROID*/',t)
for marker in ('opt.playbackBack(nav.bar != null)', 'Options.Back.HIDE_INFO -> nav.hideBar()', 'player.limits(opt)', 'ctl.remote("rw")', 'ctl.remote("up")', 'ctl.remote("down")'):
    if marker not in host:
        raise ValueError(f'Missing webOS host behavior: {marker}')
write('Host',host)

norm=between(read('Data'),'    companion object {\n        private val JUNK','        /** "202612')
write('Guide',Path('port/Guide.kt.in').read_text().replace('/*NORM*/',norm+'    }'))
