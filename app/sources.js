/* Store the original three connections in place. Each additional source has its
   own fields, channel history, groups, ordering and per-source settings. */
(function(T){
'use strict'
const legacy={m3u1:'M3U',edem:'EDEM',xtream:'XTREAM'}
T.profileScope=id=>legacy[id]||id
T.sourceIdFor=scope=>({M3U:'m3u1',EDEM:'edem',XTREAM:'xtream'})[scope]||scope
const oldField=(id,k)=>id==='m3u1'&&k==='playlist'||id==='edem'&&k.startsWith('edem')||id==='xtream'&&k.startsWith('xt')
const key=(scope,k)=>scope===T.prefs.libraryOwner?k:'source:'+scope+':'+k
T.sourceAgent=(scope,def)=>(T.prefs[key(scope,'ua')]||'').trim()||def
T.profileField=function(id,k){
 const obj=oldField(id,k)?T.prefs:T.prefs['profile:'+T.profileScope(id)]
 return obj&&obj[k]!=null?String(obj[k]):''
}
T.providerEncode=s=>encodeURIComponent(s).replace(/[!'()~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())
T.providerWeb=function(v){
 try{
  if(!/^https?:\/\/[^/?#\\]+/i.test(v)||/[\x00-\x1f\x7f]/.test(v)||v.split('/')[2].includes('\\'))return false
  const u=new URL(v)
  return !!u.hostname&&!v.split('/')[2].split('@').pop().includes('%')
 }catch(e){return false}
}
T.providerLabel=function(url){
 try{return new URL(url).host+'/…'}catch(e){return ''}
}
function formatter(zone){
 return new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
}
T.supportsZone=function(zone){
 try{return !!zone&&formatter(zone).resolvedOptions().timeZone!=null}catch(e){return false}
}
T.zoneParts=function(zone,ms){
 const d=new Date(ms)
 if(zone!=='UTC')try{
  const parts=formatter(zone).format(d).match(/\d+/g)
  if(parts&&parts.length===6)return [+parts[2],parts[1]-1,+parts[0],parts[3]%24,+parts[4],+parts[5]]
 }catch(e){}
 return [d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds()]
}
const version=id=>'revision:'+T.profileScope(id)
T.sourceSignature=id=>T.profileScope(id)+':'+(T.prefs[version(id)]||0)
function save(next,reload){
 try{localStorage.setItem('e2tv',JSON.stringify(next))}catch(e){return false}
 // A visibility event during reload must not write the old playback state back.
 if(reload)T.save=()=>{}
 else {
  for(const k of Object.keys(T.prefs))if(!(k in next))delete T.prefs[k]
  Object.assign(T.prefs,next)
 }
 return true
}
T.activate=function(id,fields,url,text){
 const scope=T.profileScope(id),next=Object.assign({},T.prefs),obj={}
 let changed=false
 for(const k of Object.keys(fields)){
  const value=fields[k]
  if(k!=='slotName'&&T.profileField(id,k)!==value)changed=true
  if(oldField(id,k))next[k]=value
  else if(value)obj[k]=value
 }
 if(changed){
  delete next[key(scope,'lastChannel')]
  delete next[key(scope,'last')]
  next[version(id)]=(next[version(id)]||0)+1
 }
 next['profile:'+scope]=obj
 next.provider=scope
 if(/^m3u\d+$/.test(id))next.lastSlot=id
 else if(id!=='stalker'&&id!=='xtream')next.recent=[id].concat((next.recent||'').split(',').filter(x=>x&&x!==id)).join(',')
 if(!save(next,true))return false
 T.stageChannels(url,scope+':'+(next[version(id)]||0),text,()=>location.reload())
 return true
}
T.forgetSource=function(id){
 if(!/^m3u([1-9]|1[0-5])$/.test(id))return false
 const scope=T.profileScope(id),next=Object.assign({},T.prefs)
 const current=scope===(next.provider||'M3U'),owner=next.libraryOwner===scope
 if(id==='m3u1')delete next.playlist
 delete next['profile:'+scope]
 delete next[version(id)]
 for(const k of Object.keys(next)){
  if(k.startsWith('tv:'+scope+':')||k.startsWith('source:'+scope+':')||
     owner&&(/^(omit:|extra:|fav\/|cat:)/.test(k)||['channelRefs','channelLocks','own','favs','last','lastChannel','group','hideGroups','catOrder','remind','epg','ua','o_shift','o_gAll','o_gFav','o_sort'].includes(k)))delete next[k]
 }
 if(!save(next,current))return false
 for(let i=localStorage.length-1;i>=0;i--){
  const k=localStorage.key(i)
  if(k.startsWith('e2-order-v2:'+scope+':')||owner&&k.startsWith('e2-order:'))localStorage.removeItem(k)
 }
 if(current)T.clearSourceCache(()=>location.reload())
 return true
}
})(TV)
