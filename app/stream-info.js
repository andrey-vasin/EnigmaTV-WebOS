/* webOS 4's native player may report zero decoded bytes and no track formats.
   Sample metadata only after playback starts. Do not retain or log provider URLs. */
(function(T){
'use strict'
const video={2:'MPEG-2',27:'H.264',36:'HEVC'},audio={3:'MPEG',4:'MPEG',15:'AAC',17:'AAC',129:'AC3',135:'E-AC3'}
const maxList=1048576,packet=188,limit=packet*3
let current=null

function resolve(path,base){
 try{
  const u=new URL(path,base)
  if(/^https?:$/.test(u.protocol)&&!u.username&&!u.password)return u.href
 }catch(e){}
 return ''
}
function repaint(){if(T.status&&T.status.bar)T.repaint()}
function publish(job,vc,ac){
 if(current!==job)return
 if(vc)T.videoCodec=vc
 if(ac)T.audioCodec=ac
 repaint()
}
// Read only complete PAT/PMT sections in the leading transport packets.
// Omit ambiguous audio formats if the player does not expose its selected PID.
function formats(b){
 let map=-1
 for(let i=0;i+packet<=b.length;i+=packet){
  if(b[i]!==71||(b[i+1]&192)!==64||!(b[i+3]&16))continue
  const pid=((b[i+1]&31)<<8)|b[i+2]
  if(pid!==0&&pid!==map)continue
  let j=i+4
  if(b[i+3]&32)j+=1+b[j]
  if(j>=i+packet)continue
  j+=1+b[j]
  if(j+12>i+packet)continue
  const end=j+3+((b[j+1]&15)<<8)+b[j+2]-4
  if(end+4>i+packet)continue
  if(pid===0&&b[j]===0){
   for(let k=j+8;k+4<=end;k+=4){
    if(!b[k]&&!b[k+1])continue
    if(map!==-1)return []
    map=((b[k+2]&31)<<8)+b[k+3]
   }
  }else if(pid===map&&b[j]===2){
   let k=j+12+((b[j+10]&15)<<8)+b[j+11]
   const v=new Set(),a=new Set()
   while(k+5<=end){
    let type=b[k]
    const next=k+5+((b[k+3]&15)<<8)+b[k+4]
    if(next>end)return []
    if(type===6)for(let d=k+5;d+2<=next;d+=2+b[d+1]){
     if(b[d]===106)type=129
     if(b[d]===122)type=135
    }
    if(video[type])v.add(video[type])
    if(audio[type])a.add(audio[type])
    k=next
   }
   return [v.size===1?Array.from(v)[0]:null,a.size===1?Array.from(a)[0]:null]
  }
 }
 return []
}
function probe(job,segment){
 if(job.probed||typeof fetch!=='function'||segment.encrypted||segment.range||segment.init)return
 job.probed=true
 // Some servers ignore Range. Cancel immediately instead of reading a whole segment.
 const controller=typeof AbortController==='function'?new AbortController():null
 const opts={headers:{Range:'bytes=0-'+(limit-1)}}
 if(controller)opts.signal=controller.signal
 let reader,closed=false
 const stop=()=>{
  if(closed)return
  closed=true
  clearTimeout(timer)
  if(reader)reader.cancel().catch(()=>{})
  if(controller)controller.abort()
  job.abortProbe=null
 }
 job.abortProbe=stop
 const timer=setTimeout(stop,4000)
 fetch(segment.url,opts).then(r=>{
  if(!r.body)return stop()
  const stream=r.body.getReader()
  if(closed||job!==current||r.status!==206){
   stream.cancel().catch(()=>{});return stop()
  }
  reader=stream
  const b=new Uint8Array(limit)
  let n=0
  function read(){
   return reader.read().then(chunk=>{
    if(closed)return
    if(!chunk.done){
     const piece=chunk.value.subarray(0,limit-n)
     b.set(piece,n);n+=piece.length
     if(n<limit)return read()
    }
    const pair=formats(b.subarray(0,n))
    stop()
    publish(job,pair[0],pair[1])
   })
  }
  return read()
 }).catch(stop)
}
function request(job,url,method,receive){
 const x=new XMLHttpRequest()
 job.requests.add(x)
 function done(){
  if(!job.requests.delete(x)||current!==job)return
  receive(x)
 }
 try{
  x.open(method,url,true)
  x.timeout=4500
  if(method==='GET'){
   x.onreadystatechange=()=>{if(x.readyState===2&&Number(x.getResponseHeader('Content-Length'))>maxList)x.abort()}
   x.onprogress=e=>{if(e.loaded>maxList)x.abort()}
  }
  x.onloadend=done
  x.send()
 }catch(e){done()}
}
function readList(text){
 const segments=[],variants=[]
 let duration=0,range=0,time=0,encrypted=false,init=false,variant=''
 for(const raw of text.split('\n')){
  const line=raw.trim()
  if(!line)continue
  if(line.indexOf('#EXT-X-STREAM-INF:')===0)variant=line
  else if(line.indexOf('#EXTINF:')===0)duration=parseFloat(line.slice(8))
  else if(line.indexOf('#EXT-X-BYTERANGE:')===0)range=parseInt(line.slice(17),10)
  else if(line.indexOf('#EXT-X-KEY:')===0)encrypted=!/METHOD=NONE(?:,|$)/.test(line)
  else if(line.indexOf('#EXT-X-MAP:')===0)init=true
  else if(line[0]!=='#'){
   if(variant){
    const res=/RESOLUTION=(\d+)x(\d+)/i.exec(variant)
    variants.push({path:line,spec:variant,w:res&&+res[1],h:res&&+res[2]})
    variant=''
   }else if(duration>0&&isFinite(duration)){
    segments.push({path:line,duration,range,init,encrypted,time})
    time+=duration
   }
   duration=range=0
  }
 }
 return {segments,variants}
}
function master(job,variants,base){
 const fits=variants.length===1?variants:variants.filter(v=>v.w===T.video.videoWidth&&v.h===T.video.videoHeight)
 if(fits.length!==1)return
 const v=fits[0],m=/CODECS="([^"]+)"/i.exec(v.spec)
 if(m){
  const codecs=m[1].toLowerCase()
  const vc=/avc[13]/.test(codecs)?'H.264':/hvc1|hev1/.test(codecs)?'HEVC':/av01/.test(codecs)?'AV1':/vp09/.test(codecs)?'VP9':null
  const ac=/mp4a\.40\./.test(codecs)?'AAC':/ec-3/.test(codecs)?'E-AC3':/ac-3/.test(codecs)?'AC3':null
  publish(job,vc,ac)
 }
 const url=resolve(v.path,base)
 if(url)playlist(job,url,true)
}
function sample(job,segments,base,vod){
 const t=T.video.currentTime||0
 let start=Math.max(0,segments.length-4)
 if(vod){
  const i=segments.findIndex(s=>s.time+s.duration>t)
  if(i>=0)start=Math.min(i,start)
 }
 const selected=segments.slice(start,start+4).filter(s=>s.duration>=.5)
 if(!selected.length)return
 selected.forEach(s=>{s.url=resolve(s.path,base)})
 const first=selected.find(s=>s.url&&!s.range&&!s.encrypted&&!s.init)
 if(first&&(!T.videoCodec||!T.audioCodec))probe(job,first)
 const rates=[]
 let next=0,pending=0
 function take(){
  if(job!==current)return
  while(next<selected.length&&pending<2){
   const s=selected[next++]
   function add(bytes){
    if(bytes>0&&isFinite(bytes))rates.push(Math.floor(bytes*8/(s.duration*1000)))
   }
   if(!s.url||s.range){add(s.range);continue}
   pending++
   request(job,s.url,'HEAD',x=>{
    add(x.status===200?Number(x.getResponseHeader('Content-Length')):0)
    pending--
    take()
   })
  }
  // Same calculation as Android Player: average individual segment rates (kb/s).
  if(rates.length){
   job.measured=true
   T.rate=Math.floor(rates.reduce((a,b)=>a+b,0)/rates.length)
   repaint()
  }else if(!pending&&job.measured){T.rate=0;job.measured=false;repaint()}
 }
 take()
}
function playlist(job,url,child){
 request(job,url,'GET',x=>{
  if(x.status!==200||!/^#EXTM3U/.test(x.responseText))return
  const base=x.responseURL||url
  const list=readList(x.responseText)
  if(list.variants.length){
   if(!child)master(job,list.variants,base)
   return
  }
  sample(job,list.segments,base,/#EXT-X-ENDLIST/.test(x.responseText))
 })
}
function update(job){
 if(job!==current||document.hidden||T.video.paused||T.video.readyState<2||job.requests.size)return
 job.next=Date.now()+15000
 playlist(job,job.url,false)
}
T.streamReset=function(){
 const old=current
 current=null
 T.videoCodec=T.audioCodec=null;T.channelCount=T.rate=T.fps=0
 if(old){
  clearTimeout(old.timer)
  if(old.abortProbe)old.abortProbe()
  old.requests.forEach(x=>x.abort())
 }
}
T.streamPlaying=function(source){
 if(current)return
 const url=T.video.currentSrc||source
 if(!/\.m3u8(?:[?#]|$)/i.test(url))return
 const job=current={url,requests:new Set(),next:Date.now()+250}
 job.timer=setTimeout(()=>update(job),250)
}
T.streamTick=function(){
 if(current&&T.status&&T.status.bar&&Date.now()>=current.next)update(current)
}
T.hasSegmentRate=()=>!!(current&&current.measured)
})(TV)
