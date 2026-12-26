/* LG's video plane sits below the transparent skin canvas. */
(function(T){
'use strict'
const v=T.video=document.getElementById('video')
let desiredAudio=null,desiredSub=null,retry=0,failures=0,paused=false,source='',stamp=0,waiting=0,frame=0,bytes=0,still=0,version=0
T.fps=0;T.rate=0;T.videoCodec=null;T.audioCodec=null;T.channelCount=0
T.position=function(x,y,w,h,mode,small){
 const s=v.style
 s.left=x*100+'%';s.top=y*100+'%';s.width=w*100+'%';s.height=h*100+'%'
 s.objectFit=mode===1?'fill':mode===2&&!small?'cover':'contain'
}
T.black=on=>document.getElementById('black').hidden=!on
T.seekable=()=>!!v.seekable.length&&isFinite(v.duration)&&v.duration>0
function tracks(text){return Array.prototype.slice.call((text?v.textTracks:v.audioTracks)||[])}
function active(t,text){return text?t.mode==='showing':t.enabled}
T.tracks=function(text){
 const a=tracks(text).map((t,i)=>({name:(i+1)+'. '+[t.label,t.language].filter(Boolean).join(', '),active:!!active(t,text)}))
 if(text&&a.length)a.unshift({name:'Выключить',active:!a.some(t=>t.active)})
 return a
}
T.track=function(text,i){
 if(text)i--
 tracks(text).forEach((t,k)=>{if(text)t.mode=k===i?'showing':'disabled';else t.enabled=k===i})
}
function choose(text,lang){
 if(text&&lang===null){T.track(true,0);return}
 if(!text&&!lang)return
 const i=tracks(text).findIndex(t=>!lang||String(t.language).toLowerCase().indexOf(lang)===0)
 if(i>=0)T.track(text,text?i+1:i)
}
T.prefer=function(a,s){desiredAudio=a;desiredSub=s;choose(false,a);choose(true,s)}
function start(){
 if(paused||!source)return
 const id=version
 let r=v.play()
 if(r&&r.catch)r.catch(err=>{if(id===version&&err.name!=='AbortError'&&!paused)lost()})
}
function tune(){
 T.streamReset();frame=bytes=stamp=0
 clearTimeout(retry);retry=0;waiting=still=0;version++
 // Setting src already begins resource selection. A second load() aborts it
 // and drops the current video plane on channel changes.
 v.src=source
 start()
}
function lost(){
 if(!source||paused||retry||document.hidden)return
 if(navigator.onLine===false){T.trouble('Нет интернета');return}
 if(++failures>1)T.trouble('Канал не отвечает, пробую снова…')
 retry=setTimeout(tune,failures===1?300:Math.min(2000*failures,10000))
}
T.stop=function(){
 T.streamReset()
 clearTimeout(retry);retry=0;source='';version++;v.pause();v.removeAttribute('src');v.load()
}
T.play=function(url,headers,fresh){
 failures=0;paused=false;source=url
 if(!/^https?:\/\//i.test(url)){T.stop();T.black(false);T.hideSplash();T.trouble('Формат потока не поддерживается телевизором');return}
 T.trouble(null);tune()
}
v.onloadedmetadata=()=>T.prefer(desiredAudio,desiredSub)
v.onplaying=function(){
 clearTimeout(retry);retry=0;failures=0;waiting=0;still=0;stamp=Date.now()
 bytes=(v.webkitVideoDecodedByteCount||0)+(v.webkitAudioDecodedByteCount||0)
 frame=v.webkitDecodedFrameCount||0
 T.hideSplash();T.black(false);T.playing()
 T.streamPlaying(source)
}
v.onerror=lost
v.onended=function(){if(source&&!T.ended())lost()}
window.addEventListener('online',()=>{if(source&&!paused&&!document.hidden)lost()})
T.pause=function(p){paused=p;if(p){clearTimeout(retry);retry=0;v.pause()}else if(v.error)lost();else start()}
T.playerTick=function(){
 if(paused||!source||document.hidden||retry)return
 waiting=v.readyState<2?waiting+1:0
 if(waiting>=15)return lost()
 const elapsed=Date.now()-stamp,frames=v.webkitDecodedFrameCount||0
 if(elapsed>0&&frames>0&&frame>0){
  still=frames===frame?still+1:0
  if(still>=10)return lost()
  if(elapsed>900&&frames>frame)T.fps=(frames-frame)*1000/elapsed
 }
 const b=(v.webkitVideoDecodedByteCount||0)+(v.webkitAudioDecodedByteCount||0)
 if(!T.hasSegmentRate()&&elapsed>0&&b>bytes&&bytes>0)T.rate=Math.round((b-bytes)*8/elapsed)
 frame=frames;bytes=b;stamp=Date.now()
 T.streamTick()
}
})(TV)
