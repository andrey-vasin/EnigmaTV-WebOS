'use strict'
const assert=require('node:assert/strict')
// Fake metadata packets contain no audio or picture payload.
function prefix(){
 const b=Buffer.alloc(564,255)
 b.set([71,64,0,16,0,0,176,13,0,1,193,0,0,0,1,225,0])
 b.set([71,65,0,16,0,2,176,23,0,1,193,0,0,225,1,240,0,
  27,225,1,240,0,15,225,2,240,0],188)
 return b
}
module.exports=async function(page,hit,snap){
 const lengths=[2108608,2201856,2084544,2156736]
 const seen=[]
 const manifest='#EXTM3U\n'+lengths.map((_,i)=>'#EXTINF:10,\n'+i+'.ts\n').join('')
 await page.route('https://test.invalid/media/**',async route=>{
  const r=route.request(),name=new URL(r.url()).pathname.split('/').pop()
  seen.push([r.method(),name,r.headers().range])
  if(name==='test.m3u8')return route.fulfill({body:manifest})
  if(name==='slow.m3u8'){
   await new Promise(resolve=>setTimeout(resolve,700))
   return route.fulfill({body:manifest})
  }
  if(name==='bad.m3u8')return route.fulfill({body:'not an HLS playlist'})
  if(name==='master.m3u8')return route.fulfill({body:'#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=8888888,CODECS="hvc1.1.6.L93,ec-3"\nvod.m3u8'})
  if(name==='vod.m3u8')return route.fulfill({body:'#EXTM3U\n#EXTINF:10,\n#EXT-X-BYTERANGE:5000000@0\nv.ts\n#EXT-X-ENDLIST'})
  if(name==='encrypted.m3u8')return route.fulfill({body:manifest.replace('#EXTM3U','#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="ignored"')})
  if(r.method()==='HEAD')return route.fulfill({headers:{'Content-Length':String(lengths[parseInt(name)])}})
  return route.fulfill({status:206,body:prefix(),headers:{'Content-Range':'bytes 0-563/2108608'}})
 })
 await hit('Escape')
 await page.evaluate(()=>{
  const v=TV.video
  for(const [k,value] of Object.entries({videoWidth:1920,videoHeight:1080,readyState:4,paused:false}))
   Object.defineProperty(v,k,{value,configurable:true})
 })
 const play=name=>page.evaluate(n=>TV.play('https://test.invalid/media/'+n,{},false),name)
 const playing=()=>page.evaluate(()=>TV.video.onplaying())
 const values=()=>page.evaluate(()=>[TV.rate,TV.videoCodec,TV.audioCodec])
 async function waitFor(f){for(let i=0;i<60;i++){if(await page.evaluate(f))return;await page.waitForTimeout(80)}throw Error(JSON.stringify([await values(),seen]))}
 await play('test.m3u8')
 await page.waitForTimeout(300)
 assert.equal(seen.length,0)
 await playing()
 await hit('i')
 await waitFor(()=>TV.rate===1709&&TV.videoCodec&&TV.audioCodec)
 assert.deepEqual(await values(),[1709,'H.264','AAC'])
 assert.equal(seen.filter(x=>x[0]==='HEAD').length,4)
 assert.deepEqual(seen.filter(x=>x[0]==='GET'&&x[1].endsWith('.ts')),[['GET','0.ts','bytes=0-563']])
 const labels=await page.evaluate(()=>{
  const text=TV.text,labels=[]
  TV.text=function(s,...args){labels.push(s);text(s,...args)}
  try{TV.draw()}finally{TV.text=text}
  return labels
 })
 for(const label of ['1,7 Мбит','1920×1080','H.264','AAC'])assert(labels.includes(label),JSON.stringify(labels))
 await snap('status')
 await play('slow.m3u8')
 assert.deepEqual(await values(),[0,null,null])
 await playing()
 await page.waitForTimeout(360)
 await play('bad.m3u8');await playing()
 await page.waitForTimeout(900)
 assert.deepEqual(await values(),[0,null,null])
 await play('master.m3u8');await playing()
 await waitFor(()=>TV.rate>0)
 assert.deepEqual(await values(),[4000,'HEVC','E-AC3'])
 await play('encrypted.m3u8');await playing()
 await waitFor(()=>TV.rate===1709)
 assert.deepEqual(await values(),[1709,null,null])
 assert.equal(seen.filter(x=>x[0]==='GET'&&x[1].endsWith('.ts')).length,1)
 await page.evaluate(()=>TV.stop())
 assert.deepEqual(await values(),[0,null,null])
 console.log('OK: status labels, 4 segment rates, TS, master, byte range, unsupported data, switch and stop')
}
