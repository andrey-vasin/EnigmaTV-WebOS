'use strict'
// Executed by port.js with the production Kotlin/JS bundle and a simulated Luna service.
const assert=require('node:assert/strict')
module.exports=async function(page,errors){
 await page.addInitScript(()=>{
  window.requests=[]
  const original=window.PalmServiceBridge
  window.WebOSServiceBridge=class extends original{
   call(method,body){
    const {url,guide,portal}=JSON.parse(body)
    if(guide)return super.call(method,body)
    requests.push(url)
    if(portal){
     const rows=portal.cmd?['https://video.invalid/temporary-link']:[['5','Пятый','Новости','','ffmpeg http://localhost/ch/5']]
     return setTimeout(()=>this.onservicecallback(JSON.stringify({returnValue:true,rows,done:true})),10)
    }
    let text='#EXTM3U\n#EXTINF:-1 catchup="shift" tvg-rec="7",Новости\nhttps://video.invalid/news/index.m3u8?sign=X%2BY&n=7'
    if(url.includes('invalid-key'))text='<html>Login error</html>'
    if(url.includes('player_api.php')){
     text=JSON.stringify(url.endsWith('categories')?[{category_id:3,category_name:'News'}]:
      url.endsWith('streams')?[{name:'World',stream_id:8,category_id:3,tv_archive:1,tv_archive_duration:2}]:
      {server_info:{timezone:'Europe/Paris'}})
    }
    const rows=[btoa(unescape(encodeURIComponent(text)))]
    setTimeout(()=>this.onservicecallback(JSON.stringify({returnValue:true,rows,done:true})),url.includes('late')?350:5)
   }
  }
  window.sourceRows=()=>{
   const list=TV.host.nav_1.get_top_18ivbo_k$().list_1.items_1
   const values=xs=>Array.from({length:xs.get_size_woubt6_k$()},(_,i)=>xs.get_c1px32_k$(i))
   return values(list).map(r=>values(r.cols_1))
  }
 })
 await page.goto('https://test.invalid/index.html')
 const wait=async n=>{
  for(let i=0;i<80;i++){
   if(await page.evaluate(count=>window.TV&&TV.status&&TV.status.channels===count,n))return
   await page.waitForTimeout(75)
  }
  assert.fail('Expected '+n+' channels, got '+JSON.stringify(await page.evaluate(()=>TV.status)))
 }
 await wait(0)
 const rows=()=>page.evaluate(()=>sourceRows())
 const choose=()=>page.evaluate(()=>TV.host.core_1.sources_1.choose_xfbjuv_k$())
 const pick=i=>page.evaluate(n=>TV.mouse('select',n),i)
 const fill=async(i,v)=>{
  await pick(i)
  await page.fill('input',v)
  await page.keyboard.press('Enter')
 }
 const save=async(i,count=1)=>{
  await Promise.all([page.waitForEvent('load'),pick(i)])
  await wait(count)
 }
 const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.e2tv))
 const route=()=>page.evaluate(()=>{
  const ch=TV.host.lib_1.all_1.get_c1px32_k$(0),L=x=>new TV.testLong(x,0)
  return [ch.url_1,...[[1769996400,1769996500],[1769999401,1769999501],[1769999400,1769999500],[1769996400,1769996399]].map(([s,e])=>ch.archiveUrl_uv2hd5_k$(L(s),L(e),L(1770000000)))]
 })
 const labels=(await rows()).map(r=>r[0])
 assert.equal(labels.length,37)
 assert.equal(new Set(labels).size,37)
 assert.deepEqual(labels.slice(0,3),['M3U / M3U8 плейлисты','Порталы Stalker','Xtream Codes'])
 assert.equal(labels.at(-1),'Vidok.TV')
 for(let i=1;i<labels.length;i++){
  await pick(i)
  const fields=(await rows()).map(r=>r[0])
  assert.equal(fields.at(-1),'Загрузить каналы',labels[i])
  assert(fields.length>=2)
  if(i===1)assert.deepEqual(fields.slice(0,2),['Адрес портала','MAC'])
  if(i===2)assert.deepEqual(fields.slice(0,3),['Сервер','Логин','Пароль'])
  await page.keyboard.press('Escape')
 }
 await pick(0)
 assert.equal((await rows()).length,15)
 await pick(0)
 assert.deepEqual((await rows()).map(r=>r[0]),['Название плейлиста','Адрес плейлиста','Количество часов архива','Загрузить плейлист'])
 await fill(0,'Основной')
 await fill(1,'https://playlist.invalid/a?key=test')
 await fill(2,'5')
 await save(3)
 assert.equal((await prefs()).playlist,'https://playlist.invalid/a?key=test')
 const base='https://video.invalid/news/',tail='?sign=X%2BY&n=7'
 assert.equal((await route())[1],base+'index.m3u8'+tail+'&utc=1769996400&lutc=1770000000')
 assert.equal(await page.evaluate(()=>TV.host.lib_1.all_1.get_c1px32_k$(0).archiveSeconds_1.toString()),'18000')
 await page.evaluate(()=>{TV.prefs.own=['Main'];TV.save();localStorage.setItem('e2-order-v2:M3U:All','{}')})
 await choose();await pick(0);await pick(14)
 await fill(0,'Другой');await fill(1,'https://playlist.invalid/late')
 await pick(3);await page.keyboard.press('Escape')
 await page.waitForTimeout(420)
 assert.equal((await prefs()).provider,'M3U')
 await pick(14);await fill(1,'https://playlist.invalid/b')
 await save(3)
 assert.equal((await prefs()).provider,'m3u15')
 await page.evaluate(()=>{TV.prefs['source:m3u15:own']=['Other'];TV.prefs['tv:m3u15:sample']='test';TV.save();localStorage.setItem('e2-order-v2:m3u15:All','{}')})
 await choose();await pick(0);await pick(14)
 assert.equal((await rows()).at(-1)[0],'Удалить плейлист')
 await pick(4);await pick(0)
 assert.equal((await prefs()).provider,'m3u15')
 await pick(4);await save(1,0)
 const after=await prefs()
 assert(!Object.keys(after).some(k=>k.includes(':m3u15')))
 assert.deepEqual(after.own,['Main'])
 assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('e2-order'))),['e2-order-v2:M3U:All'])
 await pick(0);assert((await rows())[0][0].includes('Основной'))
 await save(0)
 await choose();await pick(labels.indexOf('Only4.tv'))
 await fill(0,'invalid-key');await pick(2)
 await page.waitForTimeout(150)
 assert.equal((await prefs()).provider,'M3U')
 assert(!(await prefs())['profile:only4'])
 await fill(0,'sample+ABC')
 assert.equal((await rows())[0][1],'••••••')
 const expected=[
  ['mpegts','timeshift_abs/1769996400','timeshift_abs/1769999401','timeshift_abs/1769999400','timeshift_abs/1769996400'],
  ['video.m3u8','video-1769996400-100.m3u8','timeshift_abs_video-1769999401.m3u8','video-1769999400-100.m3u8','video-1769996400-4200.m3u8'],
  ['index.m3u8','index-1769996400-100.m3u8','timeshift_abs-1769999401.m3u8','index-1769999400-100.m3u8','index-1769996400-4200.m3u8']
 ]
 for(let i=0;i<3;i++){
  if(i){await choose();await pick(3)}
  await pick(1)
  assert.deepEqual((await rows()).map(r=>r[0]),['MPEG-TS','HLS (v)','HLS (a)'])
  await pick(i)
  await save(2)
  assert.equal((await prefs()).provider,'only4')
  assert.deepEqual(await route(),expected[i].map(x=>base+x+tail))
  await page.reload();await wait(1)
  assert.deepEqual(await route(),expected[i].map(x=>base+x+tail))
  assert.deepEqual(await page.evaluate(()=>requests),[])
 }
 await choose();await pick(2)
 await fill(0,'xt.invalid');await fill(1,'u');await fill(2,'p')
 await save(3)
 assert.equal((await prefs()).provider,'XTREAM')
 assert.equal((await route())[0],'http://xt.invalid/live/u/p/8.ts')
 assert.equal((await route())[1],'http://xt.invalid/timeshift/u/p/1/2026-02-02:02-40/8.ts')
 await choose();await pick(1)
 await fill(0,'portal.invalid');await fill(1,'00:1A:79:00:00:01')
 await save(2)
 for(let i=0;i<2;i++){
  if(i){await page.reload();await wait(1)}
  await page.waitForTimeout(100)
  assert.equal((await prefs()).provider,'stalker')
  assert.equal(await page.evaluate(()=>TV.video.src),'https://video.invalid/temporary-link')
  assert(!JSON.stringify(await prefs()).includes('temporary-link'))
 }
 assert.equal(errors.length,0)
 console.log('OK: 37 source choices, 15 slots, switch, rollback, delete, M3U vs Only4 (12 archive routes including cache), Xtream server time, Stalker tune and restart')
}
