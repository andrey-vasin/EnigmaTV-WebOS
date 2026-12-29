/* Each block is independently compressed. The index maps channel IDs to
   blocks. A failed storage transaction leaves only its compressed bytes in RAM. */
(function(T){
'use strict'
const format=3
function empty(){return Object.create(null)}
function expand(data){return JSON.parse(fflate.strFromU8(fflate.inflateSync(data)))}
T.guideStore=function(mark,stats,io,compress,alive){
 const memory=empty()
 let pending=[],parts=0,cursor=0,writing=false,closed=false,complete=false
 let index=empty(),total=0,stamp=Date.now(),overflow=false,ready=empty(),finish=null
 function load(cb){
  io('get','epg:index',null,s=>{
   if(!alive())return
   if(!s||s.format!==format||s.mark!==mark||!s.done||!s.count||Date.now()-s.time>43200000)return cb(null)
   let meta
   try{meta=expand(s.zip)}catch(e){stats.readError=e.name;return cb(null)}
   index=Object.assign(empty(),meta[2]);total=s.count;stamp=s.time;parts=s.parts
   stats.stored=total;stats.saved=true
   cb({ids:Object.assign(empty(),meta[0]),names:Object.assign(empty(),meta[1]),time:stamp})
  })
 }
 function pump(){
  if(!alive()||writing)return
  if(cursor===parts&&closed){
   closed=false
   const cb=finish;finish=null
   if(overflow||!complete){stats.saved=false;cb();return}
   writing=true
   compress([labels.ids,labels.names,index],zip=>{
    if(!alive())return
    const s={format,mark,time:stamp,parts,count:total,done:true,zip}
    io('put','epg:index',s,result=>{
     stats.saved=!!result
     if(!result)stats.writeError='index'
     writing=false;cb()
    })
   })
   return
  }
  if(!ready[cursor])return
  const n=cursor++,block=ready[n]
  delete ready[n]
  function settle(result){
   if(!result){
    overflow=true;memory[n]=block.zip
    stats.overflowBytes=(stats.overflowBytes||0)+block.zip.length
    stats.writeError='storage'
   }else stats.stored=(stats.stored||0)+block.count
   writing=false;pump()
  }
  writing=true
  if(overflow)return settle(null)
  io('put','epg:'+n,{epoch:stamp,zip:block.zip},settle)
 }
 let labels
 function flush(){
  if(!pending.length)return
  const n=parts++,rows=pending
  pending=[]
  for(const r of rows){
   const list=index[r[0]]||(index[r[0]]=[])
   if(list[list.length-1]!==n)list.push(n)
  }
  compress(rows,zip=>{
   if(!alive())return
   stats.bytes=(stats.bytes||0)+zip.length
   ready[n]={zip,count:rows.length};pump()
  })
 }
 function append(r){pending.push(r);total++;if(pending.length>=384)flush()}
 function seal(g,ok,cb){
  labels={ids:g.ids,names:g.names}
  flush();complete=ok;finish=cb;closed=true;pump()
 }
 function scan(ids,valid,receive,end){
  const selected=new Set()
  if(ids)for(const id of ids)for(const n of index[id]||[])selected.add(n)
  const sequence=ids?Array.from(selected).sort((a,b)=>a-b):null
  const size=ids?sequence.length:parts
  let i=0
  function next(){
   if(!alive()||!valid())return
   if(i===size)return end(true)
   const n=ids?sequence[i++]:i++
   function consume(block){
    if(!valid()||!alive())return
    if(!block||block.epoch!==stamp)return end(false)
    let rows
    try{rows=expand(block.zip)}catch(e){stats.readError=e.name;return end(false)}
    for(const r of rows)if(!ids||ids.has(r[0]))receive(r)
    if(i%4===0)setTimeout(next,0)
    else next()
   }
   if(memory[n])consume({epoch:stamp,zip:memory[n]})
   else io('get','epg:'+n,null,consume)
  }
  next()
 }
 return {load,append,seal,scan,count:()=>total}
}
})(TV)
