'use strict'
// Exercise the real Luna handlers and video adapter without a TV or a provider.
const assert=require('node:assert/strict'),http=require('node:http'),vm=require('node:vm')
const fs=require('node:fs'),zlib=require('node:zlib')
const code=file=>fs.readFileSync(file,'utf8')
const mac='02:00:00:00:00:01',agent='Local-Test/1',command="ffmpeg http://example.invalid/a+b?x=ёж&y=%2F!'~"
const next=()=>new Promise(resolve=>setImmediate(resolve))
function bridge(TV,traffic){
 let invoke,stop,id=0
 class Service{
  register(name,call,cancel){assert.equal(name,'fetch');invoke=call;stop=cancel}
 }
 vm.runInNewContext(code('service/index.js'),{
  require:name=>name==='webos-service'?Service:require(name.startsWith('./')?'../service/'+name.slice(2):name),
  Buffer,module:{},process:{env:{}},clearTimeout,
  setTimeout:(fn,delay)=>setTimeout(fn,delay===1200?1:delay)
 })
 class Bridge{
  call(name,text){
   assert.equal(name,'luna://ru.e2tv.webos.data/fetch')
   traffic.push(text)
   const payload=JSON.parse(text)
   this.uniqueToken=++id
   invoke({payload,isSubscription:payload.subscribe,sender:'ru.e2tv.webos',uniqueToken:id,
    respond:r=>{
     const raw=JSON.stringify(r);traffic.push(raw)
     this.onservicecallback(raw)
    }})
  }
  cancel(){stop(this)}
 }
 vm.runInNewContext(code('app/portal.js'),{TV,window:{PalmServiceBridge:Bridge},URL,clearTimeout,setTimeout})
 return Bridge
}
async function serve(handler){
 const server=http.createServer(handler)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 server.base='http://127.0.0.1:'+server.address().port
 return server
}
async function network(){
 const TV={},traffic=[],calls=[],foreign=[]
 const Bridge=bridge(TV,traffic)
 const other=await serve((req,res)=>{foreign.push(req.headers);res.end('{}')})
 let mode='',serial=0,token='',linkCount=0,release
 const server=await serve((req,res)=>{
  const uri=new URL(req.url,server.base),q=uri.searchParams,action=q.get('action')
  const reply=js=>res.end(zlib.gzipSync(JSON.stringify({js})))
  const redirect=location=>{res.writeHead(302,{location});res.end()}
  if(uri.pathname==='/ordinary'){
   assert(!req.headers.authorization&&!req.headers.cookie)
   return res.end('ok')
  }
  calls.push([uri.pathname,action])
  assert.equal(q.get('JsHttpRequest'),'1-xml')
  assert.equal(req.headers.cookie,'mac='+encodeURIComponent(mac))
  assert.equal(req.headers['user-agent'],agent)
  assert.equal(q.get('type'),['handshake','get_profile'].includes(action)?'stb':'itv')
  if(action==='handshake'){
   assert(!req.headers.authorization)
   token='ephemeral-'+(++serial)
   if(mode==='slow')return release(()=>reply({token}))
   return reply({token})
  }
  assert.equal(req.headers.authorization,'Bearer '+token)
  if(action==='get_profile'){
   if(mode==='cross')return redirect(other.base+'/untrusted')
   if(mode==='local'&&uri.pathname!=='/redirected.php')return redirect('/redirected.php'+uri.search)
   return reply({ignored:token})
  }
  if(action==='get_genres')return reply([null,{id:5,title:'ТВ "HD"'}])
  if(action==='get_all_channels'){
   const channels=[{id:7,name:'Канал',logo:'http://example.invalid/a.png',tv_genre_id:'5',cmd:command},
    {name:'hidden',cmd:command,censored:'1'},null,{name:' ',cmd:command},{name:'bad',cmd:null},
    {name:'empty',cmd:' '},{name:'Также\nещё',cmd:'ffmpeg second\n#EXTINF:-1,fake'}]
   if(mode==='many')for(let i=0;i<1000;i++)channels.push({id:i,name:'Телевидение '+i,cmd:command})
   return reply(mode==='array'?channels:{data:channels})
  }
  assert.equal(action,'create_link')
  assert.equal(q.get('cmd'),command)
  for(const key of ['series','forced_storage','disable_ad','download'])assert.equal(q.get(key),'0')
  linkCount++
  if(mode==='bad')return reply({cmd:'ffmpeg file:///unsupported'})
  if(mode==='renew'&&linkCount===1){res.writeHead(401);return res.end()}
  return reply({cmd:'ffmpeg -i http://example.invalid/stream/'+linkCount+' -flags'})
 })
 try{
  const host=server.base+'/stalker_portal/c/'
  const list=await TV.portalPlaylist(host,mac,agent)
  assert.equal(list,'#EXTM3U\n#EXTINF:-1 tvg-id="7" tvg-logo="http://example.invalid/a.png" group-title="ТВ \'HD\'",Канал\nportal:'+
   command+'\n#EXTINF:-1 tvg-id="" tvg-logo="" group-title="",Также ещё\nportal:ffmpeg second\n')
  assert.deepEqual(calls.map(c=>c[1]),['handshake','get_profile','get_genres','get_all_channels'])
  assert(calls.every(c=>c[0]==='/stalker_portal/server/load.php'))
  mode='array'
  assert.equal(await TV.portalPlaylist(server.base+'/c',mac,agent),list)
  assert.equal(calls.at(-1)[0],'/portal.php')
  mode='many'
  const many=await TV.portalPlaylist(server.base+'/entry.php',mac,agent)
  assert.equal(calls.at(-1)[0],'/entry.php')
  assert.equal(many.split('\nportal:').length-1,1002)
  assert(many.includes('Телевидение 999\n'))
  mode='renew'
  const resolve=()=>TV.portalResolve(host,mac,command,agent)
  assert.equal(await resolve(),'http://example.invalid/stream/2')
  assert.deepEqual(calls.slice(-6).map(c=>c[1]),['handshake','get_profile','create_link','handshake','get_profile','create_link'])
  mode='local'
  assert.equal(await resolve(),'http://example.invalid/stream/3')
  assert.equal(calls.at(-2)[0],'/redirected.php')
  mode='bad'
  await assert.rejects(resolve(),/Портал/)
  assert.equal(linkCount,5)
  mode='cross'
  await assert.rejects(resolve(),/Портал/)
  assert.deepEqual(foreign,[])
  const count=calls.length
  await assert.rejects(TV.portalPlaylist(host,mac+'\r\nBad: header',agent),/Портал/)
  await assert.rejects(TV.portalResolve(host,mac,'',agent),/Портал/)
  await assert.rejects(TV.portalPlaylist('file:///etc',mac,agent),/Портал/)
  assert.equal(calls.length,count)
  mode='slow'
  const waiting=new Promise(resolve=>{release=resolve})
  const job=TV.portalPlaylist(host,mac,agent),finish=await waiting
  job.cancel();finish()
  await assert.rejects(job,/cancel/)
  await next()
  assert.equal(calls.length,count+1)
  assert(traffic.every(text=>!text.includes('ephemeral-')&&!text.includes('Bearer ')))
  await new Promise(resolve=>{
   const b=new Bridge()
   b.onservicecallback=text=>{if(JSON.parse(text).done)resolve()}
   b.call('luna://ru.e2tv.webos.data/fetch',JSON.stringify({url:server.base+'/ordinary',subscribe:true,
    headers:{Cookie:'ignored',Authorization:'ignored'},mac,token:'ignored'}))
  })
 }finally{server.close();other.close()}
}
async function player(){
 const jobs=[],history=[],timers=new Map(),events={},notices=[]
 let profile={host:'http://example.invalid/c',mac},provider='stalker',id=0
 const noop=()=>{}
 const v={style:{},textTracks:[],audioTracks:[],pause:noop,load:noop,
  removeAttribute(k){this[k]=''},play(){history.push(this.src)}}
 const TV={prefs:{ua:agent},sourceId:()=>provider,sourceValues:()=>profile,
  streamReset:noop,streamTick:noop,streamPlaying:noop,hasSegmentRate:()=>false,playing:noop,
  hideSplash:noop,trouble:text=>notices.push(text),ended:()=>false,
  portalResolve(host,mac,cmd,ua){
   // Late completions are deliberately delivered even after cancellation.
   const job={host,mac,cmd,ua}
   const task=new Promise((resolve,reject)=>Object.assign(job,{resolve,reject}))
   task.cancel=()=>{job.cancelled=true}
   jobs.push(job);return task
  }}
 const env={TV,window:{addEventListener:(name,fn)=>events[name]=fn},navigator:{onLine:true},
  document:{getElementById:name=>name==='version'?{textContent:'1.1.1'}:v},
  setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:key=>timers.delete(key)}
 vm.runInNewContext(code('app/player.js'),env)
 function tick(ms){
  assert.equal(timers.size,1)
  const [key,job]=[...timers][0];timers.delete(key)
  assert.equal(job.ms,ms);job.fn()
 }
 const play=cmd=>TV.play('portal:'+cmd,{},false,[])
 const stream='https://example.invalid/'
 play(command)
 assert.equal(jobs[0].cmd,command);assert.equal(jobs[0].mac,mac)
 assert.equal(jobs[0].host,profile.host);assert.equal(jobs[0].ua,agent)
 play('next');play('latest')
 assert(jobs[0].cancelled)
 jobs[0].resolve(stream+'stale');await next()
 assert.deepEqual(history,[])
 tick(100);assert.equal(jobs[1].cmd,'latest')
 for(let i=0;i<20;i++)TV.playerTick()
 v.onerror();v.onplaying();events.online()
 assert.equal(timers.size,0)
 jobs[1].resolve(stream+'live');await next()
 v.onplaying();v.onerror();v.onerror()
 tick(1000)
 assert.equal(jobs[2].cmd,'latest')
 jobs[2].resolve(stream+'renewed');await next()
 v.onerror();tick(2000)
 jobs[3].reject(Error('private'));await next()
 assert(!notices.join('').includes('private'))
 tick(3000)
 TV.pause(true)
 assert(jobs[4].cancelled)
 jobs[4].resolve(stream+'paused');await next()
 TV.pause(false);TV.pause(false)
 assert.equal(jobs.length,6)
 TV.stop();jobs[5].resolve(stream+'stopped');await next()
 play('other');provider='m3u';jobs[6].resolve(stream+'wrong-provider');await next()
 play('blocked');assert.equal(jobs.length,7)
 provider='stalker';play('selected')
 profile=Object.assign({},profile,{mac:'02:00:00:00:00:02'})
 jobs[7].resolve(stream+'wrong-profile');await next()
 TV.prefs.ua='';play('last')
 assert.equal(jobs[8].ua,'E2TV/1.1.1')
 TV.play(stream+'normal',{},false,[])
 assert(jobs[8].cancelled)
 jobs[8].resolve(stream+'stale');await next()
 assert.deepEqual(history,[stream+'live',stream+'renewed',stream+'normal'])
 play('offline');jobs[9].resolve(stream+'online');await next()
 env.navigator.onLine=false;v.onerror()
 assert.equal(timers.size,0)
 env.navigator.onLine=true;events.online();tick(1000)
 jobs[10].reject(Error());await next()
 const stale=[...timers.values()][0]
 TV.stop();stale.fn()
 assert.equal(timers.size,0);assert.equal(jobs.length,11)
 let locked=true
 TV.portalAllowed=url=>url==='portal:protected'&&!locked
 TV.prefs.provider='stalker'
 TV.sourceAgent=(name,fallback)=>name==='stalker'?'Profile/2':fallback
 play('protected')
 assert.equal(jobs.length,11)
 locked=false;play('protected')
 assert.equal(jobs[11].ua,'Profile/2')
 locked=true;jobs[11].resolve(stream+'locked');await next()
 assert.equal(history.at(-1),stream+'online')
 locked=false;play('protected')
 jobs[12].resolve(stream+'open');await next()
 assert.equal(history.at(-1),stream+'open')
 v.onerror();locked=true;tick(1000)
 assert.equal(jobs.length,13)
}
network().then(player).then(()=>console.log('OK: Stalker playlist, authorization, redirects, cancellation, renewal and player races'))
 .catch(err=>{console.error(err);process.exitCode=1})
