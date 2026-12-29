/* Canvas implementation of the Android skin's drawing primitives. */
(function(T){
'use strict'
const canvas=document.getElementById('osd')
let ctx=canvas.getContext('2d')
T.ctx=ctx
T.width=canvas.width;T.height=canvas.height
let raf=0,hits=[],barRect=null,layoutVersion=0,dirty=false
const catalog=new Set(ASSETS),images=new Map(),logos=new Map(),byFace=Object.create(null)
T.skins=SKIN_NAMES
const widths=new Map(),colors=new Map()
T.tile=function(im,x,y,w,h){
 if(!im.pattern)im.pattern=ctx.createPattern(im,'repeat')
 ctx.save();ctx.translate(x,y);ctx.fillStyle=im.pattern;ctx.fillRect(0,0,w,h);ctx.restore()
}
// Keep the background under moving text so animation never repaints the
// channel list, touches its hit boxes or requests more logos.
const textLayers=[],textTimers=[]
T.stopText=function(){
 for(const id of textTimers)clearTimeout(id)
 textTimers.length=0
}
T.deferText=function(delay,draw){textTimers.push(setTimeout(draw,delay))}
T.animateText=function(x,y,sx,sy,w,h,paint){
 const i=textTimers.length
 const left=Math.floor(x),top=Math.floor(y),width=Math.ceil(x+w*sx)-left,height=Math.ceil(y+h*sy)-top
 const layer=textLayers[i]||(textLayers[i]=document.createElement('canvas'))
 if(layer.width!==width||layer.height!==height){layer.width=width;layer.height=height}
 const bg=layer.getContext('2d')
 bg.clearRect(0,0,width,height)
 bg.drawImage(canvas,left,top,width,height,0,0,width,height)
 function update(first){
  if(!first&&(T.fast||document.hidden))return
  ctx.save()
  try{
   ctx.setTransform(sx,0,0,sy,x,y)
   ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
   if(!first){
    ctx.setTransform(1,0,0,1,0,0)
    ctx.clearRect(left,top,width,height)
    ctx.drawImage(layer,left,top)
    ctx.setTransform(sx,0,0,sy,x,y)
   }
   const delay=paint()
   if(delay>0)textTimers[i]=setTimeout(update,delay,false)
  }finally{ctx.restore()}
 }
 update(true)
}
T.clear=function(){ctx.clearRect(0,0,canvas.width,canvas.height)}
T.repaint=function(){
 if(!raf)raf=requestAnimationFrame(function(){
  raf=0
  if(!T.draw)return
  hits=[];barRect=null;ctx.save()
  try{T.draw()}
  catch(e){T.problem('draw',e.message);throw e}
  finally{ctx.restore()}
 })
}
T.hit=function(i,x,y,w,h){
 const p=[x,y,w,h]
 hits.push([i,p[0],p[1],p[0]+p[2],p[1]+p[3]])
}
T.setBar=function(x,y,w,h){barRect=[-1,x,y,x+w,y+h]}
T.find=function(x,y){
 function inside(r){return x>=r[1]&&x<r[3]&&y>=r[2]&&y<r[4]}
 for(let i=hits.length-1;i>=0;i--)if(inside(hits[i]))return hits[i][0]
 return barRect&&inside(barRect)?-1:-2
}
T.tree=function(path){
 if(!catalog.has(path))return null
 const xhr=new XMLHttpRequest()
 xhr.open('GET','skins/'+path,false)
 xhr.overrideMimeType('text/plain;charset=utf-8');xhr.send()
 const root=new DOMParser().parseFromString(xhr.responseText,'application/xml').documentElement
 if(root.nodeName==='parsererror')throw Error('skin.xml: '+path)
 function parse(node){
  const n={tag:node.nodeName,attr:Object.create(null),children:[],text:node.nodeName==='convert'?node.textContent.trim():''}
  for(let i=0;i<node.attributes.length;i++){let a=node.attributes[i];n.attr[a.name]=a.value}
  for(let i=0;i<node.childNodes.length;i++){let c=node.childNodes[i];if(c.nodeType===1)n.children.push(parse(c))}
  return n
 }
 images.clear();layoutVersion++
 return parse(root)
}
function request(cache,key,url,skin){
 let img=cache.get(key)
 if(img)return img.complete&&img.naturalWidth?img:null
 const gen=layoutVersion
 img=new Image()
 cache.set(key,img)
 if(cache.size>240)cache.delete(cache.keys().next().value)
 img.onload=function(){
  if(skin&&gen===layoutVersion){dirty=true}
  if(!T.fast)T.repaint()
 }
 img.onerror=function(){img.failed=true}
 img.src=url
 return null
}
T.relayoutNeeded=function(){const d=dirty;dirty=false;return d}
T.image=function(path){return catalog.has(path)?request(images,path,'skins/'+path,true):null}
T.logo=function(path){if(T.fast&&!logos.has(path))return null;return /^https?:\/\//i.test(path)?request(logos,path,path,false):null}
T.forgetLogos=function(){logos.clear()}
const sample=document.createElement('canvas'),sc=sample.getContext('2d')
T.pixel=function(im,x,y){
 if(!im.px){
  sample.width=im.naturalWidth;sample.height=im.naturalHeight
  try{sc.drawImage(im,0,0);im.px=sc.getImageData(0,0,sample.width,sample.height).data}
  catch(e){im.px=[]}
 }
 const i=4*(x+y*im.naturalWidth),b=im.px
 return (b[i+3]<<24)|(b[i]<<16)|(b[i+1]<<8)|b[i+2]
}
T.face=function(skin,f){
 const spec=FACES[f];if(!spec)return 'sans-serif'
 const id=spec[0]
 if(!byFace[id]){
  byFace[id]=spec
  const path=(spec[3]?'runtime/':'skins/fonts/')+encodeURIComponent(f)
  const font=new FontFace(id,'url("'+path+'")')
  document.fonts.add(font)
  font.load().then(function(){dirty=true;widths.clear();T.repaint()},function(){T.problem('font',f)})
 }
 return id
}
T.ascent=function(id){return byFace[id]?byFace[id][1]:.928}
T.descent=function(id){return Math.abs(byFace[id]?byFace[id][2]:.235)}
function font(name,size,bold){ctx.font=(bold?'bold ':'')+size+'px '+name+', sans-serif'}
T.measure=function(s,n,z,b){
 const key=n+'@'+z+(b?'b':'n')+s
 const v=widths.get(key)
 if(v!==undefined)return v
 font(n,z,b)
 const w=ctx.measureText(s).width
 if(widths.size>=5000)widths.clear()
 widths.set(key,w);return w
}
T.color=function(c){if(colors.has(c))return colors.get(c);const v='rgba('+((c>>>16)&255)+','+((c>>>8)&255)+','+(c&255)+','+(c>>>24)/255+')';colors.set(c,v);return v}
T.text=function(s,x,y,n,z,c,b){font(n,z,b);ctx.fillStyle=T.color(c);ctx.fillText(s,x,y)}
T.gradient=function(x,y,r,b,c,d){let g=ctx.createLinearGradient(x,y,r,b);g.addColorStop(0,T.color(c));g.addColorStop(1,T.color(d));return g}
T.rect=function(x,y,w,h,r,fill,clear,stroke){
 if(w<=0||h<=0)return
 if(clear&&!r){ctx.clearRect(x,y,w,h);return}
 if(clear){ctx.save();ctx.globalCompositeOperation='destination-out';fill='#000'}
 if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle=fill}else ctx.fillStyle=fill
 if(!r){if(stroke)ctx.strokeRect(x,y,w,h);else ctx.fillRect(x,y,w,h);return}
 r=Math.min(w/2,h/2,r)
 ctx.beginPath();ctx.moveTo(x+r,y)
 ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r)
 ctx.closePath();if(stroke)ctx.stroke();else ctx.fill()
 if(clear)ctx.restore()
}
})(TV)
