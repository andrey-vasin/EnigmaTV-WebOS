/* A clock in TV coordinates. It never intercepts playback input outside the editor. */
(function(T){
 'use strict'
 const root=document.createElement('div')
 root.id='clock';root.hidden=true
 root.innerHTML='<aside class="axisX"></aside><aside class="axisY"></aside><time><u style="text-decoration:none"></u><i>▲</i><i>▼</i><i>◀</i><i>▶</i></time>'+
   '<main hidden>Цвет цифр<section></section><small>Стрелки — цвет　　 ОК — применить　　 Назад — отменить</small></main><footer hidden></footer>'
 document.body.appendChild(root)
 const digits=root.querySelector('time'),text=digits.firstChild,palette=root.querySelector('main'),
   grid=palette.querySelector('section'),panel=root.querySelector('footer'),colors=[],
   shadows=['Выкл','Мягкая','Чёткая'],styles=['none','1px 4px 7px rgba(0,0,0,.75),0 1px 2px rgba(0,0,0,.55)','3px 3px 0 #000']
 const hues=[0,12,25,43,53,65,90,120,155,175,190,204,217,247,274,305,332]
 const gray=[100,94,88,82,76,70,64],light=[92,86,80,74,69,64,56]
 const cols=hues.length+1,rows=light.length
 for(let y=0;y<rows;y++){
  colors.push('hsl(0,0%,'+gray[y]+'%)')
  for(const h of hues)colors.push('hsl('+h+',93%,'+light[y]+'%)')
 }
 // Version 0.1.2 stored a cell number. Keep the old colour exactly until
 // the user picks a new one, with the cursor on its closest available cell.
 function closest(values,target){
  let j=0
  for(let i=1;i<values.length;i++)if(Math.abs(values[i]-target)<Math.abs(values[j]-target))j=i
  return j
 }
 function settings(){
  const o=Object.assign({on:false,x:1530,y:142,size:80,color:0,shadow:1},T.prefs.clock)
  if(o.palette!==2){
   const col=o.color%12,row=Math.floor(o.color/12)
   const hue=[0,19,43,59,95,142,176,195,219,269,322][col-1]
   const l=(col?[89,77,64,47,32]:[100,78,51,25,0])[row]
   o.color=closest(col?light:gray,l)*cols+(col?closest(hues,hue)+1:0)
   const old=col?'hsl('+hue+',93%,'+l+'%)':'hsl(0,0%,'+l+'%)'
   if(old!==colors[o.color])o.original=old
   o.palette=2
  }
  return o
 }
 function pickColor(i){cfg.color=i;delete cfg.original}
 function color(){return cfg.original||colors[cfg.color]}
 colors.forEach((v,i)=>{
  const item=document.createElement('span')
  item.style.background=v
  item.onclick=()=>{pickColor(i);end(true)}
  grid.appendChild(item)
 })
 const clamp=(n,min,max)=>Math.max(min,Math.min(n,max))
 let cfg=settings(),before,focus=0,mode='',drag
 function scale(){root.style.transform='scale('+innerWidth/1920+','+innerHeight/1080+')'}
 scale();window.addEventListener('resize',scale)
 // The centre lines are visual aids only. Never snap or change the saved coordinates.
 function axis(el,distance,start,length,dimension){
  el.hidden=distance>20
  if(el.hidden)return
  el.style.opacity=distance<=.5?'1':'.45'
  el.style[dimension==='height'?'top':'left']=(start-45)+'px'
  el.style[dimension]=(length+90)+'px'
 }
 function position(){
  const width=digits.offsetWidth,height=digits.offsetHeight
  const right=1920-width,bottom=1080-height
  const x=clamp(cfg.x,0,right),y=clamp(cfg.y,0,bottom)
  if(mode==='move'){
   cfg.x=x;cfg.y=y
   const cx=Math.abs(x+width/2-960),cy=Math.abs(y+height/2-540)
   axis(root.children[0],cx,y,height,'height')
   axis(root.children[1],cy,x,width,'width')
  }
  digits.style.left=x+'px';digits.style.top=y+'px'
  const center=y+cfg.size/2
  root.classList.toggle('high',center>540)
  root.classList.toggle('compact',mode==='color'&&Math.abs(center-540)<235+cfg.size/2)
 }
 function update(){
  digits.style.fontSize=cfg.size+'px';digits.style.color=color();digits.style.textShadow=styles[cfg.shadow]
  text.textContent=T.date(Date.now(),'HH:mm')
  position()
 }
 T.clockState=function(){
  const s=T.status
  const show=!!mode||!!(cfg.on&&s&&s.channels&&(!s.screen||s.screen==='Seek')&&document.getElementById('splash').className==='done')
  if(show===root.hidden){root.hidden=!show;if(show)update()}
 }
 function time(){if(!root.hidden)update();setTimeout(time,60020-Date.now()%60000)}
 time()
 if(document.fonts)document.fonts.load('80px ClockTV','12:34').then(()=>{if(!root.hidden)position()})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!root.hidden)update()})
 function controls(){
  panel.hidden=!mode;palette.hidden=mode!=='color'
  root.classList.toggle('move',mode==='move')
  if(!mode)return
  if(mode==='color')for(let j=0;j<colors.length;j++)grid.children[j].className=j===cfg.color?'sel':''
  const labels=['Часы　'+(cfg.on?'Вкл':'Выкл'),'Положение','Размер　'+cfg.size+' px',
   'Цвет <em style="background:'+color()+'"></em>','Тень　'+shadows[cfg.shadow],'Готово']
  if(mode==='menu'||mode==='color'){
   panel.innerHTML=labels.map((v,i)=>'<label class="'+(i===focus?'on':'')+'">'+v+'</label>').join('')
  }else{
   const hint=mode==='move'?'<b>Стрелки</b> Двигать':mode==='size'?'Размер　'+cfg.size+' px':'Тень　'+shadows[cfg.shadow]
   panel.innerHTML='<label>'+hint+'</label><label><b>ОК</b> Сохранить</label><label><b>Назад</b> Отменить</label>'
  }
  update()
 }
 T.editClock=function(){
  cfg=settings();mode='menu';focus=0
  // Same seven font settings and base factor as Android Look. Digits have their own size.
  const index=T.prefs.o_font
  const factor=1.3*([.7,.8,.9,1,1.1,1.2,1.3][index]||1)
  panel.style.fontSize=Math.round(31*factor)+'px'
  palette.style.fontSize=Math.round(34*factor)+'px'
  root.classList.toggle('large',factor>1.5)
  document.body.classList.add('clockEdit')
  T.clockEditor(true)
  T.clockState();controls()
 }
 function end(ok){
  stopMotion()
  drag=null
  if(mode==='menu'){
   if(ok){T.prefs.clock=cfg;T.save()}else cfg=settings()
   mode='';document.body.classList.remove('clockEdit')
   T.clockEditor(false)
   T.clockState();T.repaint()
  }else{
   if(!ok)cfg=before
   mode='menu'
  }
  controls()
 }
 function choose(i){
  focus=i
  if(i===5)return end(true)
  if(!i)cfg.on=!cfg.on
  else{before=Object.assign({},cfg);mode=['','move','size','color','shadow'][i]}
  controls()
 }
 // A tap moves one pixel immediately. Further steps follow elapsed time,
 // regardless of the delay, frequency or batching of remote key repeats.
 let motion=null
 function stopMotion(){
  if(motion)cancelAnimationFrame(motion.frame)
  motion=null
 }
 function moveFrame(){
  const m=motion
  if(!m)return
  const distance=Math.floor((performance.now()-m.start)*15/1000)
  if(distance>m.travel){
   // A slow frame must not cause a large jump.
   const advance=Math.min(2,distance-m.travel)
   m.travel=distance
   adjust(m.dx*advance,m.dy*advance)
  }
  m.frame=requestAnimationFrame(moveFrame)
 }
 function moveKey(key,dx,dy){
  if(motion&&motion.key===key)return
  stopMotion()
  motion={key,dx,dy,start:performance.now(),travel:1,frame:requestAnimationFrame(moveFrame)}
  adjust(dx,dy)
 }
 function adjust(dx,dy){
  const step=dx||-dy
  if(mode==='menu'){
   if(dx)focus=(focus+dx+6)%6
   else if(focus===2||focus===4)change(focus,step)
   else if(focus===0)cfg.on=dy<0
  }else if(mode==='move'){
   cfg.x+=dx;cfg.y+=dy
   position();return
  }else if(mode==='color'){
   pickColor(cols*((Math.floor(cfg.color/cols)+dy+rows)%rows)+(cfg.color%cols+dx+cols)%cols)
  }else change(focus,step)
  controls()
 }
 function change(i,step){
  if(i===2)cfg.size=clamp(cfg.size+step*2,20,180)
  if(i===4)cfg.shadow=(cfg.shadow+step+3)%3
 }
 document.addEventListener('keydown',e=>{
  if(!mode)return
  e.preventDefault();e.stopImmediatePropagation()
  const k=e.keyCode
  if(k>=37&&k<=40){
   const dx=k===37?-1:k===39?1:0,dy=k===38?-1:k===40?1:0
   if(mode==='move'){
    if(!e.repeat&&!drag)moveKey(k,dx,dy)
   }else adjust(dx,dy)
  }else if(!e.repeat){
   if(k===13){if(mode==='menu')choose(focus);else end(true)}
   if(k===461||k===27||k===8)end(false)
  }
 },true)
 document.addEventListener('keyup',e=>{
  if(motion&&motion.key===e.keyCode)stopMotion()
 },true)
 document.addEventListener('visibilitychange',stopMotion)
 document.addEventListener('wheel',e=>{
  if(!mode)return
  e.preventDefault();e.stopImmediatePropagation()
  adjust(0,e.deltaY>0?1:-1)
 },{capture:true,passive:false})
 panel.onclick=e=>{
  let el=e.target
  if(el.tagName!=='LABEL')el=el.parentNode
  const i=Array.prototype.indexOf.call(panel.children,el)
  if(i<0)return
  if(mode==='menu')choose(i)
  else if(mode==='color'){end(true);if(i!==3)choose(i)}
  else if(i>0)end(i===1)
  else if(mode!=='move')adjust(1,0)
 }
 digits.onmousedown=e=>{
  if(mode==='menu')choose(1)
  if(mode!=='move')return
  e.preventDefault()
  stopMotion()
  drag={x:cfg.x,y:cfg.y,left:e.clientX,top:e.clientY}
 }
 window.addEventListener('mousemove',e=>{
  if(!drag)return
  cfg.x=drag.x+Math.round((e.clientX-drag.left)*1920/innerWidth)
  cfg.y=drag.y+Math.round((e.clientY-drag.top)*1080/innerHeight)
  position()
 })
 window.addEventListener('mouseup',()=>{drag=null})
 window.addEventListener('blur',()=>{stopMotion();drag=null})
})(TV)
