/* Temporary in-memory benchmark for our LG development app, run via ares-inspect
   after loading Hls.js UMD. Never export playlist contents, URLs or user data.
   Times are event times in ms. 'moving' is a media-clock check, not a frame sensor. */
(function (T, Hls) {
  'use strict'
  if (window.zapTest && window.zapTest.running) return 'already testing'
  const v=T.video, src=v.getAttribute('src'), last=JSON.parse(T.prefs.lastChannel)
  if (last.from!=='EDEM'||!src||v.src!==last.url||v.paused||T.status.archive||
      T.status.screen||document.hidden||!Hls.isSupported()) return 'need normal live playback'
  const state=window.zapTest={running:true,version:Hls.version,results:[],stage:'playlist'}
  const names=['Первый канал HD','НТВ HD','РЕН ТВ HD']
  const req=indexedDB.open('enigma',1)
  function fail(){state.running=false;state.stage='no matched playlist'}
  req.onerror=fail
  req.onsuccess=function(){
    const db=req.result, q=db.transaction('local').objectStore('local').get('channels')
    q.onerror=fail
    q.onsuccess=function(){
      db.close()
      const rows=q.result.parsed[0]
      const urls=names.map(function(name){
        const row=rows.find(r=>r[1]===name)
        return row && row[2].replace('/00000000000000/','/'+T.prefs.edemKey+'/')
      })
      if(urls.some(u=>!u||new URL(u).host!==new URL(src).host)||v.getAttribute('src')!==src)return fail()
      run(urls)
    }
  }
  function run(urls){
    const events=['onplaying','onended','onloadedmetadata','onerror']
    const saved=events.map(k=>v[k]), tick=T.playerTick
    let hls=null, cancel=null, timer=null, stopped=false, guard=null, index=0
    const plan=[]
    const order=urls[0]===src?[1,2,0]:[0,1,2]
    ;['LG','HLS','HLS','LG'].forEach(engine=>order.forEach(i=>plan.push([engine,i])))
    function drop(){
      if(cancel)cancel()
      cancel=null
      clearTimeout(timer)
      if(hls){try{hls.destroy()}catch(e){}hls=null}
    }
    function onKey(){finish('interrupted')}
    function finish(reason){
      if(stopped)return
      stopped=true
      document.removeEventListener('keydown',onKey,true)
      document.removeEventListener('visibilitychange',onKey,true)
      clearTimeout(guard)
      drop()
      T.playerTick=tick
      events.forEach((k,i)=>v[k]=saved[i])
      state.running=false
      state.stage=reason
      delete state.stop
      if(!document.hidden)T.play(src,{},false)
    }
    state.stop=()=>finish('stopped')
    guard=setTimeout(()=>finish('watchdog'),160000)
    document.addEventListener('keydown',onKey,true)
    document.addEventListener('visibilitychange',onKey,true)
    T.streamReset()
    T.playerTick=function(){}
    events.forEach(k=>v[k]=null)
    function next(){
      if(stopped)return
      if(index===plan.length)return finish('done')
      const row=plan[index++], engine=row[0], i=row[1], url=urls[i]
      const result={engine:engine,channel:i+1}
      const start=performance.now(), elapsed=()=>Math.round(performance.now()-start)
      state.stage=index
      drop()
      let done=false, clock=null, poll, limit
      const handlers={}
      function listen(k,f){handlers[k]=f;v.addEventListener(k,f)}
      cancel=function(){
        done=true;clearInterval(poll);clearTimeout(limit)
        Object.keys(handlers).forEach(k=>v.removeEventListener(k,handlers[k]))
      }
      function complete(err){
        if(done||stopped)return
        cancel()
        if(err)result.error=err
        state.results.push(result)
        timer=setTimeout(next,err?180:850)
      }
      function stamp(key){if(!result[key])result[key]=elapsed()}
      listen('loadedmetadata',()=>stamp('meta'))
      listen('loadeddata',()=>stamp('data'))
      listen('playing',function(){
        if(done||clock!==null)return
        clock=v.currentTime
        stamp('playing')
        result.size=[v.videoWidth,v.videoHeight]
        if(v.buffered.length){
          const ahead=v.buffered.end(v.buffered.length-1)-clock
          if(ahead>0&&ahead<120)result.ahead=Math.round(ahead*10)/10
        }
      })
      listen('error',()=>complete('media'+(v.error?v.error.code:0)))
      poll=setInterval(function(){
        if(clock!==null&&v.currentTime>clock+0.04&&v.videoWidth>0){
          stamp('moving');complete()
        }
      },40)
      limit=setTimeout(()=>complete('timeout'),11000)
      function play(){
        try{
          const p=v.play()
          if(p&&p.catch)p.catch(e=>{if(e.name!=='AbortError')complete('play')})
        }catch(e){complete('play')}
      }
      try{
        if(engine==='LG'){v.src=url;play();return}
        hls=new Hls({enableWorker:false,debug:false,lowLatencyMode:false,
          maxBufferLength:15,maxMaxBufferLength:30,backBufferLength:0,
          startLevel:0,capLevelToPlayerSize:false})
        const H=Hls.Events
        hls.on(H.ERROR,(event,d)=>{if(!done&&d.fatal)complete(String(d.details).slice(0,40))})
        hls.on(H.MANIFEST_PARSED,()=>{if(!done){stamp('manifest');play()}})
        hls.on(H.FRAG_LOADED,(event,d)=>{
          if(done||result.loaded)return
          stamp('loaded')
          result.duration=Math.round(d.frag.duration*10)/10
        })
        hls.on(H.FRAG_BUFFERED,()=>{if(!done)stamp('appended')})
        hls.loadSource(url)
        hls.attachMedia(v)
      }catch(e){complete('init-'+e.name)}
    }
    try{next()}catch(e){finish('init failed')}
  }
  return 'started'
})(TV,window.Hls)