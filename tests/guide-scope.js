'use strict'
const assert=require('node:assert/strict')
module.exports=async function(page,errors){
 await page.addInitScript(()=>{
  window.primaryCalls=window.reserveCalls=0
  const p={provider:'M3U',playlist:'https://test.invalid/list',skin:'OttPlay Classic',group:'Мои',own:JSON.stringify({'Мои':Array.from({length:16},(_,i)=>'ТВ '+i)})}
  localStorage.e2tv=JSON.stringify(p)
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(v,k){
   if(location.search==='?full'&&k==='epg:1')throw new DOMException('Full','QuotaExceededError')
   return put.call(this,v,k)
  }
  window.WebOSServiceBridge=class{
   cancel(){this.closed=true}
   call(method,text){
    const {url,guide}=JSON.parse(text),t=Math.floor(Date.now()/1000)
    const rows=[],list=['#EXTM3U x-tvg-url="https://guide.invalid/epg"']
    if(url.includes('iptvx.one')){
     reserveCalls++
     rows.push(['x','ТВ 17'],['x',t-200,t+300,'Резерв',''])
    }else{
     if(guide)primaryCalls++
     for(let i=0;i<4097;i++){
      const n='ТВ '+i,group=i===17?'Пробел':i>=4080?'Конец':'Остальные'
      list.push('#EXTINF:-1 tvg-rec="7" tvg-id="'+i+'" group-title="'+group+'",'+n,'https://video.invalid/'+i)
      rows.push([String(i),n])
     }
     if(guide)for(let i=0;i<4097;i++){
      rows.push([String(i),t-9000,t-2000,i===4088?'Искомая передача':'Запись','описание'])
      if(i!==17)rows.push([String(i),t-2000,t+500,'Сейчас',''])
     }
     else rows.splice(0,rows.length,btoa(unescape(encodeURIComponent(list.join('\n')))))
    }
    const emit=()=>{
     if(this.closed)return
     const batch=rows.splice(0,300)
     this.onservicecallback(JSON.stringify({returnValue:true,rows:batch,done:!rows.length}))
     if(rows.length)setTimeout(emit,1)
    }
    setTimeout(emit,10)
   }
  }
  window.group=name=>{TV.host.lib_1.setGroup_aelhp_k$(name);TV.checkGuideGroup()}
 })
 const wait=async cond=>{
  for(let i=0;i<140;i++){if(await page.evaluate(cond))return;await page.waitForTimeout(70)}
  assert.fail(JSON.stringify(await page.evaluate(()=>[TV.status,TV.guideStatus,primaryCalls,reserveCalls])))
 }
 for(const mode of ['full','normal','cached']){
  if(mode==='cached')await page.reload()
  else await page.goto('https://test.invalid/index.html?'+mode)
  await wait(()=>window.TV&&TV.guideStatus&&TV.guideStatus.totalProgrammes===8193)
  const s=await page.evaluate(()=>TV.guideStatus)
  assert.equal(s.activeChannels,16);assert.equal(s.gaps,0)
  assert(s.activeProgrammes<=34);assert(!s.reserve)
  if(mode==='full')assert(s.overflowBytes>0&&!s.saved)
  if(mode==='normal')assert(s.saved)
  if(mode==='cached')assert.equal(s.phase,'cache')
  assert.equal(await page.evaluate(()=>reserveCalls),0)
  const hits=await page.evaluate(()=>new Promise(resolve=>TV.searchGuide(TV.db,'искомая',0,()=>true,a=>resolve(a.map(r=>r[0])))))
  assert.deepEqual(hits,['4088'])
  await page.evaluate(()=>group('Конец'))
  await wait(()=>TV.guideStatus.activeChannels===17&&!TV.guideStatus.readingGroup)
  assert(await page.evaluate(()=>!!TV.db.events['4088']&&!TV.db.events['1']&&TV.guideStatus.gaps===0))
  await page.evaluate(()=>group('Пробел'))
  await wait(()=>TV.guideStatus.reserve&&TV.guideStatus.reserve.phase==='done')
  assert.equal(await page.evaluate(()=>TV.guideStatus.reserve.matched),1)
  await page.evaluate(()=>group('Мои'))
  await wait(()=>TV.guideStatus.activeChannels===16&&TV.guideStatus.gaps===0)
  await page.evaluate(()=>group('Пробел'))
  await wait(()=>TV.guideStatus.reserve&&TV.guideStatus.reserve.phase==='cache')
  assert.equal(await page.evaluate(()=>reserveCalls),1)
  await page.evaluate(()=>group('Все каналы'))
  await wait(()=>TV.guideStatus.activeChannels===4097)
  await page.evaluate(()=>group('Мои'))
  await wait(()=>TV.guideStatus.activeChannels===16&&TV.guideStatus.gaps===0)
  assert.equal(await page.evaluate(()=>primaryCalls),mode==='cached'?0:1)
  assert.equal(await page.evaluate(()=>reserveCalls),1)
  console.log(mode,'4097 channels, 16 active, 8193 events, selected',s.activeProgrammes,'overflow',s.overflowBytes||0)
 }
 assert.deepEqual(errors,[])
}
