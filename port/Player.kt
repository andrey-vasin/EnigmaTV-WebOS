package ru.e2tv
object C {const val COLOR_TRANSFER_ST2084=6;const val COLOR_TRANSFER_HLG=7}
class MediaColor(val colorTransfer:Int)
class Format(val width:Int,val height:Int,val frameRate:Float,val channelCount:Int,val codec:String?,val colorInfo:MediaColor?)
class Player{
    var backups:List<String> = emptyList()
        set(value){ field=value; TV.alternates(value.toTypedArray()) }
    fun selectTracks(audio:String?, text:String?) { TV.chosenAudio=audio; TV.chosenText=text }
    fun limits(opt: Options) { TV.attempts=opt["retry"]; TV.timeout=opt.num("timeout")?:15
        TV.subtitleStyle(opt["subFamily"],opt.num("subSize")?:0,opt["subColor"],opt["subStroke"],opt["subBackground"]) }
    fun volume(delta:Int) { TV.volume(delta) }
    var paused=false
        set(v){if(field!=v){field=v;TV.pause(v)}}
    val playing:Boolean get()=!paused && !TV.video.paused && ready
    val ready:Boolean get()=(TV.video.readyState as Int)>=2
    val seekable:Boolean get()=TV.seekable()
    val positionSec:Long get()=(TV.video.currentTime as Double).toLong()
    val bitrate:Int get()=TV.rate
    val video:Format? get()=if((TV.video.videoHeight as Int)>0)Format(TV.video.videoWidth,TV.video.videoHeight,TV.fps,0,TV.videoCodec,null)else null
    val audio:Format? get()=if(ready)Format(0,0,0f,TV.channelCount,TV.audioCodec,null)else null
    fun play(u:String,h:Map<String,String>,fresh:Boolean){TV.play(u,JSONObject(h).o,fresh,backups.toTypedArray())}
    fun prefer(a:String?,s:String?){TV.prefer(a,s)}
    fun stop(){TV.stop()}
    fun seekTo(pos:Long){TV.video.currentTime=pos.toDouble()}
    fun tracks(text:Boolean):List<Triple<String,Boolean,()->Unit>>{
        val a=TV.tracks(text)
        return List(a.length as Int){i->Triple(a[i].name as String,a[i].active as Boolean,{ TV.track(text,i);Unit })}
    }
    companion object{fun codec(f:Format?)=f?.codec}
}
