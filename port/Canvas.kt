package ru.e2tv
import kotlin.math.*
class SkinStore {
    fun names()=Studio.ordered((TV.skins as Array<String>).toList(), DEF_SKIN)
    fun bitmap(path:String):Bitmap?=ru.e2tv.bitmap(TV.image(path))
    fun face(name:String,base:String):Typeface=Typeface(TV.face(name,base))
    fun tree(path:String):Node? {
        val root=TV.tree(path)?:return null
        fun parse(q:dynamic):Node {
            val n=Node(q.tag)
            for(k in (TV.keys(q.attr) as Array<String>))n.attrs[k]=q.attr[k]
            n.text=q.text
            for(i in 0 until (q.children.length as Int))n.children.add(parse(q.children[i]))
            return n
        }
        return parse(root)
    }
}
class Bitmap(val img:dynamic){
    val width:Int get()=img.naturalWidth
    val height:Int get()=img.naturalHeight
    fun getPixel(x:Int,y:Int):Int=TV.pixel(img,x,y)
}
fun bitmap(img:dynamic):Bitmap?=if(img==null) null else Bitmap(img)
class Typeface(val name:String){companion object{val SANS_SERIF=Typeface("sans-serif")}}
object Color{
    const val WHITE=-1; const val BLACK=-16777216;const val TRANSPARENT=0
    const val GRAY=-7829368;const val LTGRAY=-3355444;const val DKGRAY=-12303292
    fun alpha(c:Int)=c ushr 24
    fun red(c:Int)=(c ushr 16) and 255
    fun green(c:Int)=(c ushr 8) and 255
    fun blue(c:Int)=c and 255
    fun rgb(r:Int,g:Int,b:Int)=BLACK or (r shl 16) or (g shl 8) or b
}
data class Rect(var left:Int=0,var top:Int=0,var right:Int=0,var bottom:Int=0){
    constructor(r:Rect):this(r.left,r.top,r.right,r.bottom)
    fun width()=right-left
    fun height()=bottom-top
    fun centerX()=(left+right) shr 1
    fun centerY()=(top+bottom) shr 1
    fun exactCenterX()=(left+right)*0.5f
    fun exactCenterY()=(top+bottom)*0.5f
    fun contains(x:Int,y:Int)=x>=left&&x<right&&y>=top&&y<bottom
    val isEmpty get()=width()<=0||height()<=0
    fun offset(x:Int,y:Int){left+=x;right+=x;top+=y;bottom+=y}
    fun inset(x:Int,y:Int){left+=x;right-=x;top+=y;bottom-=y}
    companion object{fun intersects(a:Rect,b:Rect)=a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom}
}
class RectF(var left:Float,var top:Float,var right:Float,var bottom:Float){
    constructor(r:Rect):this(r.left.toFloat(),r.top.toFloat(),r.right.toFloat(),r.bottom.toFloat())
    fun width()=right-left
    fun height()=bottom-top
    fun centerX()=(left+right)*0.5f
    fun centerY()=(top+bottom)*0.5f
    fun inset(x:Float,y:Float){left+=x;right-=x;top+=y;bottom-=y}
}
object PorterDuff {enum class Mode{CLEAR}}
class PorterDuffXfermode(mode:PorterDuff.Mode)
object Shader {enum class TileMode{CLAMP}}
class LinearGradient(val x:Float,val y:Float,val x2:Float,val y2:Float,val a:Int,val b:Int,t:Shader.TileMode)
open class Paint(flags:Int=0){
    enum class Style{STROKE,FILL}
    enum class Cap{ROUND}
    var style=Style.FILL
    var color=Color.BLACK
    var alpha=255
    var strokeWidth=1f
    var strokeCap:Cap?=null
    var shader:LinearGradient?=null
    var xfermode:PorterDuffXfermode?=null
    companion object{const val FILTER_BITMAP_FLAG=2;const val ANTI_ALIAS_FLAG=1;const val SUBPIXEL_TEXT_FLAG=128}
}
class TextPaint(flags:Int):Paint(flags){
    var typeface=Typeface.SANS_SERIF
    var textSize=28f
    var isFakeBoldText=false
    constructor(p:TextPaint):this(0){typeface=p.typeface;textSize=p.textSize;isFakeBoldText=p.isFakeBoldText;color=p.color}
    class Metrics(val ascent:Float,val descent:Float)
    val fontMetrics get()=Metrics(-textSize*(TV.ascent(typeface.name) as Float),textSize*(TV.descent(typeface.name) as Float))
    fun measureText(s:String):Float=TV.measure(s,typeface.name,textSize,isFakeBoldText)
}
object TextUtils {
    enum class TruncateAt{END}
    fun ellipsize(s:String,p:TextPaint,w:Float,mode:TruncateAt):String {
        if(p.measureText("…")>w)return ""
        var a=0;var b=s.length
        while(a<b){val m=(a+b+1)/2;if(p.measureText(s.take(m)+"…")<=w)a=m else b=m-1}
        return s.take(a).trimEnd()+"…"
    }
}
open class View{
    val width:Int get()=TV.width
    val height:Int get()=TV.height
    fun invalidate(){TV.repaint()}
    open fun onDraw(c:Canvas){}
}
class Canvas(val current:Scr?){
    val ctx=TV.ctx
    var saveCount=1
    private var dx=0f;private var dy=0f;private var sx=1f;private var sy=1f
    private val saved=mutableListOf<FloatArray>()
    fun save(){saved.add(floatArrayOf(dx,dy,sx,sy));ctx.save();saveCount++}
    fun restore(){val a=saved.removeAt(saved.lastIndex);dx=a[0];dy=a[1];sx=a[2];sy=a[3];ctx.restore();saveCount--}
    fun restoreToCount(n:Int){while(saveCount>n)restore()}
    fun saveLayerAlpha(x:Float,y:Float,w:Float,h:Float,a:Int){save();ctx.globalAlpha=a/255.0}
    fun scale(x:Float,y:Float){sx*=x;sy*=y;ctx.scale(x,y)}
    fun translate(x:Float,y:Float){dx+=x*sx;dy+=y*sy;ctx.translate(x,y)}
    fun animateText(w:Int,h:Int,paint:()->Double){TV.animateText(dx,dy,sx,sy,w,h,paint)}
    fun clipRect(r:Rect)=clipRect(r.left,r.top,r.right,r.bottom)
    fun clipRect(x:Int,y:Int,r:Int,b:Int){ctx.beginPath();ctx.rect(x,y,r-x,b-y);ctx.clip()}
    fun bar(r:Rect){TV.setBar(dx+r.left*sx,dy+r.top*sy,r.width()*sx,r.height()*sy)}
    fun header(scr:Scr,r:Rect){
        hit(scr,r,-4)
        hit(scr,Rect(r.left,r.top-64,r.left+120,r.top+60),-3)
    }
    fun hit(scr:Scr,r:Rect,i:Int){if(scr===current)TV.hit(i,dx+r.left*sx,dy+r.top*sy,r.width()*sx,r.height()*sy)}
    fun drawBitmap(b:Bitmap,x:Float,y:Float,p:Paint){ctx.drawImage(b.img,x,y)}
    fun drawBitmap(b:Bitmap,s:Rect?,r:Rect,p:Paint)=drawBitmap(b,s,RectF(r),p)
    fun drawBitmap(b:Bitmap,s:Rect?,r:RectF,p:Paint){
        if(p.alpha!=255){ctx.save();ctx.globalAlpha=(ctx.globalAlpha as Double)*p.alpha/255.0}
        if(s==null)ctx.drawImage(b.img,r.left,r.top,r.width(),r.height())
        else ctx.drawImage(b.img,s.left,s.top,s.width(),s.height(),r.left,r.top,r.width(),r.height())
        if(p.alpha!=255)ctx.restore()
    }
    fun drawRect(r:Rect,p:Paint)=drawRect(RectF(r),p)
    fun drawRect(r:RectF,p:Paint)=drawRoundRect(r,0f,0f,p)
    fun drawRoundRect(r:RectF,rx:Float,ry:Float,p:Paint){
        val g=p.shader
        val fill:dynamic=if(g!=null)TV.gradient(g.x,g.y,g.x2,g.y2,g.a,g.b) else TV.color(p.color)
        TV.rect(r.left,r.top,r.width(),r.height(),rx,fill,p.xfermode!=null,if(p.style==Paint.Style.STROKE)p.strokeWidth else 0f)
    }
    fun drawCircle(x:Float,y:Float,r:Float,p:Paint){ctx.fillStyle=TV.color(p.color);ctx.beginPath();ctx.arc(x,y,r,0,PI*2);ctx.fill()}
    fun drawLine(x:Float,y:Float,x2:Float,y2:Float,p:Paint){ctx.lineCap=if(p.strokeCap!=null)"round" else "butt";ctx.lineWidth=p.strokeWidth;ctx.strokeStyle=TV.color(p.color);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()}
    fun drawText(s:String,x:Float,y:Float,p:TextPaint){TV.text(s,x,y,p.typeface.name,p.textSize,p.color,p.isFakeBoldText)}
}
object Layout {enum class Alignment{ALIGN_CENTER,ALIGN_OPPOSITE,ALIGN_NORMAL}}
class StaticLayout(val s:String,val p:TextPaint,val w:Int){
    private var align=Layout.Alignment.ALIGN_NORMAL
    private val lines=mutableListOf<Pair<Int,Int>>()
    private var lineH=ceil(p.fontMetrics.descent-p.fontMetrics.ascent).toInt()
    fun setLineSpacing(add:Float,mult:Float)=apply{lineH=((p.fontMetrics.descent-p.fontMetrics.ascent)*mult+add).roundToInt().coerceAtLeast(1)}
    val lineCount get()=lines.size
    fun getLineTop(i:Int)=lineH*i
    fun getLineBottom(i:Int)=lineH*(i+1)
    fun getLineStart(i:Int)=lines[i].first
    fun getLineEnd(i:Int)=lines[i].second
    fun getLineBaseline(i:Int)=getLineTop(i)-p.fontMetrics.ascent.toInt()
    fun getLineLeft(i:Int):Float {
        val left=w-p.measureText(line(i))
        return when(align){Layout.Alignment.ALIGN_CENTER->left/2;Layout.Alignment.ALIGN_OPPOSITE->left;else->0f}
    }
    private fun line(i:Int)=s.substring(getLineStart(i),getLineEnd(i)).trimEnd()
    fun draw(c:Canvas,offset:Int=0,height:Int=lineCount*lineH){
        val end=min(lineCount,(offset+height+lineH-1)/lineH)
        for(i in offset/lineH until end)c.drawText(line(i),getLineLeft(i),(getLineBaseline(i)-offset).toFloat(),p)
    }
    fun setAlignment(a:Layout.Alignment)=apply{align=a}
    fun setIncludePad(b:Boolean)=this
    fun build():StaticLayout {
        var i=0
        do {
            val stop=s.indexOf('\n',i).let{if(it<0)s.length else it}
            if(i==stop)lines.add(i to i)
            while(i<stop){
                var end=i
                while(end<stop){
                    val k=s.indexOf(' ',end).let{if(it<0)stop else min(it+1,stop)}
                    if(p.measureText(s.substring(i,k).trimEnd())>w)break
                    end=k
                }
                if(end==i){end++;while(end<stop&&p.measureText(s.substring(i,end+1))<=w)end++}
                lines.add(i to end);i=end
            }
            i=stop+1
        }while(i<=s.length)
        return this
    }
    object Builder{fun obtain(s:String,a:Int,b:Int,p:TextPaint,w:Int)=StaticLayout(s,p,w)}
}
