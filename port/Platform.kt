package ru.e2tv
import kotlin.js.Date
import kotlin.math.*

external val TV:dynamic
const val TAG="E2TV"
const val OK=13
const val DEF_SKIN="MX_Titanium_C"
val now:Long get()=clock()/1000
fun clock()=Date.now().toLong()
fun lap(what:String){}
fun iround(x:Float)=x.roundToInt()
fun tr(label:String)=label
fun day(t:Long)=TV.date(t.toDouble()*1000,"EE dd.MM").toString().replaceFirstChar { it.uppercase() }
fun hm(t:Long)=TV.date(t.toDouble()*1000,"HH:mm").toString()
fun <K,V> MutableMap<K,V>.putFirst(k:K,v:V){if(!containsKey(k))put(k,v)}
object BuildVersion { const val NAME="1.1.1" }
object Log {
    fun i(tag:String,msg:String){}
    fun w(tag:String,msg:String,x:Throwable?=null){TV.problem("warning",x?.message ?: msg)}
    fun e(tag:String,msg:String,x:Throwable){TV.problem(msg,x.message)}
}
object KeyEvent{
    const val KEYCODE_DPAD_CENTER=13
    const val KEYCODE_DPAD_LEFT=37
    const val KEYCODE_DPAD_UP=38
    const val KEYCODE_DPAD_RIGHT=39
    const val KEYCODE_DPAD_DOWN=40
    const val KEYCODE_BACK=461
    const val KEYCODE_ESCAPE=27
    const val KEYCODE_PAGE_UP=33
    const val KEYCODE_PAGE_DOWN=34
    const val KEYCODE_CHANNEL_UP=427
    const val KEYCODE_CHANNEL_DOWN=428
    const val KEYCODE_PROG_RED=403
    const val KEYCODE_PROG_GREEN=404
    const val KEYCODE_PROG_YELLOW=405
    const val KEYCODE_PROG_BLUE=406
    const val KEYCODE_MENU=458
    const val KEYCODE_GUIDE=85
    const val KEYCODE_INFO=457
    const val KEYCODE_MEDIA_PLAY_PAUSE=10252
    const val KEYCODE_MEDIA_STOP=413
    const val KEYCODE_MEDIA_PAUSE=19
    const val KEYCODE_MEDIA_PLAY=415
    const val KEYCODE_MEDIA_REWIND=412
    const val KEYCODE_MEDIA_FAST_FORWARD=417
    const val KEYCODE_MEDIA_PREVIOUS=424
    const val KEYCODE_MEDIA_NEXT=425
    const val KEYCODE_CAPTIONS=460
    const val KEYCODE_MEDIA_AUDIO_TRACK=222
    const val KEYCODE_LAST_CHANNEL=26
    const val KEYCODE_0=48
    const val KEYCODE_1=49
    const val KEYCODE_2=50
    const val KEYCODE_5=53
    const val KEYCODE_8=56
    const val KEYCODE_3=51
    const val KEYCODE_4=52
    const val KEYCODE_6=54
    const val KEYCODE_7=55
    const val KEYCODE_9=57
}
class Runnable(val run:()->Unit)
class Handler {
    private val timers=mutableMapOf<Runnable,MutableSet<Int>>()
    fun removeCallbacks(r:Runnable){timers.remove(r)?.forEach{TV.cancel(it)}}
    fun postDelayed(r:Runnable,ms:Long){
        val scheduled=timers.getOrPut(r){mutableSetOf()}
        var id=0
        id=TV.later(ms.toDouble(),{
            scheduled.remove(id)
            if(scheduled.isEmpty())timers.remove(r)
            r.run()
        })
        scheduled.add(id)
    }
    fun removeCallbacksAndMessages(x:Any?){timers.keys.toList().forEach(::removeCallbacks)}
}
class SharedPreferences {
    private val obj=TV.prefs
    val scope get() = obj["provider"] as? String ?: "M3U"
    // Keep the original provider's unprefixed preferences readable after an upgrade.
    private fun path(k: String): String {
        if (scope == obj.libraryOwner) return k
        return when {
            k == "channelRefs" || k == "channelLocks" || k == "own" || k == "favs" || k == "last" || k == "lastChannel" ||
            k in listOf("group","hideGroups","catOrder","remind","epg","ua","o_shift","o_gAll","o_gFav","o_sort") ||
            k.startsWith("cat:") || k.startsWith("omit:") || k.startsWith("extra:") || k.startsWith("fav/") -> "source:$scope:$k"
            else -> k
        }
    }
    fun getString(k:String,d:String?):String?=obj[path(k)] as? String ?: d
    fun getInt(k:String,d:Int):Int=obj[path(k)] as? Int ?: d
    fun getStringSet(k:String,d:Set<String>):Set<String>?=(obj[path(k)] as? Array<String>)?.toSet()?:d
    fun edit()=this
    fun putString(k:String,v:String?)=apply{obj[path(k)]=v}
    fun putInt(k:String,v:Int)=apply{obj[path(k)]=v}
    fun putStringSet(k:String,v:Set<String>)=apply{obj[path(k)]=v.toTypedArray()}
    fun remove(k:String)=apply{obj[path(k)]=null}
    fun apply(){TV.save()}
}
typealias JSONException=Throwable
class JSONObject {
    var o:dynamic=js("Object.create(null)")
    constructor()
    constructor(s:String){o=JSON.parse<dynamic>(s)}
    constructor(m:Map<String,String>){for((k,v) in m)o[k]=v}
    fun keys():List<String> = (TV.keys(o) as Array<String>).toList()
    fun getString(k:String):String=o[k].toString()
    fun isNull(k:String)=o[k]==null
    fun optString(k:String,def:String=""):String=if(isNull(k))def else getString(k)
    fun optInt(k:String)=optString(k).toIntOrNull()?:0
    fun optBoolean(k:String)=optString(k).equals("true",true)
    fun optJSONObject(k:String)=if(isObject(o[k]))getJSONObject(k) else null
    fun optJSONArray(k:String)=if(js("Array").isArray(o[k])==true)getJSONArray(k) else null
    fun getInt(k:String)=getString(k).toInt()
    fun getLong(k:String)=getString(k).toLong()
    fun getJSONObject(k:String)=JSONObject().also { it.o=o[k] }
    fun getJSONArray(k:String)=JSONArray(JSON.stringify(o[k]))
    fun put(k:String,v:Any?)=apply{o[k]=when(v){is Long->v.toDouble(); is JSONObject->v.o;is JSONArray->v.a;else->v}}
    override fun toString()=JSON.stringify(o)
}
private fun isObject(v:dynamic):Boolean=v!=null&&jsTypeOf(v)=="object"&&js("Array").isArray(v)!=true
class JSONArray(val a:Array<String>){
    constructor(s:String):this(JSON.parse<Array<String>>(s))
    constructor(l:List<String>):this(l.toTypedArray())
    fun length()=a.size
    fun getString(i:Int)=a[i]
    fun optJSONObject(i:Int):JSONObject?{
        val v=a.asDynamic()[i]
        return if(isObject(v)) JSONObject().also{it.o=v} else null
    }
    override fun toString()=JSON.stringify(a)
}
class Locale(val id:String)
class SimpleDateFormat(val fmt:String,l:Locale){fun format(d:Date):String=TV.date(d.getTime(),fmt)}
fun Date(t:Long)=kotlin.js.Date(t.toDouble())
fun String.format(vararg args:Number):String {
    var i=0
    return Regex("%(02)?d").replace(this){args[i++].toString().padStart(if(it.value=="%02d")2 else 1,'0')}
}
class Calendar(private val zone:String?=null) {
    var timeInMillis=clock()
    private val parts by lazy { zone?.let { TV.zoneParts(it,timeInMillis.toDouble()) as Array<Int> } }
    fun get(n:Int):Int {
        parts?.let { return if(n==HOUR)it[HOUR_OF_DAY-1]%12 else it[n-1] }
        val d=kotlin.js.Date(timeInMillis.toDouble());return when(n){
        YEAR->d.getFullYear();MONTH->d.getMonth();DAY_OF_MONTH->d.getDate();HOUR_OF_DAY->d.getHours()
        MINUTE->d.getMinutes();SECOND->d.getSeconds();else->d.getHours()%12}}
    companion object{
        const val YEAR=1;const val MONTH=2;const val DAY_OF_MONTH=3;const val HOUR_OF_DAY=4
        const val MINUTE=5;const val SECOND=6;const val HOUR=7
        fun getInstance()=Calendar()
    }
}
object Uri { fun decode(s:String):String=TV.decode(s) }
class LocalFile(val name:String,val path:String)
object Http {var userAgent="E2TV/${BuildVersion.NAME}"}
object Web{
    fun enc(s:String):String=TV.enc(s)
    fun forget()=TV.forget()
    fun edit(t:String,v:String,pin:Boolean,f:(String)->Unit){TV.edit(t,v,pin,f)}
    fun forgetLogos(){TV.forgetLogos()}
    fun logo(c:Channel):Bitmap?=c.logo?.let { bitmap(TV.logo(it)) }
}

object System {fun nanoTime()=clock()*1000000}
