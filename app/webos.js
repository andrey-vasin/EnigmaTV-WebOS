/* webOS event loop, preferences and Magic Remote. */
'use strict';
var TV=(function(){
 const T={keys:Object.keys,cancel:id=>clearTimeout(id),later:(ms,f)=>setTimeout(f,ms),
  enc:s=>encodeURIComponent(s).replace(/%20/g,'+'),decode:s=>{try{return decodeURIComponent(s)}catch(e){return s}},
  problem:(where,detail)=>console.error('Enigma TV',where,String(detail||'').replace(/https?:\S+/g,'[url]').slice(0,200)),
  exit:()=>window.close()}
 function read(key){try{return JSON.parse(localStorage.getItem(key))||{}}catch(e){return {}}}
 // Import only on first run. Never send provider details outside the existing player.
 function migrate(a){
  const p={},s=a.source
  if(a.skin)p.skin=a.skin
  if(!s)return p
  if(s.type==='iLook')Object.assign(p,{provider:'EDEM',edemKey:(s.key||'').toUpperCase(),edemList:String(s.set||0),edemHost:s.host||''})
  if(s.type==='M3U')Object.assign(p,{provider:'M3U',playlist:s.url||'',epg:s.epg||''})
  if(s.type==='Xtream')Object.assign(p,{provider:'XTREAM',xtServer:s.host||'',xtUser:s.user||'',xtPass:s.pass||''})
  p.last=a.last||'';p.favs=a.fav||[]
  if(a.pin){p.pin=a.pin;p.o_adult=1}
  if(a.alarms)p.remind=a.alarms.map(x=>[x.t,x.k,x.title].join('|'))
  if(a.shift)p.o_shift=12+Number(a.shift)
  if(a.icons===false)p.o_logos=0
  if(a.progress===false)p.o_bar=0
  if(a.preview===false)p.o_noSmall=1
  if(a.rows&&a.rows!==12){const i=[0,7,8,9,10,11,12,13,14,16,18,20,22].indexOf(+a.rows);if(i>0)p.o_rows=i}
  if(a.aspect)p.o_aspect=Math.max(0,['contain','fill','cover'].indexOf(a.aspect))
  return p
 }
 T.prefs=read('e2tv')
 if(!Object.keys(T.prefs).length)T.prefs=migrate(read('e2'))
 T.save=function(){try{localStorage.setItem('e2tv',JSON.stringify(T.prefs))}catch(e){T.problem('preferences','storage full')}}
 // Manual channel order is separate from the provider settings. Reordering
 // does not rewrite it when the live channel changes.
 // Old installations stored only one library. Assign it once to the active source.
 const scope=()=>T.prefs.provider||'M3U'
 if(!T.prefs.libraryOwner){
  T.prefs.libraryOwner=scope()
  T.save()
 }
 const orders=new Map(), orderKey=g=>'e2-order-v2:'+scope()+':'+g
 function order(g){
  const key=orderKey(g)
  if(!orders.has(key)){
   const old='e2-order:'+g
   const migrate=scope()===T.prefs.libraryOwner&&!localStorage.getItem(key)&&localStorage.getItem(old)
   orders.set(key,read(migrate?old:key))
   if(migrate&&persist(g))localStorage.removeItem(old)
  }
  return orders.get(key)
 }
 function persist(g){
  try{localStorage.setItem(orderKey(g),JSON.stringify(order(g)));return true}
  catch(e){T.problem('channel order','storage full');return false}
 }
 T.orderMode=(g,def)=>{const mode=order(g).mode;return mode===0||mode===1||mode===2?mode:def}
 T.orderIDs=g=>order(g).ids||[]
 T.orderModeSet=function(g,mode){order(g).mode=mode;persist(g)}
 T.saveOrder=function(g,ids){
  const o=order(g), old=o.ids||[]
  // Preserve temporarily unavailable channels in their original slots.
  if(o.visible===ids && old.length===ids.length) o.ids=ids
  else{
   const visible=new Set(ids)
   let i=0
   const merged=[]
   for(const id of old){
    if(!visible.has(id))merged.push(id)
    else if(i<ids.length)merged.push(ids[i++])
   }
   o.ids=merged.concat(ids.slice(i))
   // Repeated remote moves reuse this exact array until the list is rebuilt.
   Object.defineProperty(o,'visible',{value:ids,configurable:true})
  }
  o.mode=2;persist(g)
 }
 T.orderDrop=function(g,id){
  const o=order(g)
  if(o.ids){o.ids=o.ids.filter(x=>x!==id);persist(g)}
 }
 T.orderRemove=function(g){
  order(g) // migrate legacy records before deletion
  orders.delete(orderKey(g));localStorage.removeItem(orderKey(g))
 }
 T.orderRename=function(g,n){
  if(g===n)return
  orders.set(orderKey(n),order(g));if(persist(n))T.orderRemove(g)
 }
 T.date=function(ms,fmt){
  const d=new Date(ms),days='воскресенье понедельник вторник среда четверг пятница суббота'.split(' '),
   short='вс пн вт ср чт пт сб'.split(' ')[d.getDay()],
   months='январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь'.split(' '),
   two=n=>('0'+n).slice(-2)
  switch(fmt){
   case 'EE dd.MM':return short+' '+two(d.getDate())+'.'+two(d.getMonth()+1)
   case 'HH:mm':return two(d.getHours())+':'+two(d.getMinutes())
   case 'EEE':return short
   case 'EEEE':return days[d.getDay()]
   case 'MMMM':return months[d.getMonth()]
   default:return 'янв. февр. мар. апр. мая июн. июл. авг. сент. окт. нояб. дек.'.split(' ')[d.getMonth()]
  }
 }
 const el=id=>document.getElementById(id),dialog=el('dialog'),entry=el('entry'),osd=el('osd')
 let submit,hold=0,held=false
 let direction=0,stamp=0,heldSince=0,tail=0
 T.fast=false
 function endScroll(){
  direction=0;clearTimeout(tail)
  if(T.fast){T.fast=false;T.repaint()}
 }
 let horizontal=null
 function cancelArrow(){
  if(horizontal)clearTimeout(horizontal.timer)
  horizontal=null
 }
 function release(){endScroll();clearTimeout(hold);hold=0;held=false;cancelArrow()}
 function holdArrow(press){
  if(press!==horizontal||press.used)return
  press.used=true
  if(dialog.hidden&&T.gridTarget()===press.screen)T.key(press.code,true)
 }
 function listArrow(e,k){
  const t=e.timeStamp||performance.now()
  if(direction!==k||!e.repeat){
   endScroll();direction=k;stamp=heldSince=t;T.key(k,false);return
  }
  clearTimeout(tail)
  T.fast=true
  // The remote sends repeats in bursts on this LG. Catch up only while a
  // repeat is actually received. No queued movement after releasing the key.
  const interval=t-heldSince<1100?85:55
  if(stamp===heldSince)stamp=t-interval
  const steps=Math.max(0,Math.min(4,Math.floor((t-stamp)/interval)))
  if(steps===4)stamp=t;else stamp+=steps*interval
  for(let i=0;i<steps;i++)T.key(k,false)
  tail=setTimeout(endScroll,600)
 }
 T.edit=function(title,value,pin,done){
  release();submit=done;el('label').textContent=title
  entry.type=pin||/пароль|ключ доступа/i.test(title)?'password':'text'
  entry.value=value;dialog.hidden=false;entry.focus();entry.setSelectionRange(value.length,value.length)
 }
 function cancel(){entry.blur();entry.value='';dialog.hidden=true;submit=null;release()}
 el('cancel').onclick=cancel
 dialog.onsubmit=function(e){e.preventDefault();const fn=submit,v=entry.value;cancel();if(fn)fn(v)}
 const alias={8:461,32:10252,77:458,71:85,73:457}
 const mediaKeys=[412,417,424,425,413,19,415,10252]
 const handled=[13,19,27,33,34,37,38,39,40,85,222,403,404,405,406,412,413,415,417,424,425,427,428,457,458,460,461,10252,26]
 document.onkeydown=function(e){
  const k=alias[e.keyCode]||e.keyCode
  if(!dialog.hidden){if(e.keyCode===461||e.keyCode===27){e.preventDefault();cancel()}return}
  if(!T.key||handled.indexOf(k)<0&&(k<48||k>57))return
  e.preventDefault()
  if(horizontal&&horizontal.code!==k)cancelArrow()
  if(k===37||k===39){
   // Swallow repeats even when the hold has already opened a different window.
   if(horizontal)return
   const screen=T.gridTarget&&T.gridTarget()
   if(screen){
    if(!e.repeat){
     const press=horizontal={screen,code:k,start:performance.now(),used:false}
     press.timer=setTimeout(()=>holdArrow(press),500)
    }
    return
   }
  }
  if(e.repeat&&mediaKeys.indexOf(k)>=0)return
  if((k===38||k===40)&&T.status&&(T.status.screen==='ChannelSelection'||T.status.screen==='EPGSelection')){
   listArrow(e,k);return
  }
  if(direction)endScroll()
  if(k===13){
   if(!hold&&!e.repeat){held=false;hold=setTimeout(function(){held=true;T.key(13,true)},500)}
  }else T.key(k,false)
 }
 document.onkeyup=function(e){
  if(horizontal&&e.keyCode===horizontal.code){
   e.preventDefault()
   const press=horizontal
   if(performance.now()-press.start>=500)holdArrow(press)
   cancelArrow()
   if(!press.used&&dialog.hidden&&T.gridTarget()===press.screen)T.key(press.code,false)
   return
  }
  if(e.keyCode===direction)endScroll()
  if(e.keyCode===13&&hold){e.preventDefault();const short=!held;release();if(short&&dialog.hidden)T.key(13,false)}
 }
 window.addEventListener('blur',release)
 function pointed(e){
  const r=osd.getBoundingClientRect()
  return T.find((e.clientX-r.left)*T.width/r.width,(e.clientY-r.top)*T.height/r.height)
 }
 osd.onmousemove=function(e){
  const i=pointed(e);if(T.mouse&&i>=0&&T.selected!==i)T.mouse('hover',i)
 }
 osd.onclick=function(e){
  if(!T.mouse)return
  const i=pointed(e)
  if(i>=0)T.mouse('select',i)
  else if(i===-1)T.mouse('bar',0)
  else if(i<=-10)T.key(-i,false)
  else if(i===-3)T.mouse('back',0)
  else if(i===-2)T.mouse('video',0)
 }
 document.addEventListener('wheel',function(e){if(dialog.hidden&&T.mouse&&e.deltaY){e.preventDefault();T.mouse('scroll',e.deltaY>0?1:-1)}},{passive:false})
 document.addEventListener('visibilitychange',function(){
  release();if(T.visible)T.visible(!document.hidden)
 })
 window.onresize=function(){if(T.resize)T.resize();if(T.repaint)T.repaint()}
 T.state=function(screen,i,rows,bar,channels,events,skin,archive){
  T.selected=i;T.status={screen,i,rows,bar,channels,events,skin,archive}
  T.clockState()
 }
 T.begin=function(){
  T.repaint()
  function tick(){T.tick();T.playerTick();setTimeout(tick,1000-Date.now()%1000)}
  tick()
 }
 T.splash=function(n,msg){el('load').style.width=n*100+'%';el('task').textContent=msg}
 T.hideSplash=function(){el('splash').className='done';T.clockState()}
 setTimeout(T.hideSplash,10000)
 return T
})()
