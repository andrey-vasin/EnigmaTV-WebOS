"""Use the Android catalogue, form schema, playlist parser and catch-up rules verbatim where possible."""
from pathlib import Path


def emit(current, write, required, between, swap):
    def port(name):
        return Path('port', name + '.kt.in').read_text(encoding='utf-8')

    write('OperatorStreams', current('OperatorStreams'))
    profiles = current('Profiles')
    catalog = between(profiles, 'object Profiles {', '    fun current(')
    catalog += between(profiles, '    fun recent(', '    fun activate(')
    fields = between(profiles, 'val fields = setOf(', ')') + ')'
    source = current('Source')
    schema = between(source, '    class Field(', '    fun shown(')
    schema = required(schema, ', Field("file", "Файл плейлиста")', '')
    setter = between(source, '    fun set(k: String, raw:', '    fun snapshot()')
    setter = swap(setter, '        if (k == "playlist"', '        if (k == "hours"', '''        if (k == "playlist" && v.isNotEmpty()) {
            v = Provider.normalize(v)
            require(Provider.web(v))
        }
''').replace('ProfilePrefs.fields', 'Profiles.fields')
    s = port('Source').replace('/*CATALOG*/', catalog + '    ' + fields + '\n}')
    s = s.replace('/*SCHEMA*/', schema + setter)
    s = s.replace('/*EDEM*/', between(source, '        fun edem(line:', '        val pl = if (cached())'))
    s = s.replace('/*CONSTANTS*/', '\n'.join(l for l in source.splitlines() if 'private const val EDEM_' in l))
    write('Source', s)

    w = current('SourceWindows').split('    fun manage()')[0] + '}\n'
    w = w.replace('fun choose() = core.parental.provider {','fun choose() {')
    w = swap(w, '    fun configure(', '    private fun slots(', '''    fun settings() {
        if (source.m3u) slots() else edit(source.forId(source.id))
    }

''')
    w = swap(w, '    private var selecting', '    private fun edit(', port('Selection') + '\n')
    w = swap(w, '                f.id == "file"', '                f.options.isNotEmpty()', '')
    w = w.replace('secret = f.id', 'pin = f.id')
    w = swap(w, '                            if (answer == "Да")', '                        }\n                    }\n                    is Source.Field', '''                            if (answer == "Да") {
                                if (TV.forgetSource(saved.id) == true) {
                                    nav.close(this)
                                    slots(saved.id)
                                } else nav.say("Не удалось сохранить настройки")
                            }
''')
    w = w.replace('if (selecting)', 'if (pending != null)')
    write('SourceWindows', w)

    p = current('Provider')
    p = swap(p, '    fun enc(', '    fun normalize(', '    fun enc(v: String): String = TV.providerEncode(v)\n')
    p = swap(p, '    fun web(', '    fun server(', '    fun web(v: String): Boolean = TV.providerWeb(normalize(v))\n')
    p = p.replace('Regex("(?i)[0-9a-f]{2}(:[0-9a-f]{2}){5}")', 'Regex("[0-9a-fA-F]{2}(:[0-9a-fA-F]{2}){5}")')
    p = p.replace('fun xtream(', 'suspend fun xtream(').replace('fun shura(', 'suspend fun shura(')
    p = p.replace('fetch: (String) -> String', 'fetch: suspend (String) -> String')
    p = p.replace('org.json.JSONArray(', 'JSONArray(').replace('PlaylistIO.checked(', '(')
    p = required(p, 'it in java.util.TimeZone.getAvailableIDs()', 'TV.supportsZone(it) == true')
    write('Provider', p)

    # Keep the webOS channel identity, renderer and lightweight cache. The address
    # algorithms (including Only4) and M3U parsing come from the same Git revision.
    d = current('Data').split('object Http')[0]
    d = swap(d, '    /** Favorite key', '    /** Recorded program URL', '''    val key = "$name|$group"
    var ref = key
    var epgId: String? = null
    var restricted = false
    var origin = ""
    var serverZone: String? = null
    val hasArchive get() = archiveSeconds > 0

''').replace('val archiveSeconds:', 'var archiveSeconds:')
    d = swap(d, '            val c = Calendar.getInstance(', '                .apply { timeInMillis',
             '            val c = Calendar(serverZone ?: if (catchup == "xc") "UTC" else null)\n')
    d = d.replace('.format(Locale.ROOT, ', '.format(')
    d = swap(d, '    fun decode(', '    fun parse(', '')
    d = d.replace('            PlaylistIO.checkActive()\n', '').replace('PlaylistIO.LINE', '65536')
    d = required(d, 'if (out.size >= PlaylistIO.CHANNELS) throw PlaylistIO.TooLarge()', 'require(out.size < 50000)')
    d = d.replace('                            it.streamId = at["e2-stream-id"]\n', '')
    write('Data', d)
