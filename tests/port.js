'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('path')
;(async()=>{
 const testVideo=process.argv.includes('--menu-video')
 const defaultFhd=!!process.env.DEFAULT_FHD
 const b=await chromium.launch({channel:'chrome',headless:true,args:testVideo?['--autoplay-policy=no-user-gesture-required']:[]})
 try{
 const page=await b.newPage({viewport:{width:1920,height:1080}})
 // Keep the five-minute-old live programme on the current day even during a midnight run.
 if(defaultFhd)await page.clock.setFixedTime(new Date(new Date().setHours(20,15,0,0)))
 const errors=[]
 let videoRequests=0
 const clip=testVideo&&require('node:child_process').execFileSync('ffmpeg',[
  '-v','error','-f','lavfi','-i','testsrc2=size=480x270:rate=15','-t','14','-an',
  '-c:v','libx264','-preset','veryfast','-crf','30','-g','15','-movflags','frag_keyframe+empty_moov',
  '-f','mp4','pipe:1'
 ],{maxBuffer:10e6,windowsHide:true})
 page.on('pageerror',e=>{errors.push(e.message);console.error(String(e.stack).slice(0,600))})
 page.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('Failed to load resource')){errors.push(m.text());console.log(m.text().slice(0,610))}})
 await page.route('**/*',route=>{
 const u=new URL(route.request().url()),p=path.resolve('app','.'+decodeURIComponent(u.pathname))
 if(testVideo&&u.host==='video.invalid'){
  videoRequests++
  return route.fulfill({body:clip,contentType:'video/mp4',headers:{'Access-Control-Allow-Origin':'*'}})
 }
 if((process.env.RESERVE||process.env.GUIDE_SCOPE)&&u.host==='test.invalid'&&u.pathname==='/data.js'){
  const code=require('fs').readFileSync(p,'utf8')+'\n;const startGuide=TV.guide;TV.guide=(u,w,f,d,e)=>startGuide(u,w,f,g=>{TV.db=g;d(g)},e)'
  return route.fulfill({body:code,contentType:'text/javascript'})
 }
 if((process.env.GUIDE_SCOPE||process.env.PROVIDERS||defaultFhd||process.env.STUDIO||process.env.MATRIX||process.env.LEGEND||process.env.DESCRIPTIONS)&&u.host==='test.invalid'&&u.pathname==='/runtime/enigma.js'){
  const code=require('fs').readFileSync(p,'utf8').replace('(new Host()).','(TV.testLong=Long,TV.host=new Host()).')
  const body=process.env.DESCRIPTIONS?code.replace('performance.now()', 'window.descriptionTime'):code
  return route.fulfill({body,contentType:'text/javascript'})
 }
 if(u.host==='test.invalid'&&p.startsWith(path.resolve('app')+path.sep))return route.fulfill({path:p})
 return route.abort()
 })
 await page.addInitScript(({skin,scale,setup,edem,colors,category,reserve,descriptions,classic,studio,testVideo})=>{
 const t=Math.floor(Date.now()/1000),names=['Первый канал HD','Россия 1 HD','ТВ Центр HD','НТВ HD','Пятый канал','Матч ТВ HD','Домашний HD','СТС HD','РЕН ТВ HD','МУЗ-ТВ','ТНТ HD','Пятница! HD','ТВ-3 HD','Че!','Тестовый канал']
 if(classic)while(names.length<40)names.push('Канал '+(names.length+1))
 if(reserve)names[9]='РЕН ТВ +2'
 const logo=skin==='Default-FHD'?'tvg-logo="https://test.invalid/icon.png" ':''
 const list='#EXTM3U x-tvg-url="https://guide.invalid/epg"\n'+names.map((n,i)=>'#EXTINF:0 '+(i===0?logo:'')+'group-title="'+(category&&i===names.length-1?'Другие':'Общественные')+'" tvg-id="'+(reserve&&i===9?8:i)+'" tvg-rec="7",'+n+'\nhttps://video.invalid/'+i).join('\n')
 const epg=names.map((n,i)=>[String(i),n])
 names.forEach((n,i)=>epg.push([String(i),t-3900,t-300,'Вчера',''],[String(i),t-300,t+600,i===0?'Художественный фильм «Большое путешествие на север»':'Концерт','Описание передачи для проверки. Длинный текст, который должен переноситься по словам и не вылезать за края окна скина.'],[String(i),t+600,t+2400,'Время','Вечерние новости']))
 if(classic&&skin==='Default-FHD')epg.push(['0',t-90000,t-86400,'Вчера вечером',''])
 if(studio)for(let i=1;i<=26;i++)epg.push(['0',t-3900-1800*i,t-3900-1800*(i-1),'Архив '+i,''])
 if(descriptions){
  window.descriptionTime=0
  const lines=Array.from({length:36},(_,i)=>'Строка '+(i+1)).join('\n')
  for(const row of epg)if(row[1]===t-300&&Number(row[0])<2){
   row[3]='Одинаковая передача'
   row[4]=lines
  }
 }
 const extra=[['ren','РЕН ТВ HD'],['ren','РенТВ'],['ren2','РЕН ТВ (+2)'],['a','ТНТ'],['b','ТНТ HD'],['p','Первый канал'],
 ...['ren','ren2','a','b','p'].map(id=>[id,t-300,t+600,id,'']),['ren',t+600,t+1800,'overlap','']]
 if(reserve)for(let i=epg.length-1;i>=0;i--){
  const r=epg[i]
  if(['8','9','10'].includes(r[0])&&r[3]==='Концерт')epg.splice(i,1)
 }
 if(edem)localStorage.e2=JSON.stringify({source:{type:'iLook',set:1,key:'sample',host:'example.invalid'}})
 if(!edem&&!setup&&!localStorage.e2tv)localStorage.e2tv=JSON.stringify({provider:'M3U',playlist:'https://test.invalid/list',skin,o_colors:colors,o_font:scale,group:'Общественные'})
 const delay=window.setTimeout
 window.setTimeout=function(f,ms,...a){return delay(f,ms===20000?1:ms,...a)}
 window.PalmServiceBridge=class{
 cancel(){}
 call(method,body){let rows=JSON.parse(body).guide?epg:edem?[edem]:[btoa(unescape(encodeURIComponent(list)))]
 if(JSON.parse(body).url==='https://iptvx.one/EPG_NOARCH'){
  rows=extra;window.externalAgent=JSON.parse(body).agent
 }
 setTimeout(()=>this.onservicecallback(JSON.stringify({returnValue:true,rows,done:true})),10)}
 }
 if(testVideo)return
 HTMLMediaElement.prototype.play=function(){setTimeout(()=>window.TV.hideSplash(),5);return Promise.resolve()}
 HTMLMediaElement.prototype.load=function(){}
 Object.defineProperty(HTMLMediaElement.prototype,'src',{get(){return this.dataset.src},set(s){this.dataset.src=s}})
 },{testVideo,studio:!!process.env.STUDIO,classic:!!(defaultFhd||process.env.CLASSIC||process.env.STUDIO),descriptions:!!process.env.DESCRIPTIONS,skin:defaultFhd?'Default-FHD':testVideo?'Crystal':process.env.CLASSIC?'OttPlay Classic':process.env.SKIN||'MX_Titanium_C',reserve:!!process.env.RESERVE,category:!!process.env.CATEGORY,colors:process.env.CLASSIC?undefined:Number(process.env.COLORS||0),scale:Number(process.env.SCALE||3),setup:!!process.env.SETUP,edem:process.env.EDEM?require("fs").readFileSync("app/edem1.txt","base64"):null})
 const hit=async(...keys)=>{for(const k of keys)await page.keyboard.press(k);await page.waitForTimeout(70)}
 const button=async code=>{await page.evaluate(k=>TV.key(k,false),code);await page.waitForTimeout(100)}
 const state=()=>page.evaluate(()=>TV.status)
 const check=async name=>assert.equal((await state()).screen,name)
 const checkDreamWindow=async screen=>{
  await check(screen)
  const {video,background}=await page.evaluate(()=>{
   const r=TV.video.getBoundingClientRect()
   // Dreambox transparency 0x20 means canvas opacity 0xDF. Count clean
   // background pixels away from the border, allowing for antialiased glyphs.
   const pixels=TV.ctx.getImageData(550,260,800,600).data
   let background=0
   for(let i=0;i<pixels.length;i+=4*23)
    if(pixels[i]===13&&pixels[i+1]===25&&pixels[i+2]===64&&pixels[i+3]===223)background++
   return {video:[r.x,r.y,r.width,r.height],background}
  })
  assert.deepEqual(video,[0,0,1920,1080],screen)
  assert(background>3000,screen+' missing translucent background')
 }
 // Exercise the real picker, including scaling, the 12px divider and the lower playback panel.
 const checkPreview=async name=>{
  await check('SkinSelector')
  const file=name+'/prev.png'
  await page.waitForFunction(path=>!!TV.image(path),file)
  const result=await page.evaluate(async path=>{
   const img=TV.image(path),ctx=TV.ctx,draw=ctx.drawImage
   const w=img.naturalWidth,h=img.naturalHeight,split=Math.floor(w*9/16)
   if(h-split-12<w/10)return 'missing playback bar'
   let box
   ctx.drawImage=function(source,...args){
    if(source===img && args.length===4){
     const [x,y,width,height]=args,t=this.getTransform()
     box=[x*t.a+t.e,y*t.d+t.f,width*t.a,height*t.d]
    }
    return draw.call(this,source,...args)
   }
   try{
    TV.repaint()
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
   }finally{ctx.drawImage=draw}
   if(!box)return 'preview not drawn in full'
   const [x,y,width,height]=box
   if(x<0||y<0||x+width>ctx.canvas.width||y+height>ctx.canvas.height||
      Math.abs(width*h/w-height)>1)return 'clipped or distorted preview'
   const line=Math.floor(y+(split+6)*height/h)
   const rw=Math.floor(width)-4,rh=Math.floor(y+height)-line
   const pixels=ctx.getImageData(Math.floor(x)+2,line,rw,rh).data
   for(let i=1;i<rw*4;i+=4)if(pixels[i]>24)return 'missing divider'
   let edges=0
   for(let j=Math.ceil(6*height/h);j<rh;j++){
    for(let i=1;i<rw;i++){
     const p=4*(j*rw+i)+1
     if(Math.abs(pixels[p]-pixels[p-4])>50)edges++
    }
   }
   return edges>rw ? 'ok' : 'empty playback bar'
  },file)
  assert.equal(result,'ok',name+': '+result)
 }
 const snap=async name=>{if(process.env.SNAP===name){const im=await page.screenshot();require('child_process').execFileSync('wsl.exe',['-d','Ubuntu-24.04','--','tee',process.env.CAPTURE],{input:im,stdio:['pipe','ignore','inherit']})}}
 page.setDefaultTimeout(7500)
 if(process.env.GUIDE_SCOPE){
  await require('./guide-scope')(page,errors)
  return
 }
 if(process.env.PROVIDERS){
  await require('./providers')(page,errors)
  return
 }
 await page.goto('https://test.invalid/index.html')
 for(let i=0;i<30&&!await page.evaluate(()=>window.TV&&TV.status);i++)await page.waitForTimeout(100)
 if(process.env.EDEM){
  for(let n=0;n<2;n++){
   for(let i=0;i<60&&!await page.evaluate(()=>window.TV&&TV.status&&TV.status.channels);i++)await page.waitForTimeout(100)
   assert((await state()).channels>3000)
   assert(await page.evaluate(()=>TV.video.src.includes('/SAMPLE/')))
   console.log('iLook',n?'cached':'initial',(await state()).channels)
   await page.waitForTimeout(300)
   if(!n)await page.reload()
  }
  assert.deepEqual(errors,[]);return
 }
 if(process.env.SETUP){
 await check('ChoiceBox');await hit('Enter','Enter');await check('Setup');await hit('ArrowDown','Enter')
 await page.fill('input','https://list.invalid/test')
 await hit('Enter','ArrowDown','ArrowDown')
 await Promise.all([page.waitForEvent('load',{timeout:10000}),page.keyboard.press('Enter')])
 for(let i=0;i<50&&!await page.evaluate(()=>window.TV&&TV.status&&TV.status.events);i++)await page.waitForTimeout(100)
 assert.equal(await page.evaluate(()=>TV.prefs.playlist),'https://list.invalid/test')
 }
 for(let i=0;i<30&&!(await state()).events;i++)await page.waitForTimeout(100)
 await hit('Enter');await page.waitForTimeout(600)
 console.log(await state())
 if(testVideo){
  const read=()=>page.evaluate(()=>{
   const v=TV.video,r=v.getBoundingClientRect()
   return {time:v.currentTime,playing:!v.error&&!v.paused,rect:[r.x,r.y,r.width,r.height].map(Math.round)}
  })
  let last=0
  const verify=async(name,rect)=>{
   await check(name)
   for(let i=0;i<30;i++){
    const current=await read()
    if(current.playing&&current.time>last&&current.rect.every((v,n)=>v===rect[n])){
     last=current.time
     return
    }
    await page.waitForTimeout(100)
   }
   assert.fail(name+' video stopped or misplaced: '+JSON.stringify(await read()))
  }
  const full=[0,0,1920,1080],small=defaultFhd?full:[1170,123,700,394]
  await verify('ChannelSelection',small)
  if(defaultFhd){
   await checkDreamWindow('ChannelSelection')
   await hit('ArrowRight');await verify('EPGSelection',full);await checkDreamWindow('EPGSelection')
   await hit('ArrowRight');await verify('EventView',full);await checkDreamWindow('EventView')
   await hit('Escape','Escape');await verify('ChannelSelection',full)
  }
  await hit('ArrowLeft');await verify('ChoiceBox',small)
  await hit('0');await verify('ChoiceBox',small)
  await hit('Escape','Escape');await verify('ChannelSelection',small)
  await hit('Escape','m','ArrowUp','ArrowUp','Enter','ArrowDown','ArrowDown')
  await verify('Menu',small)
  if(defaultFhd)await checkDreamWindow('Menu')
  await hit('Enter','ArrowDown');await verify('Setup',small)
  if(defaultFhd)await checkDreamWindow('Setup')
  await hit('Enter');await verify('ChoiceBox',small)
  await hit('Escape','Escape','Escape','Escape');await verify('',full)
  assert.equal(videoRequests,1);assert.deepEqual(errors,[])
  console.log('OK: video playback continues during navigation with one media request')
  return
 }
 if(defaultFhd||process.env.STUDIO){
  const capture=async (name,screen)=>{
   if(process.env.VIS)await page.screenshot({path:path.join(process.env.VIS,'TV-'+name+'-'+screen+'.png')})
  }
  const opts=async(name,values)=>page.evaluate(async({name,values})=>{
    const h=TV.host,fn=key=>Object.getOwnPropertyNames(Object.getPrototypeOf(h)).find(k=>k.startsWith(key+'_'))
    const draw=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
    if(name!==TV.status.skin){
     TV.prefs.skin=name
     if(!h[fn('loadSkin')](name))throw Error(name)
    }
    Object.assign(TV.prefs,values)
    h[fn('applyOptions')]();TV.repaint()
    await draw();await document.fonts.ready;await draw()
    return TV.status
  },{name,values})
  await page.evaluate(()=>{
   const video=TV.video
   video.style.background='linear-gradient(160deg,#32447a,#d59166 47%,#223444 52%,#152634)'
   const original=TV.draw
   TV.draw=function(){TV.drawn=[];original()}
   const render=TV.text
   TV.text=function(s,x,y,n,z,c,b){
    render(s,x,y,n,z,c,b)
    // The warm-up pass draws the hidden channel page at 1/255 opacity.
    if(TV.ctx.globalAlpha<.01)return
    const pos=TV.ctx.getTransform()
    x+=pos.e;y+=pos.f
    const m=TV.ctx.measureText(s)
    TV.drawn.push([s,x,y-m.actualBoundingBoxAscent,x+m.width,y+m.actualBoundingBoxDescent])
   }
  })
  const inspect=async(tag)=>{
   const issues=await page.evaluate(()=>{
    const problems=[]
    for(const [i,a] of TV.drawn.entries()){
     if(!a[0].trim())continue
     if(a[1]<-1||a[2]<-1||a[3]>1921||a[4]>1081)problems.push('outside '+a[0])
     for(const b of TV.drawn.slice(i+1)){
      const dx=Math.min(a[3],b[3])-Math.max(a[1],b[1]),dy=Math.min(a[4],b[4])-Math.max(a[2],b[2])
      if(dx>3&&dy>3&&b[0].trim())problems.push(a[0].slice(0,20)+' + '+b[0].slice(0,20))
     }
    }
    return problems
   })
   if(issues.length){console.log(tag,issues.slice(0,4));failures+=issues.length}
  }
  let failures=0,frames=0
  if(defaultFhd){
   const name='Default-FHD'
   assert.equal((await state()).skin,name)
   const controls={o_font:3,o_digits:0,o_colors:1,o_side:0,o_gap:0,o_rows:0,o_noSmall:0,o_logos:2,o_arc:1,o_bar:1,o_num:1,o_prog:1,o_description:1}
   const labels=()=>page.evaluate(()=>TV.drawn.map(row=>row[0]).join(' '))
   // Inspect only the visible pass, including the alpha used to draw the HDR icon.
   await page.evaluate(()=>{
    const draw=TV.draw,image=TV.ctx.drawImage
    TV.draw=function(){TV.pics=[];TV.picons=0;TV.infoRect=null;draw()}
    TV.ctx.drawImage=function(img,...args){
     if(img.src&&this.globalAlpha>.01){
      if(img.src.endsWith('/icon.png'))TV.picons++
      if(img.src.endsWith('/Default-FHD/infobar.png')){
       const [,y,,height]=args.slice(-4)
       TV.infoRect=[this.getTransform().f+y,height]
      }
      if(img.src.includes('/Default-FHD/icons/')&&!img.src.endsWith('/icon_event.png')){
       const p=this.getTransform()
       const [x,y,w,h]=args.slice(-4)
       TV.pics.push([img.src.split('/').pop(),Math.round(this.globalAlpha*255),x+p.e,y+p.f,w,h])
      }
     }
     return image.call(this,img,...args)
    }
   })
   const stream=(videoWidth,videoHeight,channelCount,rate,readyState=4)=>page.evaluate(data=>{
    for(const [k,value] of Object.entries(data.video))
     Object.defineProperty(TV.video,k,{value,configurable:true})
    Object.assign(TV,{videoCodec:'H.264',audioCodec:'AAC',rate:data.rate,fps:25,channelCount:data.channelCount})
   },{video:{videoWidth,videoHeight,readyState,paused:false},rate,channelCount})
   const symbols=async({dolby=false,wide=false,hd='ico_hd_off',pause=false}={})=>{
    const [icons,words,corner,strip]=await page.evaluate(()=>{
     // Sample plain regions at the icon, programme and remote hint baselines.
     const [top,height]=TV.infoRect
     const pixel=(x,y)=>Array.from(TV.ctx.getImageData(x,Math.floor(top+height*y/225),1,1).data)
     return [TV.pics,TV.drawn,pixel(1850,15),[pixel(1915,58),pixel(1915,103),pixel(280,162),pixel(1915,200)]]
    })
    assert.equal(corner[3],0,'transparent corner above the symbols was covered')
    for(const [r,g,b,a] of strip){
     assert.equal(a,255,'video visible underneath playback labels')
     assert(Math.abs(r-10)<=1&&Math.abs(g-22)<=1&&Math.abs(b-50)<=1,'Dreambox playback background changed')
    }
    const expected=[['ico_dolby_'+(dolby?'on':'off'),1559],['ico_format_'+(wide?'on':'off'),1634],
     ['ico_txt_off',1714],[hd,hd==='uhd'?1789:1794],['hdr',1869]]
    if(pause)expected.unshift(['ico_mp_pause',958])
    assert.deepEqual(icons.map(i=>i[0]),expected.map(i=>i[0]+'.png'))
    let right=0
    for(const [i,[asset,alpha,x,y,w,h]] of icons.entries()){
     assert.equal(alpha,asset==='hdr.png'?33:255,asset)
     assert(Math.abs(x+w/2-expected[i][1])<=1,asset+' shifted')
     assert(x>=right&&x+w<=1920&&y>=0&&y+h<=1080&&w>0&&h>0,asset+' misplaced')
     right=x+w
     for(const [word,l,t,r,b] of words){
      const overlap=Math.min(x+w,r)-Math.max(x,l)>1&&Math.min(y+h,b)-Math.max(y,t)>1
      assert(!overlap,asset+' overlaps '+word)
     }
    }
   }
   const options=async(screen,scale,mode)=>{
    await opts(name,{o_font:scale,o_digits:mode&1,o_colors:mode>>1})
    await inspect([screen,scale,mode]);frames++
    if(screen==='list'||screen==='guide'){
     await checkDreamWindow(screen==='list'?'ChannelSelection':'EPGSelection')
     const title=await page.evaluate(()=>TV.drawn.filter(([s,x,y])=>x>=1350&&y<315).map(([s])=>s).join(' '))
     assert.match(title,/Художественный фильм «Большое путешествие на север»/)
    }
    return labels()
   }
   await check('ChannelSelection')
   assert.equal((await opts(name,controls)).rows,16)
   await stream(1920,1080,2,6400)
   await capture(name,'channels')
   for(let scale=0;scale<7;scale++)for(let mode=0;mode<4;mode++){
    const text=await options('list',scale,mode)
    assert(await page.evaluate(()=>TV.picons>0),'missing channel logo')
    assert.match(text,mode&2?/Программа.*Действия.*Категории/:/держать/)
    assert.match(text,/Описание передачи/)
    const [percents,titles,rows]=await page.evaluate(()=>[
     TV.drawn.filter(([s])=>/^\d+%$/.test(s)),
     TV.drawn.filter(([s])=>s==='Концерт'),
     TV.status.rows
    ])
    // Click targets, channel percentages and titles all use the same set of visible rows.
    assert.equal(percents.length,rows)
    assert.equal(titles.length,rows-1)
    assert(titles.every(t=>Math.abs(t[1]-titles[0][1])<=1))
    const ids=await page.evaluate(ps=>ps.map(p=>TV.find(p[1],(p[2]+p[4])/2)),percents)
    assert.deepEqual(ids,Array.from({length:rows},(_,i)=>i))
   }
   await opts(name,{o_bar:0,o_description:0})
   assert.doesNotMatch(await labels(),/\d+%|Описание передачи/)
   await opts(name,{...controls,o_side:2})
   assert.equal(await page.evaluate(()=>TV.find(1720,220)),0)
   assert(await page.evaluate(()=>TV.drawn.some(([s,x])=>s.includes('Описание передачи')&&x<550)),'mirrored description')
   // Only the dune-php layout uses left and right for groups and the programme guide.
   for(let layout=0;layout<4;layout++)for(let mode=0;mode<4;mode++){
    await opts(name,{...controls,o_font:6,o_listLR:layout,o_digits:mode&1,o_colors:mode>>1})
    await inspect(['navigation',layout,mode]);frames++
    const text=await labels()
    if(mode&2)assert.match(text,/Программа.*Действия.*Категории/)
    else if(layout===0)assert.match(text,/► Программа.*◄ Категории/)
    else assert.doesNotMatch(text,/► Программа|◄ Категории/)
   }
   await opts(name,{...controls,o_listLR:0})
   await button(403);await check('EPGSelection')
   await capture(name,'guide')
   for(let scale=0;scale<7;scale++)for(let mode=0;mode<4;mode++){
    const text=await options('guide',scale,mode)
    assert.doesNotMatch(text,/Напомнить/)
    if(mode&2)assert.match(text,/По алфавиту.*Список каналов.*Категории/)
    else assert.match(text,/ОК Смотреть.*◄ Каналы.*► Подробно/)
   }
   await hit('ArrowDown')
   for(let mode=0;mode<4;mode++){
    const text=await options('future',6,mode)
    assert.match(text,mode&2?/Напомнить/:/держать ОК — напомнить/)
   }
   await hit('Escape','Escape');await check('')
   await button(457);assert((await state()).bar)
   // No metadata, stale metadata before HAVE_CURRENT_DATA, 4:3 and a partial video size.
   for(const [w,h,a,ready] of [[0,0,0,0],[1920,1080,6,1],[0,0,0,4],[0,1080,0,4],[704,576,2,4]]){
    await stream(w,h,a,ready===1?9500:0,ready)
    const text=await options('loading',3,3)
    await symbols()
    assert.doesNotMatch(text,/Мбит/)
    if(w===704)assert.match(text,/704×576/)
    else assert.doesNotMatch(text,/×/)
   }
   await stream(1920,1080,2,6400)
   for(let scale=0;scale<7;scale++)for(let mode=0;mode<4;mode++){
    const text=await options('bar',scale,mode)
    assert.match(text,/Первый канал HD/)
    assert.match(text,/Время/)
    assert.match(text,/1920×1080 6,4 Мбит\/с/)
    assert.doesNotMatch(text,/H\.264|AAC|2\.0|Запись/)
    await symbols({wide:true,hd:'ico_hd_on'})
    if(mode&2)assert.match(text,/Программа.*Записи канала.*Меню.*Категории/)
    else assert.doesNotMatch(text,/Записи канала/)
    if(mode===3&&[0,3,6].includes(scale))await capture(name,'bar'+scale)
   }
   await opts(name,{...controls,o_red:13,o_green:0})
   assert.match(await labels(),/Субтитры/)
   assert.doesNotMatch(await labels(),/Записи канала/)
   // The pause key on a live channel with catch-up displays both archive and pause indicators.
   await opts(name,{...controls,o_font:6,o_red:7,o_green:8})
   await button(19)
   assert((await state()).archive)
   await stream(3840,2160,8,88750)
   for(let scale=0;scale<7;scale++)for(let mode=0;mode<4;mode++){
    const text=await options('paused',scale,mode)
    if(scale===6&&mode===3)await capture(name,'badges130')
    if(scale===6&&mode===0)await capture(name,'compact130')
    if(mode&2)assert.match(text,/Программа.*Записи канала.*Меню.*Категории/)
    else if(mode&1)assert.match(text,/STOP \/ 8/)
    else {
     assert.doesNotMatch(text,/STOP|Записи канала/)
     assert.match(text,/Меню → Прямой эфир/)
    }
    assert.match(text,/Запись 3840×2160 88,8 Мбит\/с/)
    assert.doesNotMatch(text,/Пауза|H\.264|AAC/)
    await symbols({dolby:true,wide:true,hd:'uhd',pause:true})
   }
   await opts(name,{o_colors:0,o_digits:0,hideMenu:['Вернуться в эфир (STOP / 8)']})
   assert.doesNotMatch(await labels(),/Прямой эфир|STOP/)
   await opts(name,{hideMenu:[]})
   await hit('Escape','m');await check('Menu')
   assert.match(await labels(),/Прямой эфир/)
   await hit(...Array(9).fill('ArrowDown'),'Enter')
   await check('');assert(!(await state()).archive)
   await button(403);await check('EPGSelection')
   await hit('ArrowUp','ArrowUp','Enter');await check('')
   await button(19);assert((await state()).archive)
   // A prior date and three-digit bitrate must still fit with all five icons.
   await stream(3840,2160,6,120500)
   for(let scale=0;scale<7;scale++)for(let mode=0;mode<4;mode++){
    const text=await options('dated',scale,mode)
    if(scale===6&&mode===3)await capture(name,'date130')
    assert.match(text,/Запись .+\d\d\.\d\d/)
    assert.match(text,/3840×2160 120,5 Мбит\/с/)
    await symbols({dolby:true,wide:true,hd:'uhd',pause:true})
   }
   await button(413)
   await hit('Escape','m')
   for(const screen of ['Menu','Setup']){
    if(screen==='Setup')await hit('ArrowUp','ArrowUp','Enter','ArrowDown','ArrowDown','Enter')
    for(let scale=0;scale<7;scale++)for(let mode=0;mode<4;mode++){
     await options(screen,scale,mode)
     await checkDreamWindow(screen)
    }
   }
   await hit('Escape','Escape','Escape','m','ArrowUp','ArrowUp','ArrowUp','ArrowUp','Enter')
   await checkPreview(name)
   const selected=(await state()).i
   await hit('ArrowDown')
   assert.notEqual((await state()).i,selected)
   await hit('ArrowUp')
   assert.equal((await state()).i,selected)
   for(let scale=0;scale<7;scale++){
    await opts(name,{o_font:scale})
    await checkPreview(name)
    if(scale===3)await capture(name,'picker')
   }
   assert.equal(failures,0)
   assert.deepEqual(errors,[])
   console.log('OK: Default-FHD list, guide, bar, picker, 70-130%, four remote layouts, remapped buttons, frames',frames)
   return
  }
  if ((await state()).skin==='MX_Titanium_C'){
   await hit('Escape','m','ArrowUp','ArrowUp','ArrowUp','ArrowUp','Enter')
   await check('SkinSelector')
   const first=['MX_Titanium_C','Crystal','Premiere','Mosaic','Deck','OttPlay Classic']
   for(const [index,name] of first.entries()){
    if(index)await hit('ArrowDown')
    if(index)await checkPreview(name)
    else await page.waitForFunction(path=>!!TV.image(path),name+'/prev.png')
    assert.equal((await state()).i,index)
    assert(await page.evaluate(text=>TV.drawn.some(row=>row[0]===text),name.replace(/_/g,' ')),name)
   }
   await hit('ArrowUp');await capture('Studio','gallery')
   await hit('Escape')
   if ((await state()).screen==='Menu')await hit('Escape')
   if (!(await state()).screen)await hit('Enter')
   await check('ChannelSelection')
  }
  for(const name of ['Crystal','Premiere','Mosaic','Deck']){
   const grid=name==='Mosaic'||name==='Deck'
   const defaults={o_side:0,o_digits:0,o_colors:grid?0:1,o_gap:0,o_rows:0,o_font:3,o_noSmall:0,o_logos:2,o_arc:1,o_bar:1,o_num:1,o_prog:1,o_description:1}
   const status=await opts(name,defaults)
   assert.equal(status.rows,{Crystal:14,Premiere:8,Mosaic:12,Deck:15}[name])
   await page.waitForTimeout(300)
   await capture(name,'channels')
   if(grid){
    const original=(await state()).i
    const rows=name==='Mosaic'?4:3,capacity=status.rows
    const cols=capacity/rows
    // Sample actual pointer targets in screen order, independently of selection logic.
    const cells=await page.evaluate(({cols,rows,box})=>{
     const [x,y,w,h]=box
     return Array.from({length:cols*rows},(_,i)=>
      TV.find(x+(i%cols+.5)*w/cols,y+(Math.floor(i/cols)+.5)*h/rows))
    },{cols,rows,box:name==='Mosaic'?[43,118,1208,857]:[44,450,1832,539]})
    assert.deepEqual(cells,Array.from({length:capacity},(_,i)=>i),name+' row-major pointer order')
    await hit('ArrowRight')
    assert.equal((await state()).i,original+1)
    // Bottom of column 2 -> top of column 2 on the next page, and the reverse.
    await hit(...Array(rows-1).fill('ArrowDown'))
    const last=original+capacity-cols+1,first=original+capacity+1
    assert.equal((await state()).i,last)
    await hit('ArrowDown');assert.equal((await state()).i,first,name+' down')
    await hit('ArrowUp');assert.equal((await state()).i,last,name+' up')
    await page.mouse.wheel(0,100);await page.waitForTimeout(100)
    assert.equal((await state()).i,first,name+' wheel down')
    await page.mouse.wheel(0,-100);await page.waitForTimeout(100)
    assert.equal((await state()).i,last,name+' wheel up')
    await hit(...Array(rows-1).fill('ArrowUp'))
    assert.equal((await state()).i,original+1)
    await hit('ArrowUp');assert.equal((await state()).i,name==='Mosaic'?37:36)
    await hit('ArrowDown');assert.equal((await state()).i,original+1)
    await hit('ArrowLeft')
    assert.equal((await state()).i,original)
    for(const [label,screen] of [['Категории','ChoiceBox'],['Архив','EPGSelection'],['Действия','ChoiceBox']]){
     const pos=await page.evaluate(l=>TV.drawn.find(t=>t[0]===l&&t[2]>970),label)
     assert(pos,label)
     await page.mouse.click(pos[1]+6,pos[2]+6)
     await page.waitForTimeout(100);await check(screen)
     await hit('Escape');await check('ChannelSelection')
    }
    if(name==='Deck'){
     const badge=await page.evaluate(()=>TV.drawn.find(t=>t[0]==='Архив'&&t[2]<350))
     assert(badge)
     await page.mouse.click(badge[1]+6,badge[2]+6)
     await page.waitForTimeout(100);await check('EPGSelection')
     await hit('Escape');await check('ChannelSelection')
    }
    for(const [arrow,screen] of [['ArrowLeft','ChoiceBox'],['ArrowRight','EPGSelection']]){
     await page.keyboard.down(arrow);await page.waitForTimeout(575)
     await check(screen)
     await page.keyboard.down(arrow);await page.keyboard.up(arrow)
     await check(screen);await hit('Escape');await check('ChannelSelection')
     assert.equal((await state()).i,original)
    }
    await page.keyboard.down('ArrowLeft')
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await page.keyboard.up('ArrowLeft')
    assert.equal((await state()).i,original)
   }
   for(let scale=0;scale<7;scale++){
    for(let mode=0;mode<4;mode++){
     const flags={o_font:scale,o_digits:mode&1,o_colors:mode>>1,o_side:mode===3?2:0}
     await opts(name,flags)
     await inspect([name,'list',scale,mode]);frames++
     const labels=await page.evaluate(()=>TV.drawn.map(row=>row[0]))
     if(grid)for(const label of ['←','→','Категории','Архив','Удерживайте'])assert(labels.includes(label),label)
    }
    if(scale===0||scale===6)await capture(name,'list'+scale)
   }
   await opts(name,defaults)
   await button(85);await check('EPGSelection');await capture(name,'guide')
   const guideTop=()=>page.evaluate(()=>TV.find(900,200))
   const current=await state()
   assert(current.i>=current.rows*2,name+' multi-page archive fixture')
   const top=Math.floor(current.i/current.rows)*current.rows
   assert.equal(await guideTop(),top)
   await hit(...Array(current.i-top+1).fill('ArrowUp'))
   assert.equal((await state()).i,top-1)
   assert.equal(await guideTop(),top-current.rows)
   await hit('ArrowUp')
   assert.equal((await state()).i,top-2)
   assert.equal(await guideTop(),top-current.rows,name+' stationary archive page')
   await hit('ArrowDown','ArrowDown')
   assert.equal(await guideTop(),top)
   if(current.i!==top)await hit(...Array(current.i-top).fill('ArrowDown'))
   for(let i=0;i<7;i++){
    await opts(name,{o_font:i,o_side:i%2})
    await inspect([name,'guide',i]);frames++
   }
   await hit('Escape','Escape');await check('')
   await button(457);assert((await state()).bar)
   for(let i=0;i<7;i++){
    await opts(name,{o_font:i})
    await inspect([name,'bar',i]);frames++
    if(i===3||i===6)await capture(name,'bar'+i)
   }
   await hit('Enter');await check('ChannelSelection')
   for(const rows of [1,12]){
    await opts(name,{o_rows:rows,o_gap:5,o_font:6,o_noSmall:1,o_logos:0,o_bar:0,o_prog:0,o_num:0,o_arc:0,o_description:0})
    await inspect([name,'custom',rows]);frames++
    const cells=await page.evaluate(()=>{
     const ids=new Set()
     for(let y=10;y<TV.height;y+=6)for(let x=10;x<TV.width;x+=60){
      const index=TV.find(x,y)
      if(index>=0)ids.add(index)
     }
     return ids.size
    })
    assert.equal(cells,Math.min((await state()).rows,40),name+' custom rows')
   }
   await opts(name,defaults)
   const videoBox=()=>page.evaluate(()=>{
    const r=TV.video.getBoundingClientRect()
    return [r.x,r.y,r.width,r.height].map(Math.round)
   })
   const preview=[1170,123,700,394]
   const labels=()=>page.evaluate(()=>TV.drawn.map(row=>row[0]).join(' '))
   const stream=await page.evaluate(()=>TV.video.src)
   await button(406);await check('ChoiceBox')
   await page.waitForTimeout(100)
   for(let scale=0;scale<7;scale++)for(let mode=0;mode<4;mode++){
    await opts(name,{o_font:scale,o_digits:mode&1,o_colors:mode>>1})
    await inspect([name,'categories',scale,mode]);frames++
    assert.deepEqual(await videoBox(),preview)
    assert.match(await labels(),/открыть каналы/)
    assert.match(await labels(),(mode&1)?/нажмите 0/:/удерживайте ОК/)
    const sides=await page.evaluate(()=>TV.drawn.filter(a=>a[0]==='Общественные').map(a=>a[1]>1150))
    assert.deepEqual(sides,[false,true],name+' current group on both panels')
   }
   await capture(name,'categories')
   for(const digits of [0,1]){
    await opts(name,{o_digits:digits})
    if(digits)await hit('0')
    else {
     await page.keyboard.down('Enter');await page.waitForTimeout(620)
     await page.keyboard.up('Enter');await page.waitForTimeout(100)
    }
    await inspect([name,'category actions',digits]);frames++
    assert.deepEqual(await videoBox(),preview)
    const boxes=await page.evaluate(()=>TV.drawn.filter(a=>a[0].includes('Переместить вверх')))
    assert.equal(boxes.length,1)
    assert(boxes[0][1]>1150&&boxes[0][2]>595,name+' actions clear of list and video')
    await hit('Escape');await check('ChoiceBox')
   }
   await opts(name,{o_noSmall:1})
   assert.deepEqual(await videoBox(),[0,0,1920,1080])
   assert.match(await labels(),/открыть каналы/)
   assert.doesNotMatch(await labels(),/ЭФИР/)
   await opts(name,defaults)
   await hit('Escape');await check('ChannelSelection')
   await hit('Escape','m','ArrowUp','ArrowUp');await check('Menu')
   await page.waitForTimeout(120)
   assert.deepEqual(await videoBox(),preview)
   await hit('Enter','ArrowDown','ArrowDown')
   for(let scale=0;scale<7;scale++){
    await opts(name,{o_font:scale})
    await inspect([name,'settings',scale]);frames++
    assert.match(await labels(),/Здесь можно изменить/)
    assert.deepEqual(await videoBox(),preview)
   }
   await hit('Enter','ArrowDown');await check('Setup')
   for(let scale=0;scale<7;scale++){
    await opts(name,{o_font:scale})
    await inspect([name,'gap',scale]);frames++
    assert.match(await labels(),/Увеличьте расстояние/)
    assert.deepEqual(await videoBox(),preview)
   }
   await hit('Enter');await check('ChoiceBox')
   // The clock seconds can read "10" too. Check the actual gap choice below the header.
   const gapChoice=await page.evaluate(()=>TV.drawn.filter(a=>a[0]==='10'&&a[2]>105&&a[4]<978))
   assert(gapChoice.length>0&&gapChoice.every(a=>a[3]<1150),JSON.stringify(gapChoice))
   await hit('Escape')
   await opts(name,{o_noSmall:1})
   assert.deepEqual(await videoBox(),[0,0,1920,1080])
   assert.match(await labels(),/Увеличьте расстояние/)
   assert.doesNotMatch(await labels(),/ЭФИР/)
   await opts(name,defaults)
   await hit('Escape','ArrowUp','Enter','Enter');await check('SkinSelector')
   await checkPreview(name)
   await page.waitForTimeout(110)
   assert.deepEqual(await videoBox(),[0,0,1920,1080])
   await hit('Escape','Escape','Escape','Escape');await check('')
   assert.equal(await page.evaluate(()=>TV.video.src),stream)
   await hit('Enter');await check('ChannelSelection')
  }
  console.log({frames,failures})
  assert.equal(failures,0);assert.deepEqual(errors,[]);return
 }
 if(process.env.CLASSIC){
  await check('ChannelSelection')
  assert.equal((await state()).skin,'OttPlay Classic')
  assert.equal((await state()).rows,20)
  const bounds=()=>page.evaluate(()=>{
   const {x,y,width,height}=TV.video.getBoundingClientRect()
   return [x,y,width,height].map(Math.round)
  })
  assert.deepEqual(await bounds(),[15,93,768,432])
  assert.equal(await page.evaluate(()=>TV.find(900,110)),0)
  assert.equal(await page.evaluate(()=>TV.find(900,957)),19)
  await snap('list')
  await hit('ArrowUp')
  assert.equal((await state()).i,39)
  assert.equal(await page.evaluate(()=>TV.find(900,110)),20)
  await hit('ArrowDown','2');await check('EventView')
  await hit('Escape');await button(403);await check('EPGSelection')
  await snap('guide')
  await hit('2');await check('EventView')
  await hit('Escape','3');await check('ChannelSelection')
  await page.mouse.click(100,1026);await page.waitForTimeout(100);await check('EPGSelection')
  await hit('3','0');await check('ChoiceBox')
  await hit('0');await check('ChannelSelection')
  await button(406);await check('ChoiceBox')
  assert.equal((await state()).rows,20)
  await hit('Escape','Escape');await check('')
  await button(457);assert((await state()).bar)
  await snap('info')
  const gallery=async()=>{
   await button(458);await check('Menu')
   await hit('ArrowUp','ArrowUp','ArrowUp','ArrowUp','Enter');await check('SkinSelector')
  }
  await gallery()
  await checkPreview('OttPlay Classic')
  await hit('ArrowUp','Enter')
  assert.notEqual((await state()).skin,'OttPlay Classic')
  await gallery()
  await hit('ArrowDown','Enter')
  assert.equal((await state()).skin,'OttPlay Classic')
  await page.evaluate(()=>{TV.prefs.o_digits=0;TV.prefs.o_font=6;TV.prefs.o_side=1;TV.save()})
  await page.reload();await page.waitForTimeout(550);await hit('Enter')
  await check('ChannelSelection')
  assert.equal((await state()).rows,15)
  await page.waitForFunction(()=>Math.round(TV.video.getBoundingClientRect().x)===1137)
  assert.deepEqual(await bounds(),[1137,93,768,432])
  await button(405);await check('ChoiceBox')
  await snap('actions')
  await hit('Escape');await check('ChannelSelection')
  for (const [index,rows] of [29,25,22,20,18,17,15].entries()) {
   await page.evaluate(i=>{TV.prefs.o_font=i;TV.save()},index)
   await page.reload();await page.waitForTimeout(550);await hit('Enter')
   await check('ChannelSelection')
   assert.equal((await state()).rows,rows)
   assert.equal(await page.evaluate(()=>TV.find(120,110)),0)
   assert.equal(await page.evaluate(n=>TV.find(120,100+(n-1)*Math.floor(880/n)+6),rows),rows-1)
  }
  assert.deepEqual(errors,[]);console.log('OK: OttPlay Classic, 70-130%, pages, EPG, shortcuts, pointer and mirrored preview');return
 }
 if(process.env.DESCRIPTIONS){
  await check('ChannelSelection')
  await page.evaluate(()=>{
   const text=TV.text,draw=TV.draw
   let full=false
   TV.draw=()=>{full=true;window.lines=[];window.titleY=null;try{draw()}finally{full=false}}
   TV.text=(s,x,y,...args)=>{
    if(s==='Одинаковая передача'&&full&&window.titleY===null)window.titleY=TV.ctx.getTransform().f+y
    if(/^Строка /.test(s)){
     if(full)window.lines.push([s,TV.ctx.getTransform().f+y])
     else window.partial=true
    }
    text(s,x,y,...args)
   }
  })
  const at=time=>page.evaluate(async t=>{
   window.descriptionTime=t
   TV.repaint()
   await new Promise(r=>requestAnimationFrame(()=>r()))
   return window.lines
  },time)
  const start=await at(0)
  const titleY=await page.evaluate(()=>window.titleY)
  if((await state()).skin==='MX_Titanium_C')assert(titleY>0)
  assert.equal(start[0][0],'Строка 1')
  assert.deepEqual(await at(4999),start)
  assert.notDeepEqual(await at(25000),start)
  await page.evaluate(()=>{window.descriptionTime+=250})
  for(let i=0;i<20&&!await page.evaluate(()=>window.partial);i++)await page.waitForTimeout(50)
  assert(await page.evaluate(()=>window.partial))
  const end=await at(220000)
  if(titleY!==null)assert.equal(await page.evaluate(()=>window.titleY),titleY)
  assert.equal(end[end.length-1][0],'Строка 36')
  assert.deepEqual(await at(240000),end)
  await hit('ArrowDown');assert.equal((await state()).i,1)
  assert.deepEqual(await at(241000),start)
  await hit('ArrowDown');assert.deepEqual(await at(360000),[])
  await hit('ArrowUp')
  await button(403);await check('EPGSelection')
  const guide=await at(360000)
  assert.equal(guide[0][0],'Строка 1')
  assert.deepEqual(await at(364999),guide)
  assert.equal((await at(590000)).slice(-1)[0][0],'Строка 36')
  await hit('ArrowDown');assert.deepEqual(await at(620000),[])
  await hit('ArrowUp');assert.deepEqual(await at(621000),guide)
  if((await state()).skin==='MX_Titanium_C'){
   await page.evaluate(()=>{TV.prefs.skin='Crystal';TV.prefs.o_font=6;TV.save()})
   await page.reload()
   for(let i=0;i<60&&!await page.evaluate(()=>window.TV&&TV.status&&TV.status.events);i++)await page.waitForTimeout(100)
   await page.evaluate(()=>{
    const text=TV.text,draw=TV.draw
    TV.draw=()=>{window.lines=[];draw()}
    TV.text=(s,x,y,...args)=>{
     const pos=TV.ctx.getTransform()
     if(pos.e+x>1160&&pos.f+y>690&&pos.f+y<970)window.lines.push(s)
     text(s,x,y,...args)
    }
   })
   await hit('m','ArrowUp','ArrowUp','Enter','ArrowDown','ArrowDown','Enter','ArrowDown')
   await check('Setup')
   const initial=(await at(0)).join(' ')
   assert.match(initial,/Увеличьте расстояние/)
   const final=(await at(130000)).join(' ')
   assert.notEqual(final,initial)
   assert.match(final,/другой/)
   await hit('ArrowDown');await check('Setup');assert.equal((await state()).i,2)
   await hit('ArrowUp')
   assert.equal((await at(130000)).join(' '),initial)
  }
  console.log('description scroll: list, repeat title, short text, guide, settings, final line, local repaint')
  assert.deepEqual(errors,[]);return
 }
 if(process.env.RESERVE){
  const waitForGuide=async fn=>{for(let i=0;i<80;i++){if(await page.evaluate(fn))return;await page.waitForTimeout(100)}throw Error(JSON.stringify(await page.evaluate(()=>TV.guideStatus)))}
  for(let n=0;n<2;n++){
   await waitForGuide(()=>TV.guideStatus&&TV.guideStatus.reserve&&['cache','done'].includes(TV.guideStatus.reserve.phase)&&localStorage.guideNow)
   const result=await page.evaluate(()=>{
    const db=TV.db,t=Date.now()/1000
    return [['8','РЕН ТВ HD'],['8','РЕН ТВ +2'],['10','ТНТ'],['0','Первый канал']].map(([id,name])=>{
     const k=TV.match(db,id,null,TV.norm(name))
     return TV.events(db,k,t-4100,0).map(r=>r[3])
    })
   })
   assert.deepEqual(result[0],['Вчера','ren','Время'])
   assert.deepEqual(result[1],['Вчера','ren2','Время'])
   assert.deepEqual(result[2],['Вчера','Время'])
   assert(result[3][1].includes('фильм'))
   if(!n){
    assert.equal(await page.evaluate(()=>window.externalAgent),'EnigmaTV/0.1')
    await waitForGuide(()=>{let s=atob(localStorage.guideNow);return !!JSON.parse(fflate.strFromU8(fflate.inflateSync(Uint8Array.from(s,c=>c.charCodeAt(0)))))[5]})
    await page.reload()
   }else assert.equal(await page.evaluate(()=>TV.guideStatus.reserve.phase),'cache')
  }
  assert.deepEqual(errors,[]);console.log('OK: guide gaps, regions, ambiguity, archive, overlaps, cache');return
 }
 if(process.env.CATEGORY){
  const long=async()=>{
   await page.keyboard.down('Enter');await page.waitForTimeout(600)
   await page.keyboard.up('Enter');await page.waitForTimeout(120)
  }
  const labels=()=>page.evaluate(()=>{
   const labels=[],paint=TV.text
   TV.text=function(s,...args){labels.push(s);paint(s,...args)}
   try{TV.draw()}finally{TV.text=paint}
   return labels
  })
  const own=()=>page.evaluate(()=>{
    const groups=JSON.parse(JSON.parse(localStorage.e2tv).own)
    for(const g in groups)groups[g]=groups[g].map(id=>id.split('|')[0])
    return groups
   })
  const pick=async()=>{
   await hit('0','3');await check('ChoiceBox')
   const text=await labels()
   for(const name of ['Моя подборка','Общественные','Другие','Избранное'])assert(text.includes(name),JSON.stringify(text))
   assert(!text.includes('Новая категория…'));assert(!text.includes('Все каналы'))
  }
  await button(406);await hit('0','3')
  assert(await page.isVisible('#entry'))
  await page.fill('#entry','Моя подборка')
  await hit('Enter');await check('ChoiceBox')
  assert.equal((await state()).i,1)
  await snap('catEnter')
  assert.deepEqual(await own(),{'Моя подборка':[]})
  await hit('Escape');await check('ChannelSelection')
  for(let n=0;n<2;n++){
   await pick();await snap('categoryPicker')
   await hit('Enter');await check('ChannelSelection')
   assert.deepEqual(await own(),{'Моя подборка':['Первый канал HD']})
  }
  await hit('ArrowDown');await pick();await hit('Enter')
  assert.deepEqual(await own(),{'Моя подборка':['Первый канал HD','Россия 1 HD']})
  assert.equal((await state()).i,1)
  for(let n=0;n<2;n++){
   await pick();await hit('ArrowUp','Enter')
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.e2tv)['extra:Другие']),['Россия 1 HD|Общественные\u001e1'])
   await pick();await hit('ArrowDown','Enter')
   assert.deepEqual(await page.evaluate(()=>TV.prefs.favs),['Россия 1 HD|Общественные\u001e1'])
  }
  await button(406);await hit('ArrowDown','Enter')
  await check('ChannelSelection')
  assert.equal(await page.evaluate(()=>TV.prefs.group),'Другие')
  await page.reload();await page.waitForTimeout(700)
  await hit('Enter');await check('ChannelSelection')
  const rows=await labels()
  assert(rows.includes('Тестовый канал')&&rows.includes('Россия 1 HD'),JSON.stringify(rows))
  await hit('0','8')
  await check('ChannelSelection')
  assert.deepEqual(await page.evaluate(()=>TV.prefs['omit:Другие']),['Тестовый канал|Другие\u001e14'])
  await page.reload();await page.waitForTimeout(700);await hit('Enter')
  const after=await labels()
  assert(!after.includes('Тестовый канал')&&after.includes('Россия 1 HD'))
  assert.deepEqual(errors,[])
  console.log('OK: 3 creates category, existing groups stay visible, provider + personal + favorites no duplicates, persistent local exclusions')
  return
 }
 if(process.env.STATUS){
  await require('./stream-info')(page,hit,snap)
  assert.deepEqual(errors,[]);return
 }
 if(process.env.HINTS){
  const read=async labels=>page.evaluate(labels=>{
   const drawn=[],paint=TV.text
   TV.text=function(s,x,y,n,z,c,b){
    if(labels.includes(s))drawn.push({s,x,y,right:x+TV.measure(s,n,z,b)})
    paint(s,x,y,n,z,c,b)
   }
   try{TV.draw()}finally{TV.text=paint}
   return drawn
  },labels)
  const list=['Программа','Действия','Категории']
  const hints=await read(list)
  assert.deepEqual(hints.map(v=>v.s),list)
  assert(hints.every(v=>v.y===hints[0].y))
  const gaps=hints.slice(1).map((v,i)=>v.x-hints[i].right)
  assert(Math.max(...gaps)-Math.min(...gaps)<3&&Math.min(...gaps)>40)
  assert(hints[2].right<1258)
  const guide=['По алфавиту','Напомнить','Список каналов','Категории']
  await button(403);await page.waitForTimeout(300)
  assert.deepEqual((await read(guide)).map(v=>v.s),guide.filter(x=>x!=='Напомнить'))
  await hit('ArrowDown')
  assert.deepEqual((await read(guide)).map(v=>v.s),guide)
  assert.deepEqual(errors,[])
  console.log('OK: aligned channel hints, gap widths',gaps,'and active EPG commands')
  return
 }
 if(process.env.CLOCK){
  await hit('Escape','m','ArrowUp','ArrowUp','Enter','ArrowDown','ArrowDown','ArrowDown','ArrowDown','Enter')
  const visible=()=>page.isVisible('#clock')
  assert(await page.isVisible('#clock footer'))
  await hit('Enter','ArrowRight','Enter','ArrowDown','ArrowRight')
  const pos=()=>page.locator('#clock time').boundingBox()
  await page.evaluate(()=>document.fonts.ready)
  const p=await pos()
  assert.equal(p.x,1531);assert.equal(p.y,143)
  const track=await page.evaluate(async()=>{
   const value=()=>parseInt(document.querySelector('#clock time').style.left)
   const delay=ms=>new Promise(r=>setTimeout(r,ms))
   function key(type,repeat){
    const e=new KeyboardEvent(type,{bubbles:true,cancelable:true,repeat})
    Object.defineProperty(e,'keyCode',{value:37})
    document.dispatchEvent(e)
   }
   const x=value(),start=performance.now()
   key('keydown',false)
   await delay(550)
   for(let i=0;i<30;i++)key('keydown',true)
   const first=x-value()
   await delay(1480)
   key('keyup',false)
   const seconds=(performance.now()-start)/1000,total=x-value()
   await delay(220)
   return {first,total,seconds,after:x-value()}
  })
  console.log('Clock hold',track)
  assert(Math.abs(track.total-track.seconds*15)<2)
  assert.equal(track.after,track.total);assert(track.first>=6&&track.first<=11)
  const middle=await pos()
  await page.mouse.move(middle.x+30,middle.y+30);await page.mouse.down()
  await page.mouse.move(990-Math.round(middle.width/2),530);await page.mouse.up()
  assert.equal(await page.locator('#clock aside:not([hidden])').count(),2)
  await snap('clockcenter')
  const near=await pos()
  await page.mouse.move(near.x+30,near.y+30);await page.mouse.down()
  await page.mouse.move(630,830);await page.mouse.up()
  assert.equal((await pos()).x,600);assert.equal((await pos()).y,800)
  await snap('clockmove')
  await hit('Enter','ArrowRight','Enter','ArrowRight','Enter','ArrowRight','Enter')
  assert.equal(await page.locator('#clock section span').count(),126)
  await hit('ArrowDown','ArrowDown','ArrowRight','ArrowRight','ArrowRight')
  await snap('clockpalette')
  await hit('Enter','ArrowRight','Enter','ArrowRight','Enter','ArrowRight','Enter')
  const saved=await page.evaluate(()=>JSON.parse(localStorage.e2tv).clock)
  assert.deepEqual(saved,{on:true,x:600,y:800,color:39,size:82,shadow:2,palette:2})
  await check('Menu');assert.equal((await state()).i,4)
  await hit('Escape','Escape');await check('')
  assert(await visible())
  await hit('Enter');await check('ChannelSelection');assert(!await visible())
  await button(403);await hit('Enter');assert((await state()).archive);assert(await visible())
  await page.evaluate(()=>TV.editClock())
  await hit('Enter','Escape');assert(await visible())
  await page.reload();await page.waitForSelector('#clock time')
  assert.equal((await pos()).x,600)
  await page.evaluate(()=>TV.editClock())
  await page.evaluate(()=>{
   Object.assign(TV.prefs.clock,{palette:undefined,color:48})
   TV.editClock()
  })
  const clockColor=()=>page.locator('#clock time').evaluate(el=>getComputedStyle(el).color)
  assert.equal(await clockColor(),'rgb(0, 0, 0)')
  await hit('ArrowRight','ArrowRight','ArrowRight','Enter','ArrowRight','Escape')
  assert.equal(await clockColor(),'rgb(0, 0, 0)')
  await hit('Enter','ArrowRight','Enter')
  assert.notEqual(await clockColor(),'rgb(0, 0, 0)')
  await hit('ArrowRight','ArrowRight','Enter')
  assert.equal(await page.evaluate(()=>TV.prefs.clock.original),undefined)
  const sizes=await page.evaluate(()=>{
   const widths=[]
   for(let i=0;i<7;i++){
    TV.prefs.o_font=i
    TV.editClock()
    const foot=document.querySelector('#clock footer')
    const r=foot.getBoundingClientRect()
    widths.push([parseInt(getComputedStyle(foot).fontSize),r.left,1920-r.right])
   }
   return widths
  })
  console.log('Clock sizes',sizes)
  assert.equal(sizes[4][0],44)
  assert(sizes.every(([size,left,right])=>left>=20&&right>=20))
  await page.locator('#clock label').first().click()
  await page.locator('#clock label').last().click()
  assert(!await visible());assert.deepEqual(errors,[])
  console.log('OK: clock, drag, arrows, palette, archive, persistence, cancel, disable')
  return
 }
 if(process.env.LEGEND){
  const summary=await page.evaluate(async()=>{
   const h=TV.host,fn=name=>Object.getOwnPropertyNames(Object.getPrototypeOf(h)).find(k=>k.startsWith(name+'_'))
   const original=TV.hit,overlaps=[],missing=[]
   let samples=0
   function bounds(){
    const boxes=[]
    TV.hit=function(i,x,y,w,h){if(i>=0)boxes.push([x,x+w,y,y+h]);original(i,x,y,w,h)}
    try{TV.draw()}finally{TV.hit=original}
    return boxes
   }
   for(const name of TV.skins){
    if(!h[fn('loadSkin')](name))throw Error(name)
    for(const side of [0,1,2])for(const scale of [0,3,6]){
     Object.assign(TV.prefs,{o_font:scale,o_side:side})
     h[fn('applyOptions')]()
     const list=bounds()
     TV.key(48,false);const help=bounds();TV.key(48,false)
     if(!list.length||!help.length)missing.push([name,side,scale])
     else if(list.some(a=>help.some(b=>Math.min(a[1],b[1])-Math.max(a[0],b[0])>1&&
       Math.min(a[3],b[3])-Math.max(a[2],b[2])>1)))overlaps.push([name,side,scale])
     samples++
    }
    await new Promise(r=>requestAnimationFrame(r))
   }
   return {samples,missing,overlaps}
  })
  console.log('Geometry',summary.samples,'missing',summary.missing.length,'overlaps',summary.overlaps.length,summary.overlaps.slice(0,4))
  assert.equal(summary.overlaps.length,0);assert.equal(summary.missing.length,0)
  assert.deepEqual(errors,[]);return
 }
 if(process.env.PLAYBACK){
  const source=()=>page.evaluate(()=>TV.video.src)
  const original=await source()
  await page.evaluate(()=>{TV.prefs.o_preview=2;TV.prefs.o_resumeArchive=1})
  await hit('ArrowDown','Enter')
  assert.notEqual(await source(),original);await check('ChannelSelection')
  await hit('Escape');assert.equal(await source(),original)
  await hit('Enter','ArrowDown','Enter','Enter');await check('')
  const confirmed=await source()
  assert.notEqual(confirmed,original)
  await button(403);await hit('Enter');assert((await state()).archive)
  const position=s=>{const u=new URL(s);return [u.pathname,u.searchParams.get('utc')]}
  const record=await source()
  await hit('Enter');await button(405);await hit('ArrowDown','Enter')
  assert.notEqual(await source(),record)
  await hit('Escape');assert.deepEqual(position(await source()),position(record))
  await page.reload();await page.waitForTimeout(800)
  assert((await state()).archive);assert.deepEqual(position(await source()),position(record))
  await hit('8');assert.equal(await source(),confirmed)
  await button(403);await button(403);await button(403)
  await check('EPGSelection');await hit('5');assert(await page.isVisible('#entry'))
  await hit('Escape','Escape')
  const failover=await page.evaluate(async()=>{
   TV.attempts=1
   TV.play('https://video.invalid/primary',{},false,['https://video.invalid/backup'])
   const results=[]
   for(let i=0;i<4;i++){TV.video.onerror();await new Promise(r=>setTimeout(r,420));results.push(TV.video.src)}
   return results
  })
  assert.match(failover[0],/primary/);assert.match(failover[1],/backup/)
  assert.deepEqual(errors,[])
  console.log('OK: preview cancel/confirm, archive return and restart, guide search and backup URL');return
 }
 if(process.env.MENU_BACK){
  assert.equal((await state()).skin,'Crystal')
  const row=async(name,i)=>{await check(name);assert.equal((await state()).i,i)}
  await hit('Escape')
  // Both LG Back and Left must return to the same parent and row. List paging is unrelated.
  for(const key of [461,37,27])for(const mode of [0,1]){
   const back=()=>button(key)
   await page.evaluate(mode=>{TV.prefs.o_listLR=mode},mode)
   await hit('m','ArrowUp','ArrowUp');await check('Menu')
   const root=(await state()).i
   await hit('Enter');await row('Menu',0)
   await hit('Enter');await row('Setup',0)
   await hit('Enter');await check('ChoiceBox')
   await back();await row('Setup',0)
   await back();await row('Menu',0)
   await hit('ArrowDown','Enter');await row('Setup',0)
   await hit('Enter');await check('SkinSelector')
   await back();await row('Setup',0)
   const size=()=>page.evaluate(()=>TV.prefs.o_font)
   const old=await size()
   await hit('ArrowDown','Enter');await check('ChoiceBox')
   await hit('ArrowDown');await back();await row('Setup',1)
   await back();await row('Menu',1);assert.equal(await size(),old)
   await hit('Enter','ArrowDown','ArrowRight');assert.notEqual(await size(),old)
   await hit('Enter','ArrowUp','Enter');assert.equal(await size(),old)
   await back();await row('Menu',1)
   await hit('ArrowDown','ArrowDown','ArrowDown','Enter')
   assert(await page.isVisible('#clock footer'))
   assert.equal(Math.round(await page.evaluate(()=>TV.video.getBoundingClientRect().width)),1920)
   await hit('Escape');await row('Menu',4)
   await page.waitForTimeout(100)
   assert.equal(Math.round(await page.evaluate(()=>TV.video.getBoundingClientRect().width)),700)
   await hit('ArrowDown','Enter');await row('Setup',0)
   await back();await row('Menu',5)
   await back();await row('Menu',root)
   await back();await check('')
  }
  assert.deepEqual(errors,[])
  console.log('OK: Crystal settings, skin, value and clock return paths, Back / Left / Escape')
  return
 }
 if(process.env.ARCHIVE_KEYS){
  const at=()=>page.evaluate(()=>Number(new URL(TV.video.src).searchParams.get('utc')))
  const channel=()=>page.evaluate(()=>new URL(TV.video.src).pathname)
  // Open the recording independently of list navigation to catch a zap on the very first key.
  await button(403);await check('EPGSelection');await hit('Enter');await check('')
  assert((await state()).archive)
  const start=await at()
  assert(start>0)
  const preview=async(...keys)=>{
   const before=await at()
   await hit(...keys);await check('Seek')
   assert((await state()).archive);assert.equal(await at(),before)
  }
  for(const [key,seconds] of [['ArrowLeft',-10],['ArrowRight',10],['ArrowDown',-60],['ArrowUp',60]]){
   await check('')
   const from=await at()
   await preview(key);await hit('Enter');assert.equal(await at(),from+seconds,key+' first press')
  }
  await preview('ArrowUp','ArrowRight');await hit('Enter');assert.equal(await at(),start+70)
  await preview('ArrowUp','ArrowLeft');await hit('Enter');assert.equal(await at(),start+120)
  await preview('ArrowDown');await hit('Enter');assert.equal(await at(),start+60)
  await preview('ArrowUp');await button(461);await check('')
  await page.waitForTimeout(3200);assert.equal(await at(),start+60)
  await preview('ArrowDown','ArrowUp');await page.waitForTimeout(3200);await check('')
  assert.equal(await at(),start+60)
  await preview('ArrowUp');await page.waitForTimeout(1700)
  await preview('ArrowRight');await page.waitForTimeout(1500);await check('Seek')
  await page.waitForTimeout(1700);await check('');assert.equal(await at(),start+130)
  await button(412);await check('Seek');await hit('Enter');assert.equal(await at(),start+70)
  await button(417);await check('Seek');await hit('Enter');assert.equal(await at(),start+130)
  await button(417);await button(412);await hit('Enter');assert.equal(await at(),start+130)
  await preview('ArrowLeft','ArrowRight','3','8');await page.waitForTimeout(650);await check('Seek')
  await hit('Enter');assert.equal(await at(),start+145)
  await hit('8');assert(!(await state()).archive)
  const live=await channel()
  await hit('ArrowUp');assert.notEqual(await channel(),live);await check('')
  await hit('ArrowDown');assert.equal(await channel(),live);await check('')
  await hit('Enter');await check('ChannelSelection')
  await hit('ArrowLeft');await check('ChoiceBox');await hit('Escape')
  await hit('ArrowRight');await check('EPGSelection')
  await hit('ArrowRight');await check('EventView')
  await hit('Escape','ArrowLeft');await check('ChannelSelection')
  await page.evaluate(()=>{TV.prefs.o_listLR=1})
  await hit('ArrowRight');await check('ChannelSelection');assert((await state()).i>0)
  await hit('ArrowLeft');assert.equal((await state()).i,0)
  await page.evaluate(()=>{Object.assign(TV.prefs,{o_listLR:0,o_digits:0,o_colors:0})})
  await hit('ArrowRight','Enter');assert((await state()).archive)
  await preview('ArrowLeft');await hit('Enter');assert.equal(await at(),start-10)
  await page.evaluate(()=>{Object.assign(TV.prefs,{o_step:3,o_stepUD:5})})
  await preview('ArrowUp','ArrowLeft');await hit('Enter');assert.equal(await at(),start+80)
  await preview('ArrowDown');await hit('Enter');assert.equal(await at(),start-40)
  await preview('ArrowUp');await hit('Escape');await check('');assert.equal(await at(),start-40)
  assert.deepEqual(errors,[])
  console.log('OK: archive D-pad, delayed seek, cancellation, live zap and dune-php navigation')
  return
 }
 if(process.env.REMOTE){
  await hit('Escape');await check('')
  const bar=async()=>{if(!(await state()).bar)await hit('ArrowRight');assert((await state()).bar)}
  await bar()
  await hit('Escape');await check('');assert(!(await state()).bar)
  await hit('Escape');await check('ChoiceBox');await hit('Escape')
  for(let mode=0;mode<4;mode++){
   await page.evaluate(m=>Object.assign(TV.prefs,{o_colors:m>>1,o_digits:m&1}),mode)
   const volume=await page.evaluate(()=>TV.video.volume)
   await hit('ArrowLeft');await check('Menu');await hit('Escape')
   assert.equal(await page.evaluate(()=>TV.video.volume),volume)
   await hit('ArrowRight');await check('');assert((await state()).bar)
   assert.equal(await page.evaluate(()=>TV.video.volume),volume)
   await hit('ArrowRight');assert(!(await state()).bar)
  }
  await button(412);await check('Seek')
  await hit('Escape');await check('')
  assert.deepEqual(errors,[])
  console.log('OK: Back closes info first, LG arrows and rewind')
  return
 }
 if(process.env.ORDER){
  const long=async()=>{
   await page.keyboard.down('Enter');await page.waitForTimeout(600)
   await page.keyboard.up('Enter');await page.waitForTimeout(90);await check('ChoiceBox')
  }
  for(const g of ['Все каналы','Общественные','Избранное','Мои']){
   const removable=g!=='Все каналы'
   await page.evaluate(g=>{
    const p=TV.prefs
    p.group=g;p.o_digits=1
    const names=['Первый канал HD','Россия 1 HD','ТВ Центр HD']
    p.own=JSON.stringify({'Мои':names})
    p.favs=names.map(n=>n+'|Общественные')
    p.last=names[0]+'|Общественные';p.lastChannel=''
    TV.save()
   },g)
   await page.reload();await page.waitForTimeout(450);await hit('Enter');await check('ChannelSelection')
   const ids=()=>page.evaluate(g=>TV.orderIDs(g),g)
   assert.equal((await ids()).length,0)
   await long();if(removable)await snap('actions')
   await hit('7');await check('ChoiceBox')
   if(g==='Общественные'&&process.env.PREVIEW)await page.screenshot({path:'work/move.png'})
   await hit('0');await check('ChannelSelection')
   assert.equal((await state()).i,1)
   const reordered=await ids()
   assert(reordered[0].startsWith('Россия 1 HD|'))
   assert(reordered[1].startsWith('Первый канал HD|'))
   await page.reload();await page.waitForTimeout(450);await hit('Enter')
   assert.equal((await state()).i,1)
   await hit('0','9');await check('ChannelSelection')
   assert.deepEqual(await ids(),reordered)
   await hit('0','9');assert.equal((await state()).i,1)
   await hit('0','9','0','5');assert.equal((await state()).i,1)
   assert.deepEqual(await ids(),reordered)
   await hit('0','2','0','5')
   assert.deepEqual(await ids(),reordered)
   await hit('0','1','1')
   assert((await ids()).at(-1).startsWith('Первый канал HD|'))
   await hit('7','0');assert.equal((await state()).i,0)
   await page.evaluate(()=>{TV.prefs.o_digits=0})
   const initial=await ids()
   await long()
   for(const [key,pos] of [['ArrowDown',1],['ArrowDown',2],['ArrowUp',1],['ArrowUp',0],['ArrowUp',initial.length-1],['ArrowDown',0]]){
    await hit(key);await check('ChannelSelection')
    assert.equal((await state()).i,pos)
    const expected=initial.slice(1)
    expected.splice(pos,0,initial[0])
    assert.deepEqual(await ids(),expected,g+' move '+key+' to '+pos)
   }
   await hit('Escape');await check('ChannelSelection')
   assert.equal((await state()).i,0)
   await button(405);await check('ChoiceBox')
   await hit('ArrowDown');await check('ChannelSelection')
   assert.deepEqual(await ids(),reordered)
   await hit('Escape');await check('ChannelSelection')
   assert.equal((await state()).i,1)
   await hit('ArrowDown');await check('ChannelSelection')
   assert.equal((await state()).i,2);assert.deepEqual(await ids(),reordered)
   await hit('ArrowUp');await long();await hit('ArrowLeft')
   await check('ChannelSelection')
   if(removable){
    const len=await page.evaluate(g=>g==='Избранное'?TV.prefs.favs.length:g==='Мои'?JSON.parse(TV.prefs.own)[g].length:TV.prefs['omit:'+g].length,g)
    assert.equal(len,g==='Общественные'?1:2)
   }
   console.log('OK',g,removable?'remove':'no removal')
  }
  assert.deepEqual(errors,[]);return
 }
 if(process.env.MATRIX){
  const summary=await page.evaluate(async()=>{
   const h=TV.host,fn=name=>Object.getOwnPropertyNames(Object.getPrototypeOf(h)).find(k=>k.startsWith(name+'_'))
   const draw=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
   let n=0,sizes=[],miss=[]
   for(const name of TV.skins){
    if(!h[fn('loadSkin')](name))throw Error(name)
    for(let i=0;i<7;i++){
     TV.prefs.o_font=i;h[fn('applyOptions')]();TV.repaint()
     await draw();await document.fonts.ready;await draw()
     if(TV.status.skin!==name||TV.status.rows<1)throw Error(name+' '+i)
     if(name==='MX_Titanium_C')sizes.push(TV.status.rows)
     let row=false
     for(let y=10;y<TV.height&&!row;y+=12)for(let x=10;x<TV.width;x+=60)if(TV.find(x,y)===0){row=true;break}
     if(!row)miss.push([name,i])
     n++
    }
   }
   return {n,sizes,miss}
  })
  console.log(summary);assert.equal(summary.n,46*7);assert.deepEqual(summary.miss,[]);assert.deepEqual(errors,[]);return
 }
 await snap('list')
 await page.keyboard.down('ArrowDown')
 for(let i=0;i<4;i++){await page.waitForTimeout(100);await page.keyboard.down('ArrowDown')}
 await page.waitForTimeout(100)
 assert(await page.evaluate(()=>TV.fast))
 const cursor=(await state()).i
 assert(cursor>1)
 await page.keyboard.up('ArrowDown');await page.waitForTimeout(180)
 assert.equal((await state()).i,cursor)
 assert.equal(await page.evaluate(()=>TV.fast),false)
 for(let i=0;i<cursor;i++)await page.keyboard.press('ArrowUp')
 await page.waitForTimeout(100);assert.equal((await state()).i,0)
 await check('ChannelSelection')
 for(let n=0;n<3;n++){
  await button(403);await check('EPGSelection');await button(405)
  await check('ChannelSelection');assert.equal((await state()).i,0)
 }
 await hit('Escape');await check('')
 await hit('Enter');await button(403);await check('EPGSelection');await snap('guide')
 await button(457);await check('EventView');await hit('Escape','ArrowDown')
 await page.keyboard.down('Enter');await page.waitForTimeout(610);await page.keyboard.up('Enter')
 await check('ChoiceBox');await hit('Enter');assert.equal(await page.evaluate(()=>TV.prefs.remind.length),1)
 await hit('ArrowUp','Enter');await check('')
 assert((await state()).archive);assert.match(await page.evaluate(()=>TV.video.src),/utc=/)
 await snap('info')
 const at=()=>page.evaluate(()=>Number(new URL(TV.video.src).searchParams.get('utc')))
 const start=await at()
 await hit('Enter');await check('EPGSelection');assert.equal((await state()).i,1)
 await hit('Escape','3','3');await check('Seek');await snap('seek')
 assert.equal(await at(),start);await page.waitForTimeout(600)
 await check('');assert.equal(await at(),start+30)
 await hit('ArrowLeft');await check('Seek');await hit('Escape');await check('')
 await hit('1');await check('Seek');await hit('Escape');assert.equal(await at(),start+30)
 await button(417);await hit('ArrowDown','ArrowLeft');await check('Seek')
 await hit('Enter');assert.equal(await at(),start+20)
 await hit('1','1');await page.waitForTimeout(600);assert.equal(await at(),start-10)
 await hit('Enter');await check('EPGSelection');assert.equal((await state()).i,0)
 await hit('Escape','5');assert.equal(await at(),start)
 await hit('2');assert.equal(await at(),start-3600)
 await hit('5');assert.equal(await at(),start)
 if((await state()).bar){await hit('Escape');await check('');assert(!(await state()).bar)}
 await hit('Escape');await check('ChoiceBox');await hit('Escape')
 assert((await state()).archive)
 await hit('8');assert(!(await state()).archive)
 await page.keyboard.down('Enter');await page.waitForTimeout(610);await page.keyboard.up('Enter')
 await check('Menu');await snap('menu')
 await hit('Escape');await page.mouse.click(100,110)
 await page.waitForTimeout(120);await check('ChannelSelection')
 await page.mouse.wheel(0,100);await page.waitForTimeout(120)
 assert.equal((await state()).i,1)
 await button(406);await check('ChoiceBox');await snap('groups')
 await hit('Escape');await check('ChannelSelection')
 await page.setViewportSize({width:1280,height:720})
 const point=await page.evaluate(()=>{
  for(let y=10;y<TV.height;y+=6)for(let x=60;x<TV.width;x+=60)
   if(TV.find(x,y)===2)return [x*2/3,y*2/3]
 })
 await page.mouse.move(...point);await page.waitForTimeout(100);assert.equal((await state()).i,2)
 await page.mouse.click(...point);await page.waitForTimeout(100);await check('')
 await page.mouse.click(100,110);await page.waitForTimeout(100);await check('ChannelSelection')
 await page.mouse.click(60,50);await page.waitForTimeout(100);await check('')
 assert.equal(await page.evaluate(()=>TV.guideStatus.saved),true)
 await page.reload()
 for(let i=0;i<60&&!await page.evaluate(()=>window.TV&&TV.status&&TV.status.events);i++)await page.waitForTimeout(100)
 assert.equal(await page.evaluate(()=>TV.guideStatus.phase),'cache')
 assert.equal((await state()).events,45)
 assert.deepEqual(errors,[])
 console.log('OK: channels, guide, details, reminder, recording, seek, menu, mouse, categories')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
