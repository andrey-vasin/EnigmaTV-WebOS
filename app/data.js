/* The UI sees XMLTV rows through the existing private webOS service. */
(function(T){
'use strict'
let guideID=0,scheduled=0,active=[],db=null,networkUA='',playlistSerial=0
const empty=()=>Object.create(null),now=()=>Date.now()/1000
function cache(mode,key,data,cb){
 let done=false
 function end(v){if(!done){done=true;if(cb)cb(v)}}
 try{
  if(!db){
   const req=indexedDB.open('enigma',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('local')
   req.onsuccess=()=>{db=req.result;cache(mode,key,data,cb)}
   req.onerror=req.onblocked=()=>end(null);return
  }
  const store=db.transaction('local',mode==='get'?'readonly':'readwrite').objectStore('local')
  const op=mode==='get'?store.get(key):store.put(data,key)
  store.transaction.onabort=()=>end(null)
  store.transaction.oncomplete=()=>end(op.result)
  op.onerror=()=>end(null)
 }catch(e){end(null)}
}
function fetchRows(url,guide,emit,done,reserve,agent){
 let b,finished=false
 function finish(err){
  if(finished)return
  finished=true;active=active.filter(x=>x!==stop)
  if(b)try{b.cancel()}catch(e){}
  done(err)
 }
 function stop(){finish('cancel')}
 try{
  const Bridge=window.WebOSServiceBridge||window.PalmServiceBridge
  b=new Bridge();active.push(stop)
  b.onservicecallback=function(raw){
   if(finished)return
   try{
    const r=JSON.parse(raw)
    if(!r.returnValue){
     if(guide&&!reserve&&T.guideStatus)T.guideStatus.failure=/not running|not exist/i.test(r.errorText)?'offline':/cancel/i.test(r.errorText)?'cancel':/disconnect|terminated|exited|down/i.test(r.errorText)?'disconnect':/timeout/i.test(r.errorText)?'timeout':'other'
     if(guide&&!reserve&&T.guideStatus)T.guideStatus.code=Number(r.errorCode)||0
     return finish(r.errorText||'service')
    }
    if(r.rows&&r.rows.length)emit(r.rows)
    if(r.done||r.complete)finish()
   }catch(e){T.problem('service',e.message);finish('data')}
  }
  b.call('luna://ru.e2tv.webos.data/fetch',JSON.stringify({subscribe:true,guide,url,agent:reserve?'EnigmaTV/0.1':agent||networkUA}))
 }catch(e){finish('service')}
 return stop
}
function decode(parts){
 let binary=parts.join(''),bytes=new Uint8Array(binary.length)
 for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
 catch(e){return new TextDecoder('windows-1251').decode(bytes)}
}
T.forget=function(){
 guideID++;playlistSerial++
 clearTimeout(scheduled);active.slice().forEach(fn=>fn())
 cache('put','channels',null)
}
T.readProvider=function(url,agent){
 let stop
 const task=new Promise((resolve,reject)=>{
  const parts=[]
  let bytes=0
  stop=fetchRows(url,false,rows=>rows.forEach(x=>{
   const chunk=atob(x)
   bytes+=chunk.length
   if(bytes>32*1024*1024)throw Error('playlist size')
   parts.push(chunk)
  }),err=>{
   if(err)return reject(Error('playlist'))
   try{resolve(decode(parts))}catch(e){reject(Error('playlist'))}
  },false,agent)
 })
 task.cancel=()=>stop()
 return task
}
T.bundled=function(file,done){
 const x=new XMLHttpRequest()
 x.open('GET',file)
 x.onload=()=>done(x.responseText)
 x.onerror=()=>done('')
 x.send()
}
function finishSelection(data,done){
 playlistSerial++;guideID++
 clearTimeout(scheduled);active.slice().forEach(fn=>fn())
 // Do not block a source switch if IndexedDB is unavailable.
 let called=false
 function finish(){if(!called){called=true;done()}}
 cache('put','channels',data,()=>{
  if(data||!db)return finish()
  try{
   const tx=db.transaction('local','readwrite')
   tx.oncomplete=tx.onabort=finish
   tx.objectStore('local').delete(IDBKeyRange.bound('epg:','epg;',false,true))
  }catch(e){finish()}
 })
 setTimeout(finish,3000)
}
T.stageChannels=(url,signature,text,done)=>finishSelection({url,signature,text,time:Date.now()},done)
T.clearSourceCache=done=>finishSelection(null,done)
T.load=function(url,bundled,force,ua,receive,fail,fetcher,signature){
 if(!url)return
 const token=++playlistSerial
 networkUA=ua
 let accepted=false
 function take(txt,saved){
  if(!txt||token!==playlistSerial)return false
  T.parsed=null
  if(!receive(txt,saved||null))return false
  accepted=true;T.splash(.85,'Жду картинку…');return true
 }
 function fallback(err){
  if(token!==playlistSerial||err==='cancel')return
  if(!bundled||accepted){if(!accepted||force)fail('Каналы: '+err);return}
  const x=new XMLHttpRequest()
  x.open('GET',bundled)
  x.onload=()=>{if(token===playlistSerial&&!take(x.responseText))fail('В плейлисте нет каналов')}
  x.onerror=()=>{if(token===playlistSerial)fail('Список недоступен. Проверьте адрес и доступ')}
  x.send()
 }
 cache('get','channels',null,c=>{
  if(token!==playlistSerial)return
  const legacy=c&&!c.signature&&/^(M3U|XTREAM|EDEM):0$/.test(signature)
  if(c&&c.url===url&&(legacy||c.signature===signature)&&take(c.text,legacy?null:c.parsed)){
   if(!c.parsed&&T.parsed)cache('put','channels',{url,signature,text:c.text,parsed:T.parsed,time:c.time})
   T.parsed=null
   if(!force&&Date.now()-c.time<21600000)return
  }
  fetcher(text=>{
   if(token!==playlistSerial)return
   if(!take(text))return fallback('в плейлисте нет каналов')
   cache('put','channels',{url,signature,text,parsed:T.parsed,time:Date.now()});T.parsed=null
  },()=>fallback('Список недоступен. Проверьте адрес и доступ'))
 })
}
function norm(s){
 return T.norm(s)
}
// Keep the provider index immutable. One provider ID can cover several time zones.
function primary(g,id,name,label){return id&&g.ids[id]?id:(name&&g.names[name])||g.names[label]||null}
function channelKey(id,name,label){return JSON.stringify([id||'',name||'',label])}
T.match=function(g,id,name,label){
 return g.alias&&g.alias[channelKey(id,name,label)]||primary(g,id,name,label)
}
function live(list,t){
 if(!list)return false
 let lo=0,hi=list.length
 while(lo<hi){const m=(lo+hi)>>1;if(list[m][1]<=t)lo=m+1;else hi=m}
 return lo>0&&list[lo-1][2]>t
}
function gaps(g,wanted){
 const missing=[],t=now()
 wanted.forEach(c=>{
  const id=primary(g,c[0],c[1],c[2])
  if(!id||!live(g.events[id],t-(c[4]||0)))missing.push(c)
 })
 return missing
}
function selectReserve(missing,names,stats){
 const keys=empty(),ids=empty()
 missing.forEach(c=>{
  const label=names[c[2]],alt=c[1]?names[c[1]]:undefined
  if(label===false||alt===false||(label&&alt&&label!==alt)){stats.ambiguous++;return}
  // A generic tvg-name must not override a regional channel name.
  if(!label&&alt&&/\+\d/.test(c[2]))return
  const id=label||alt
  if(id){keys[channelKey(c[0],c[1],c[2])]=id;ids[id]=[]}
 })
 return {keys,ids,time:Date.now()}
}
function supplement(g,missing,more,stats){
 if(!more)return g
 const alias=empty(),events=Object.assign(empty(),g.events),t=now()
 let count=0
 missing.forEach(c=>{
  const key=channelKey(c[0],c[1],c[2]),ref=more.keys[key]
  if(!ref)return
  const rows=more.ids[ref],at=t-(c[4]||0)
  if(!live(rows,at))return
  const id=primary(g,c[0],c[1],c[2]),base=id&&g.events[id]||[]
  const code='@'+JSON.stringify([id,ref])
  if(g.ids[code])return
  if(!events[code]){
   const merged=[]
   let i=0,end=-Infinity
   rows.forEach(r=>{
    if(r[2]<=at||r[1]<end)return
    while(i<base.length&&base[i][2]<=r[1])merged.push(base[i++])
    if(i<base.length&&base[i][1]<r[2])return
    merged.push([code,r[1],r[2],r[3],r[4]])
    end=r[2]
   })
   if(!live(merged,at))return
   count+=merged.length-i
   events[code]=merged.concat(base.slice(i))
  }
  alias[key]=code
  if(stats)stats.matched++
 })
 if(stats)stats.programmes=count
 return count?Object.assign({},g,{events,alias,supplemented:true,count:g.count+count}):g
}
T.events=function(g,id,from,limit){
 const list=g&&g.events[id]
 if(!list)return g&&g.previous?T.events(g.previous,id,from,limit):[]
 let lo=0,hi=list.length
 while(lo<hi){const m=(lo+hi)>>1;if(list[m][1]<=from)lo=m+1;else hi=m}
 if(limit){
  if(lo&&list[lo-1][2]>from)lo--
  if(g.previous&&(!list[lo]||list[lo][1]>from)){
   const old=T.events(g.previous,id,from,limit)
   if(old.length&&old[0][1]<=from&&old[0][2]>from)return old
  }
  return list.slice(lo,lo+limit)
 }
 return list.filter(r=>r[2]>from)
}
T.search=function(g,q,from){
 if(!g)return []
 const a=q.toLowerCase(),b=a[0].toUpperCase()+a.slice(1),found=[]
 Object.keys(g.events).forEach(id=>g.events[id].forEach(r=>{
  if(r[2]>from&&(r[3].indexOf(a)>=0||r[3].indexOf(b)>=0))found.push(id===r[0]?r:[id,r[1],r[2],r[3],r[4]])
 }))
 return found.sort((x,y)=>x[1]-y[1]).slice(0,300)
}
T.guideBusy=()=>!!T.guideStatus&&['loading','waiting','reading'].indexOf(T.guideStatus.phase)>=0
function scheduleDB(mark){return {events:empty(),names:empty(),ids:empty(),count:0,time:Date.now(),mark}}
function addRow(g,r){
 const a=g.events[r[0]]||(g.events[r[0]]=[])
 a.push(r);g.count++
}
function sorted(g){Object.keys(g.events).forEach(id=>g.events[id].sort((a,b)=>a[1]-b[1]))}
let compressor=null,disabled=false,seq=0
const jobs=new Map()
function compress(payload,done){
 function local(){done(fflate.deflateSync(fflate.strToU8(JSON.stringify(payload)),{level:2}))}
 if(disabled)return local()
 const id=++seq
 try{
  if(!compressor){
   compressor=new Worker('compress.js')
   compressor.onmessage=e=>{
    const f=jobs.get(e.data.id);jobs.delete(e.data.id)
    if(f)f.done(e.data.bytes)
   }
   compressor.onerror=e=>{
    e.preventDefault();disabled=true;compressor.terminate();compressor=null
    jobs.forEach(f=>f.local());jobs.clear()
   }
  }
  jobs.set(id,{done,local});compressor.postMessage({id,payload})
 }catch(e){jobs.delete(id);disabled=true;local()}
}
function saveNow(g,token,stats,reserve,limit){
 // A small current/next index remains useful even when LG evicts the archive.
 const t=now(),list=[]
 Object.keys(g.events).forEach(id=>{
  const rows=T.events(g,id,t,limit||5)
  rows.forEach(r=>list.push(r))
 })
 compress([g.mark,g.time,g.names,g.ids,list,reserve],packed=>{
  if(token!==guideID)return
  try{
  let raw=''
  for(let i=0;i<packed.length;i+=8192)raw+=String.fromCharCode.apply(null,packed.subarray(i,i+8192))
  if(raw.length>1450000&&!limit)return saveNow(g,token,stats,reserve,2)
  if(raw.length>1450000||!list.length&&!reserve)return
  localStorage.setItem('guideNow',btoa(raw));stats.nowBytes=packed.length
  }catch(e){stats.nowError=e.name}
 })
}
function loadNow(mark){
 try{
  const s=localStorage.getItem('guideNow')
  if(!s)return null
  const b=atob(s),buf=new Uint8Array(b.length)
  for(let i=0;i<b.length;i++)buf[i]=b.charCodeAt(i)
  const data=JSON.parse(fflate.strFromU8(fflate.inflateSync(buf)))
  if(data[0]!==mark||Date.now()-data[1]>43200000)return null
  const g=scheduleDB(mark)
  Object.assign(g.names,data[2]);Object.assign(g.ids,data[3]);g.time=data[1]
  data[4].forEach(r=>addRow(g,r));g.reserve=data[5]
  return g
 }catch(e){return null}
}
T.guide=function(urls,wanted,force,deliver,fail){
 const token=++guideID,mark=urls.join(', ')+'#'+wanted.length
 clearTimeout(scheduled)
 if(!urls.length)return
 const stats=T.guideStatus={phase:'waiting',received:0,matched:0,channels:0,start:Date.now()}
 const t=now(),quick=loadNow(mark)
 if(quick){stats.immediate=quick.count;deliver(supplement(quick,gaps(quick,wanted),quick.reserve))}
 let previous=quick,restored=quick?quick.count:0,lastPaint=0,oldParts=0
 function publish(g){
  if(!T.fast&&g.count>restored&&Date.now()-lastPaint>3500){
   if(previous&&previous!==g)g.previous=previous
   lastPaint=Date.now();deliver(quick&&quick.reserve?supplement(g,gaps(g,wanted),quick.reserve):g)
  }
 }
 // Intern repeated titles/descriptions, then compress bounded blocks for webOS.
 // Store index and data in the same transaction so an interrupted download
 // cannot leave an index pointing to unwritten blocks.
 function writer(g){
  let pending=[],parts=0,saved=0,broken=false,busy=false
  const queue=[],dict=new Map()
  function intern(s){
   if(dict.has(s))return dict.get(s)
   dict.set(s,dict.size);return s
  }
  function pump(){
   if(token!==guideID||!queue.length||busy||broken)return
   if(parts===0&&oldParts){
    // Commit expiration separately. Older LG Chromium checks available space
    // before applying deletions in the same transaction. Keep the live guide.
    busy=true;oldParts=0
    const tx=db.transaction('local','readwrite')
    tx.objectStore('local').delete(IDBKeyRange.bound('epg:','epg;',false,true))
    tx.onabort=tx.oncomplete=()=>{busy=false;setTimeout(pump,350)}
    return
   }
   const job=queue.shift(),n=parts++
   busy=true
   const rows=job.rows.map(r=>[r[0],r[1],r[2],intern(r[3]),intern(r[4])])
   compress(rows,zip=>{
    if(token!==guideID)return
    try{
    const tx=db.transaction('local','readwrite'),st=tx.objectStore('local')
    const idx={mark,time:g.time,parts:n+1,count:saved+rows.length,done:job.done}
    st.put({epoch:g.time,zip},'epg:'+n)
    if(!n||job.done&&urls.length>1)st.put({epoch:g.time,zip:fflate.deflateSync(fflate.strToU8(JSON.stringify([g.ids,g.names])))},'epg:labels')
    st.put(idx,'epg:index')
    tx.onabort=()=>{broken=true;stats.saved=false;stats.writeError=tx.error&&tx.error.name;queue.length=0}
    tx.oncomplete=()=>{
     saved=idx.count;stats.stored=saved;stats.bytes=(stats.bytes||0)+zip.length
     if(job.done)stats.saved=true
     busy=false;setTimeout(pump,0)
    }
    }catch(e){stats.writeError=e.name;stats.saved=false;broken=true;queue.length=0}
   })
  }
  function save(done){
   if(!broken){queue.push({rows:pending,done});setTimeout(pump,0)}
   pending=[]
  }
  return {append(r){pending.push(r);if(pending.length>=512)save(false)},finish(done){save(done)}}
 }
 function fill(g,download){
  const missing=gaps(g,wanted),recent=quick&&quick.reserve
  const initial=supplement(g,missing,recent)
  if(initial.count)deliver(initial)
  if(download&&g.count)setTimeout(()=>{if(token===guideID)saveNow(g,token,stats,recent)},100)
  if(!missing.length)return
  const info=stats.reserve={phase:'waiting',missing:missing.length,matched:0,ambiguous:0}
  if(!force&&recent&&initial!==g&&Date.now()-recent.time<3600000){info.phase='cache';return}
  function attempt(retry){
   if(token!==guideID)return
   info.phase='loading';info.begin=Date.now();info.received=0
   const names=empty()
   let more=null
   fetchRows('https://iptvx.one/EPG_NOARCH',true,rows=>{
    if(token!==guideID)return
    info.received+=rows.length
    rows.forEach(r=>{
     if(r.length===2){
      const label=norm(r[1])
      if(label)names[label]=names[label]===undefined||names[label]===r[0]?r[0]:false
     }else{
      if(!more)more=selectReserve(missing,names,info)
      const list=more.ids[r[0]]
      if(list)list.push(r)
     }
    })
   },err=>{
    if(token!==guideID)return
    if(err&&!more&&!retry){scheduled=setTimeout(()=>attempt(true),3500);return}
    info.end=Date.now()
    info.phase=err?(more?'partial':'failed'):'done'
    if(err)info.error=/^(network|decode|timeout|size|XMLTV|HTTP \d+|data)$/.test(err)?err:'service'
    if(more){
     Object.keys(more.ids).forEach(id=>more.ids[id].sort((a,b)=>a[1]-b[1]))
     const result=supplement(g,missing,more,info)
     if(result!==g){
      deliver(result)
      Object.keys(more.ids).forEach(id=>{more.ids[id]=more.ids[id].slice(0,5)})
      if(err)more.time=0
      saveNow(g,token,stats,more)
      return
     }
    }
    if(!initial.count)fail('Не удалось загрузить телепрограмму')
   },true)
  }
  scheduled=setTimeout(()=>attempt(false),1200)
 }
 function start(){
  if(token!==guideID)return
  const all=scheduleDB(mark)
  let store=writer(all),failed=false
  function next(index){
   if(token!==guideID)return
   if(index===urls.length){
    if(!all.count){stats.phase='failed';return fill(previous||all,false)}
    sorted(all)
    if(failed&&previous)all.previous=previous
    stats.phase=failed?'partial':'done';stats.end=Date.now();fill(all,true)
    store.finish(!failed)
    return
   }
   const mirrors=urls[index].split('|')
   function tryOne(i){
    stats.phase='loading';stats.mirror=i;stats.begin=Date.now()
    const g=scheduleDB(mark),since=empty(),direct=urls.length===1
    if(direct){g.names=all.names;g.ids=all.ids;g.events=all.events}
    let mapped=false,count=0
    function bind(){
     mapped=true
     for(let j=0;j<wanted.length;j++){
      const c=wanted[j],id=T.match(g,c[0],c[1],c[2])
      if(id&&!all.events[id])since[id]=Math.min(since[id]||Infinity,t-Math.min(c[3],4)*86400-3600)
     }
    }
    fetchRows(mirrors[i],true,rows=>{
     if(token!==guideID)return
     stats.received+=rows.length
     for(let j=0;j<rows.length;j++){
      const r=rows[j],id=r[0]
      if(r.length===2){
       const label=norm(r[1]);g.ids[id]=true;stats.channels++
       if(!g.names[label])g.names[label]=id
      }else{
       if(!mapped)bind()
       if(r[2]>since[id]&&r[1]<t+259200){
        r[4]=r[4].slice(0,600)
        addRow(g,r);count++;stats.matched++
        if(direct)store.append(r)
       }
      }
     }
     if(direct&&count)publish(g)
    },err=>{
     if(token!==guideID)return
     if(err)stats.error=/^(network|decode|timeout|size|XMLTV|HTTP \d+|service|data|sender)$/.test(err)?err:'service'
     if(!count&&i+1<mirrors.length){
      if(direct){all.events=empty();all.names=empty();all.ids=empty();all.time=Date.now();store=writer(all)}
      return tryOne(i+1)
     }
     if(err)failed=true
     if(count&&!direct){
      Object.assign(all.events,g.events);Object.assign(all.ids,g.ids)
      Object.keys(g.events).forEach(id=>g.events[id].forEach(store.append))
      Object.keys(g.names).forEach(k=>{if(!all.names[k])all.names[k]=g.names[k]})
     }
     all.count+=count
     next(index+1)
    })
   }
   tryOne(0)
  }
  next(0)
 }
 function request(){
  if(token!==guideID)return
  if(force)start();else scheduled=setTimeout(start,20000)
 }
 cache('get','epg:index',null,index=>{
  if(token!==guideID)return
  if(index)oldParts=index.parts
  if(!index||index.mark!==mark||!index.count)return request()
  stats.phase='reading'
  const g=scheduleDB(mark)
  cache('get','epg:labels',null,labels=>{
   if(token!==guideID)return
   if(!labels||labels.epoch!==index.time)return request()
   oldParts=index.parts
   if(labels.zip){
    try{
     const indexData=JSON.parse(fflate.strFromU8(fflate.inflateSync(labels.zip)))
     labels.ids=indexData[0];labels.names=indexData[1]
    }catch(e){return request()}
   }
   Object.assign(g.ids,labels.ids);Object.assign(g.names,labels.names)
   const dict=[]
   function expand(v){if(typeof v==='number')return dict[v];dict.push(v);return v}
   function part(n){
    if(n===index.parts){
     sorted(g);if(!index.done&&g.count<=restored)return request();restored=g.count;previous=g;stats.phase='cache';stats.end=Date.now()
     if(!force&&index.done&&Date.now()-index.time<43200000)return fill(g,false)
     deliver(quick&&quick.reserve?supplement(g,gaps(g,wanted),quick.reserve):g)
     return request()
    }
    cache('get','epg:'+n,null,block=>{
     if(token!==guideID)return
     if(!block||block.epoch!==index.time)return request()
     try{
      if(block.zip){
       const rows=JSON.parse(fflate.strFromU8(fflate.inflateSync(block.zip)))
       rows.forEach(r=>{r[3]=expand(r[3]);r[4]=expand(r[4]);addRow(g,r)})
      }else block.rows.forEach(r=>addRow(g,r))
     }catch(e){stats.readError=e.name;return request()}
     publish(g);part(n+1)
    })
   }
   part(0)
  })
 })
}
})(TV)
