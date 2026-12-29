/* Only the MAC and channel command cross Luna. The Stalker service keeps the
   bearer in memory for a single operation and returns no profile data. */
(function(T){
'use strict'
function clean(value){return String(value).replace(/"/g,"'").replace(/[\r\n]/g,' ')}
function channel(row){
 const command=row[4].split(/[\r\n]/,1)[0]
 if(!command.trim())return ''
 return '#EXTINF:-1 tvg-id="'+clean(row[0])+'" tvg-logo="'+clean(row[3])+'" group-title="'+
  clean(row[2])+'",'+clean(row[1])+'\nportal:'+command+'\n'
}
function request(host,mac,cmd,agent){
 let stop
 const promise=new Promise((resolve,reject)=>{
  let bridge,timer,finished=false,stream=''
  const listing=cmd===null,lines=listing?['#EXTM3U\n']:null
  function finish(error){
   if(finished)return
   finished=true
   clearTimeout(timer)
   if(bridge)try{bridge.cancel()}catch(e){}
   if(error||!listing&&!stream)reject(Error(error==='cancel'?'cancel':'Портал недоступен'))
   else resolve(listing?lines.join(''):stream)
  }
  stop=()=>finish('cancel')
  try{
   const raw=String(host||'').trim()
   const url=new URL(raw.indexOf('://')>=0?raw:'http://'+raw)
   if(!/^https?:$/.test(url.protocol)||!url.hostname||url.username||url.password||url.search||url.hash)return finish('url')
   const Bridge=window.WebOSServiceBridge||window.PalmServiceBridge
   bridge=new Bridge()
   bridge.onservicecallback=function(raw){
    if(finished)return
    try{
     const data=JSON.parse(raw)
     if(!data.returnValue)return finish('portal')
     for(const row of data.rows||[]){
      if(listing)lines.push(channel(row))
      else if(typeof row==='string'&&/^https?:\/\//i.test(row))stream=row
      else return finish('data')
     }
     if(data.complete||data.done)finish()
    }catch(e){finish('data')}
   }
   timer=setTimeout(()=>finish('timeout'),listing?180000:30000)
   bridge.call('luna://ru.e2tv.webos.data/fetch',JSON.stringify({
    subscribe:true,guide:false,url:url.href,agent,portal:{mac,cmd}
   }))
  }catch(e){finish('portal')}
 })
 promise.cancel=()=>stop()
 return promise
}
T.portalPlaylist=(host,mac,ua)=>request(host,mac,null,ua)
T.portalResolve=(host,mac,cmd,ua)=>request(host,mac,String(cmd||''),ua)
})(TV)
