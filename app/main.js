'use strict';
(function(){
const $=id=>document.getElementById(id),tv=$('tv'),v=$('video'),panel=$('panel'),bar=$('bar'),dialog=$('dialog'),entry=$('entry'),now=()=>Math.floor(Date.now()/1000),pad=E2.pad
let cfg={skin:'MX_Titanium_C',fav:[],hidden:[],history:[],names:{},pins:[],alarms:[],rows:12,info:5,shift:0,preview:true,aspect:'contain',icons:true,progress:true,source:null}
try{Object.assign(cfg,JSON.parse(localStorage.e2||'{}'))}catch(e){}
function save(){try{localStorage.e2=JSON.stringify(cfg)}catch(e){toast('Телевизор не сохранил настройки')}}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
let toastTimer,barTimer,retry,watch,digitTimer,sleepTimer,callback,serial=0,attempt=0,playing=null,archive=null,offset=0,previous=null,group='',draft,openPin=false,digits='',moving='',stack=[],all=[],guide={},aliases={},epoch=0,requests=[],skin,loading=false
const top=()=>stack[stack.length-1],label=c=>cfg.names[c.key]||c.name,byKey=k=>all.find(c=>c.key===k),fav=c=>cfg.fav.indexOf(c.key)>=0,locked=c=>!openPin&&cfg.pin&&(cfg.pins.indexOf(c.key)>=0||/взросл|xxx|18\+|adult|эротик|дорослі/i.test(c.group+' '+c.name))
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;toastTimer=setTimeout(()=>$('toast').textContent='',4500)}
function scale(){tv.style.transform='scale('+innerWidth/1920+','+innerHeight/1080+')'}
window.onresize=scale;scale()
function theme(){
 skin=SKINS.find(s=>s.name===cfg.skin)||SKINS[0]
 let font=$('font')||document.createElement('style');font.id='font';font.textContent=skin.font?'@font-face{font-family:theme;src:url("'+skin.font+'")}':'';document.head.appendChild(font)
 Object.keys(skin).forEach(k=>tv.style.setProperty('--'+k,skin[k]))
 tv.style.setProperty('--art',skin.bar?'url("'+skin.bar+'")':'none')
 tv.style.setProperty('--menuart',skin.menu?'url("'+skin.menu+'")':'none')
 v.style.objectFit=cfg.aspect
}
function ask(title,value,secret,cb){callback=cb;$('label').textContent=title;entry.type=secret?'password':'text';entry.value=value||'';dialog.hidden=false;entry.focus();entry.select()}
function cancel(){entry.blur();entry.value='';dialog.hidden=true}
$('cancel').onclick=cancel;dialog.onsubmit=e=>{e.preventDefault();let x=entry.value.trim();cancel();callback(x)}
function unlock(cb){ask('PIN-код','',true,x=>{if(x!==cfg.pin)return toast('Неверный PIN');openPin=true;cb()})}
function fetchData(url,isGuide,row,done){
 let b,finished=false,id=epoch
 function finish(err){if(finished)return;finished=true;requests=requests.filter(r=>r!==stop);if(b)try{b.cancel()}catch(e){}if(id===epoch)done(err)}
 function stop(){finish('cancel')}
 try{
 b=new window.WebOSServiceBridge();requests.push(stop)
 b.onservicecallback=raw=>{
 if(finished||id!==epoch)return
 try{let r=JSON.parse(raw);if(!r.returnValue)return finish('service');(r.rows||[]).forEach(row);if(r.done)finish()}catch(e){finish('data')}
 }
 b.call('luna://ru.e2tv.webos.data/fetch',JSON.stringify({subscribe:true,guide:isGuide,url}))
 }catch(e){finish('service')}
}
function guideLoad(url){
 if(!url)return
 let g=Object.create(null),a=Object.create(null),ids=new Set(all.map(c=>c.id)),names=new Set(all.map(c=>c.alias)),count=0
 loading=true
 fetchData(url,true,r=>{
 if(r.length===2){let n=E2.norm(r[1]);if(names.has(n)){a[n]=r[0];ids.add(r[0])}}
 else if(ids.has(r[0])&&count<180000){(g[r[0]]||(g[r[0]]=[])).push(r);count++}
 },err=>{
 loading=false
 if(err||!count)return toast('Не удалось загрузить телепрограмму')
 Object.keys(g).forEach(k=>g[k].sort((a,b)=>a[1]-b[1]))
 guide=g;aliases=a;draw();if(!stack.length)info()
 })
}
function reset(){epoch++;requests.slice().forEach(fn=>fn());guide=Object.create(null);aliases=Object.create(null);loading=false;all=[];group='';previous=null;playing=null;archive=null;stopVideo();$('blank').hidden=false}
function load(s){
 reset();stack=[];draw();toast('Загрузка каналов…')
 let urls=E2.urls(s),parts=[],id=epoch
 function receive(text,fallback){
 if(id!==epoch)return
 let pl=E2.parse(s.type==='iLook'?E2.ilook(text,s.host||'sewv654wfcsdwfi87fwvgbngh.siauliairsavlt.pw',s.key):text,urls[0])
 if(!pl.list.length)return failure()
 all=pl.list
 if(JSON.stringify(s)!==JSON.stringify(cfg.source)){cfg.last='';cfg.history=[];cfg.fav=[];cfg.hidden=[];cfg.names={};cfg.alarms=[];cfg.pins=[];openPin=false}
 cfg.source=s;save()
 let first=byKey(cfg.last);if(!first||locked(first)||hidden(first))first=all.find(c=>!locked(c)&&!hidden(c))
 if(first)tune(first);else menu()
 if(fallback)toast('iLook · встроенный список каналов')
 guideLoad(urls[1]||pl.guide)
 }
 function failure(){toast('Список недоступен. Проверьте адрес и доступ');providers()}
 fetchData(urls[0],false,x=>parts.push(atob(x)),err=>{
 if(!err){
 let data=parts.join(''),bytes=new Uint8Array(data.length)
 for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i)
 let text=new TextDecoder().decode(bytes);if(text.indexOf('\ufffd')!==-1)text=new TextDecoder('windows-1251').decode(bytes)
 if(/#EXTINF/i.test(text))return receive(text,false)
 }
 if(s.type!=='iLook')return failure()
 let xhr=new XMLHttpRequest();xhr.open('GET','edem'+s.set+'.txt');xhr.onload=()=>receive(xhr.responseText,true);xhr.onerror=()=>{if(id===epoch)failure()};xhr.send()
 })
}
function providers(){stack=[];show('Источники',()=>['iLook','M3U','Xtream'].map((type,i)=>item(['iLook / Edem','Плейлист M3U','Xtream Codes'][i],()=>{draft=Object.assign({type,set:0},cfg.source&&cfg.source.type===type?cfg.source:{});sourceForm()},['Ключ доступа','Ссылка на список','Сервер и пароль'][i])))}
function sourceForm(){show(draft.type,()=>{
 let s=draft,rows=[]
 function field(k,name,optional){
 rows.push(item(name,()=>ask(name,s[k],true,x=>{
 if(k==='host'&&s.type==='iLook'){let m=/^https?:\/\/([^/]+)(?:\/iptv\/([^/]+))?/.exec(x);if(m){x=m[1];if(m[2])s.key=m[2]}}
 s[k]=x;draw()}),s[k]?'••••••':optional?'Необязательно':'Ввести'))}
 if(s.type==='iLook'){field('key','Ключ доступа');rows.push(item('Вид списка',()=>{s.set=(s.set+1)%3;draw()},['Упорядоченный','По темам','Обычный'][s.set]));field('host','Сервер или ссылка на канал',true)}
 if(s.type==='M3U'){field('url','Адрес M3U');field('epg','Адрес XMLTV',true)}
 if(s.type==='Xtream'){field('host','Сервер с http:// или https://');field('user','Логин');field('pass','Пароль')}
 rows.push(item('Подключить',()=>{
 if(s.type==='iLook'&&(!s.key||s.host&&!/^[\w.:-]+$/.test(s.host))||s.type==='Xtream'&&(!s.user||!s.pass)||!/^https?:\/\/[^/]+/i.test(E2.urls(s)[0]||''))return toast('Проверьте заполнение полей')
 load(s)
 }))
 return rows})}
function clock(t){let d=new Date(t*1000);return pad(d.getHours())+':'+pad(d.getMinutes())}
function day(t){let d=new Date(t*1000);return pad(d.getDate())+'.'+pad(d.getMonth()+1)}
function events(c){return c&&(guide[c.id]||guide[aliases[c.alias]])||[]}
function shift(c){return c.shift+cfg.shift*3600}
function current(c){let a=events(c),t=now()-shift(c),l=0,h=a.length;while(l<h){let i=(l+h)>>1;if(a[i][1]<=t)l=i+1;else h=i}return l&&a[l-1][2]>t?a[l-1]:null}
function progress(c,e,t){return !e||!cfg.progress?'':'<div class="rail"><i style="width:'+Math.min(100,Math.max(0,100*(t-e[1]-shift(c))/(e[2]-e[1])))+'%"></i></div>'}
function eventText(c,e){return e?clock(e[1]+shift(c))+' – '+clock(e[2]+shift(c))+'   '+e[3]:loading?'Загрузка программы…':'Нет программы'}
function info(){
 if(!playing||stack.length)return
 let c=playing,e=archive||current(c),t=archive?offset+Math.floor(v.currentTime||0):now(),next=e&&events(c)[events(c).indexOf(e)+1]
 bar.innerHTML='<header>'+c.num+'　'+esc(label(c))+'<b>'+ (archive?'Архив · '+day(t)+' '+clock(t):'Эфир · '+clock(t))+'</b></header>'+esc(eventText(c,e))+progress(c,e,t)+'<small>'+esc(next?eventText(c,next):'')+'</small>'
 clearTimeout(barTimer);barTimer=setTimeout(()=>bar.innerHTML='',cfg.info*1000)
}
function stopVideo(){serial++;clearTimeout(retry);clearTimeout(watch);v.onerror=v.onended=v.onplaying=null;v.pause();v.removeAttribute('src');v.load()}
function stream(url){
 stopVideo();let token=serial,failed=false
 function fail(){if(token!==serial||failed)return;failed=true;clearTimeout(watch)
 if(++attempt>2)return toast('Поток недоступен или формат не поддерживается')
 toast('Повтор подключения…');retry=setTimeout(()=>stream(url),2500)}
 v.onerror=fail;v.onplaying=()=>{clearTimeout(watch);clearTimeout(retry);failed=false;attempt=0;$('blank').hidden=true}
 v.onended=()=>{if(archive)adjacent(1);else fail()}
 watch=setTimeout(fail,20000)
 v.src=url;play()
}
function play(){let p=v.play();if(p&&p.catch)p.catch(()=>{})}
function tune(c,e,t){
 if(!c)return
 if(locked(c))return unlock(()=>tune(c,e,t))
 let u=c.url;if(e){offset=Math.floor(t||e[1]+shift(c));u=E2.archive(c,offset,e[2]+shift(c),now());if(!/^https?:\/\//i.test(u))return toast('Запись недоступна')}
 if(playing!==c)previous=playing
 playing=c;archive=e||null;attempt=0;cfg.last=c.key;cfg.history=[c.key].concat(cfg.history.filter(k=>k!==c.key)).slice(0,40);save()
 close();toast('');stream(u);info()
}
function adjacent(n){if(!archive)return;let a=events(playing),e=a[a.indexOf(archive)+n];if(e&&e[1]+shift(playing)<now())tune(playing,e);else if(n>0)tune(playing)}
function seek(n){if(!playing)return;let e=archive||current(playing)
 if(!e||!playing.days)return toast('Архив недоступен')
 let t=(archive?offset+Math.floor(v.currentTime||0):now())+n
 if(t>=now())return tune(playing)
 if(t>=e[2]+shift(playing))return adjacent(1)
 tune(playing,e,Math.max(e[1]+shift(playing),t))}
function pause(){if(v.paused)play();else v.pause();info()}

function item(name,act,detail,c,e){return {name,act,detail,c,e}}
function show(title,rows,pos,kind){stack.push({title,rows,pos:Math.max(0,pos||0),kind});draw()}
function close(){stack=[];moving='';draw()}
function back(){
 if(!dialog.hidden)return cancel()
 if(moving){moving='';draw();return}
 if(stack.length){if(stack.length===1&&!playing){if(all.length&&top().title==='Источники')return menu();return exitApp()}stack.pop();draw();return}
 if(bar.innerHTML){bar.innerHTML='';return}
 if(archive)return show('Вернуться в эфир?',()=>[item('Продолжить запись',close),item('В эфир',()=>tune(playing))])
 exitApp()
}
function exitApp(){if(window.webOS&&window.webOS.platformBack)window.webOS.platformBack();else window.close()}
function hidden(c){return cfg.hidden.indexOf(c.key)>=0}
function change(arr,k){let i=arr.indexOf(k);if(i<0)arr.push(k);else arr.splice(i,1);save();draw()}
function pool(){
 let a=group==='★'?cfg.fav.map(byKey):group==='↺'?cfg.history.map(byKey):all.filter(c=>!group||c.group===group)
 return a.filter(c=>c&&!hidden(c))
}
function zap(n){let a=pool();if(!a.length)return;let i=a.indexOf(playing);tune(a[(i<0?0:(i+n+a.length)%a.length)])}
function row(c){return item(label(c),()=>tune(c),'',c)}
function channels(){
 close();show(group==='★'?'Избранное':group==='↺'?'История':group||'Все каналы',()=>pool().map(row),pool().indexOf(playing),'list')
}
function groups(){show('Группы',()=>['','★','↺'].concat(Array.from(new Set(all.map(c=>c.group)))).map((g,i)=>item(['Все каналы','★ Избранное','История'][i]||g,()=>{group=g;channels()},g===group?'✓':'')))}
function edit(c){
 if(!c)return
 if(locked(c))return unlock(()=>edit(c))
 show(label(c),()=>{
 let rows=[item(fav(c)?'Убрать из избранного':'В избранное',()=>{change(cfg.fav,c.key);back()}),item('Телепрограмма',()=>epg(c)),item('Переименовать',()=>ask('Название канала',label(c),false,x=>{cfg.names[c.key]=x;save();back()})),item('Скрыть канал',()=>{change(cfg.hidden,c.key);back()})]
 if(cfg.pin)rows.push(item(cfg.pins.indexOf(c.key)<0?'Заблокировать':'Снять блокировку',()=>{change(cfg.pins,c.key);back()}))
 if(group==='★'&&fav(c))rows.push(item('Переместить в избранном',()=>{back();moving=c.key;draw()}))
 return rows})
}
function eventRow(c,e){
 let t=e[1]+shift(c)
 return item(day(t)+'   '+clock(t)+'   '+e[3],()=>{
 if(t>now()){
 let a=cfg.alarms.findIndex(x=>x.t===t&&x.k===c.key)
 if(a<0)cfg.alarms.push({t,k:c.key,title:e[3]});else cfg.alarms.splice(a,1)
 save();toast(a<0?'Напоминание установлено':'Напоминание удалено');draw()
 }else if(c.days&&t>now()-c.days*86400)tune(c,e)
 else if(e[2]+shift(c)>now())tune(c)
 else toast('Архив недоступен')
 },t>now()?(cfg.alarms.some(x=>x.t===t&&x.k===c.key)?'✓ Напомнить':'Напомнить'):t>now()-c.days*86400?'▶ Архив':e[2]+shift(c)>now()?'Эфир':'',c,e)
}
function epg(c){
 if(!c)return
 if(locked(c))return unlock(()=>epg(c))
 show(label(c),()=>events(c).map(e=>eventRow(c,e)),events(c).indexOf(current(c)),'guide')
}
function search(){ask('Найти канал или передачу','',false,q=>{
 if(!q)return
 q=q.toLowerCase();let rows=[]
 all.forEach(c=>{if(!hidden(c)&&label(c).toLowerCase().indexOf(q)>=0)rows.push(row(c))})
 all.forEach(c=>{if(!locked(c)&&!hidden(c)&&rows.length<500)events(c).forEach(e=>{if(rows.length<500&&e[3].toLowerCase().indexOf(q)>=0)rows.push(eventRow(c,e))})})
 show('Поиск · '+q,()=>rows,0,'search')
})}
function menu(){
 stack=[];show('Главное меню',()=>[
 item('Список каналов',channels),item('Группы каналов',groups),item('Телепрограмма и архив',()=>epg(playing)),item('Избранное',()=>{group='★';channels()}),
 item('Поиск',search),item('История',()=>{group='↺';channels()}),item('Напоминания',()=>show('Напоминания',()=>cfg.alarms.map(a=>item(day(a.t)+' '+clock(a.t)+'   '+a.title,()=>{change(cfg.alarms,a)},'Удалить')))),
 item('Настройки',settings),item('Обновить список и программу',()=>load(cfg.source)),item('Источник',providers,cfg.source.type),item('Выход',exitApp)])
}
function tracks(audio){let tracks=audio?v.audioTracks:v.textTracks
 if(!tracks||!tracks.length)return toast('Плеер не предоставил дорожки')
 show(audio?'Звуковая дорожка':'Субтитры',()=>{
 let a=Array.from(tracks),idx=a.findIndex(t=>audio?t.enabled:t.mode==='showing')
 if(!audio)a.push(null)
 return a.map((t,i)=>item(t?t.label||t.language||'Дорожка '+(i+1):'Выключены',()=>{a.forEach(k=>{if(k){if(audio)k.enabled=k===t;else k.mode=k===t?'showing':'disabled'}});back()},(t?idx===i:idx<0)?'✓':''))
 })}
function settings(){show('Настройки',()=>{
 function cycle(name,k,values,labels){let i=values.indexOf(cfg[k]);return item(name,()=>{cfg[k]=values[(i+1)%values.length];save();theme();draw()},labels?labels[i]:cfg[k])}
 function toggle(name,k){return cycle(name,k,[true,false],['Да','Нет'])}
 return [
 item('Оформление',()=>show('Оформление',()=>SKINS.map(s=>item(s.name,()=>{cfg.skin=s.name;theme();save();draw()},s===skin?'✓':'')),SKINS.indexOf(skin)),skin.name),
 cycle('Строк в списке','rows',[8,10,12,14,16]),cycle('Время показа инфопанели, с','info',[3,5,7,10,15]),toggle('Предпросмотр','preview'),toggle('Логотипы','icons'),toggle('Прогресс передачи','progress'),
 cycle('Сдвиг программы, ч','shift',Array.from({length:27},(_,i)=>i-12)),cycle('Формат экрана','aspect',['contain','cover','fill'],['Оригинал','Обрезать','Растянуть']),
 item('Звук',()=>tracks(true)),item('Субтитры',()=>tracks(false)),
 item('Таймер сна',()=>show('Таймер сна',()=>[0,15,30,45,60,90,120].map(n=>item(n?n+' мин':'Отключить',()=>{clearTimeout(sleepTimer);if(n)sleepTimer=setTimeout(()=>{v.pause();exitApp()},n*60000);back();toast(n?'Выход через '+n+' мин':'Таймер отключён')})))),
 item('Скрытые каналы',()=>show('Скрытые каналы',()=>all.filter(hidden).map(c=>item(label(c),()=>change(cfg.hidden,c.key),'Вернуть')))),
 item('Родительский контроль',()=>{let set=()=>ask('Новый PIN · пустое поле отключит защиту','',true,x=>{if(x&&!/^\d{4,8}$/.test(x))return toast('Введите от 4 до 8 цифр');cfg.pin=x;openPin=false;save();draw()});if(cfg.pin)unlock(set);else set()},cfg.pin?'Вкл':'Выкл')]
})}
function draw(){
 let p=top();panel.innerHTML='';bar.innerHTML=''
 v.className=p&&p.kind&&cfg.preview?'inset':''
 if(!p)return
 let rows=p.items=p.rows();p.pos=Math.max(0,Math.min(p.pos,rows.length-1))
 let n=p.kind?cfg.rows:11,start=Math.floor(p.pos/n)*n,sel=rows[p.pos],c=sel&&sel.c,e=c&&!locked(c)&&(sel.e||current(c))
 let html='<section class="'+(p.kind?'wide':'compact')+'"><header><b>'+clock(now())+'</b><span data-back>‹</span> '+esc(p.title)+'</header><article>'
 rows.slice(start,start+n).forEach((r,j)=>{
 let i=start+j,ch=r.c,channel=ch&&!r.e,event=channel&&!locked(ch)&&current(ch)
 html+='<div data-idx="'+i+'" class="row '+(i===p.pos?'selected':'')+'" style="height:'+Math.floor(786/n)+'px;font-size:'+Math.min(35,Math.floor(440/n))+'px">'
 if(channel)html+='<em>'+ch.num+'</em>'+(cfg.icons?'<i>'+(ch.logo?'<img src="'+esc(ch.logo)+'">':'')+'</i>':'')
 html+='<span>'+esc((channel?(fav(ch)?'★ ':'')+(locked(ch)?'🔒 ':''):'')+r.name)+'</span>'
 if(channel)html+='<small>'+esc(event?event[3]:'')+progress(ch,event,now())+'</small>'
 else if(r.detail!==undefined)html+='<strong>'+esc(r.detail)+'</strong>'
 html+='</div>'
 })
 html+='</article>'
 if(!rows.length)html+='<aside>'+(loading?'Загрузка программы…':'Список пуст')+'</aside>'
 if(p.kind)html+='<div class="detail"><small>'+esc(c?label(c):'Enigma TV')+'</small><h2>'+esc(c?locked(c)?'Требуется PIN':eventText(c,e):'')+'</h2>'+esc(e?e[4]:'')+'</div>'
 html+='<footer><b>'+(rows.length?p.pos+1:0)+' / '+rows.length+'</b>'+(moving?'↑ ↓ Переместить　 OK Готово':p.kind==='list'?'← Группы　 → Программа　 Удерживать OK — действия':p.kind==='guide'?'← → Сутки　 OK Смотреть / напомнить':'OK Выбрать　　 Назад')+'</footer></section>'
 panel.innerHTML=html
}
function move(n){
 let p=top();if(!p)return zap(-n)
 let len=p.items.length;if(!len)return
 let j=(p.pos+n%len+len)%len
 if(moving){let to=cfg.fav.indexOf(p.items[j].c.key);cfg.fav.splice(cfg.fav.indexOf(moving),1);cfg.fav.splice(to,0,moving);save()}
 p.pos=j;draw()
}
function ok(long){
 let p=top(),r=p&&p.items[p.pos]
 if(moving){moving='';draw();return}
 if(!p){if(playing)long?menu():channels();return}
 if(r){if(long&&r.c&&!r.e)edit(r.c);else r.act()}
}

let hold=null,held=false
function button(k){
 if(k===461||k===27||k===8)return back()
 if(!all.length&&!top())return
 let p=top(),r=p&&p.items[p.pos],c=r&&r.c||playing
 if(k===38||k===40)return move(k===38?-1:1)
 if([33,34,427,428].indexOf(k)>=0){let n=k===33||k===427?-1:1;return p?move(n*(p.kind?cfg.rows:11)):zap(-n)}
 if(p){
 if(p.kind==='guide'&&r&&(k===37||k===39)){
 let target=r.e[1]+(k===37?-1:1)*86400,i=p.items.findIndex(x=>x.e[2]>target)
 p.pos=i<0?p.items.length-1:i;draw();return
 }
 if(k===37)return p.kind==='list'?groups():back()
 if(k===39)return p.kind==='list'&&c?epg(c):ok(false)
 if(!p.kind)return
 }
 if(!c)return
 if(k===403||k===458)return epg(c)
 if(k===404)return epg(c)
 if(k===405||k===77)return menu()
 if(k===406)return groups()
 if(p)return
 if(k===37)return menu()
 if(k===39||k===457)return info()
 if(k===19||k===32||k===10252)return pause()
 if(k===415)return play()
 if(k===413)return archive?tune(c):v.pause()
 if(k===412||k===417)return seek(k===412?-30:30)
 if(k>=48&&k<=57){
 let n=k-48
 if(archive){if(!n)return pause();if(n===8)return tune(c);if(n===2||n===5)return adjacent(n===2?-1:1);return seek([0,-15,0,15,-180,0,180,-600,0,600][n])}
 if(!digits&&!n)return tune(previous)
 digits=(digits+n).slice(-4);toast(digits);clearTimeout(digitTimer)
 digitTimer=setTimeout(()=>{let ch=all[Number(digits)-1];digits='';if(ch&&!hidden(ch))tune(ch);else toast('Нет такого канала')},1300)
 }
}
document.onkeydown=e=>{
 let k=e.keyCode
 if(!dialog.hidden){if(k===461||k===27){e.preventDefault();cancel()}return}
 if(k===13){e.preventDefault();if(!hold&&!e.repeat){held=false;hold=setTimeout(()=>{held=true;ok(true)},620)}return}
 if([8,19,27,32,33,34,37,38,39,40,77,403,404,405,406,412,413,415,417,427,428,457,458,461,10252].indexOf(k)>=0||k>=48&&k<=57){e.preventDefault();button(k)}
}
document.onkeyup=e=>{if(e.keyCode===13&&hold){clearTimeout(hold);hold=null;if(!held&&dialog.hidden)ok(false)}}
panel.onclick=e=>{
 let el=e.target.closest('[data-idx]');if(el&&top()){top().pos=Number(el.dataset.idx);ok(false)}
 else if(e.target.closest('[data-back]'))back()
}
panel.onmousemove=e=>{let el=e.target.closest('[data-idx]');if(el&&top()&&top().pos!==+el.dataset.idx&&!moving){let old=panel.querySelector('.selected');if(old)old.classList.remove('selected');el.classList.add('selected');top().pos=+el.dataset.idx}}
v.onclick=()=>{if(top())close();else if(playing)channels()}
bar.onclick=()=>epg(playing)
document.onwheel=e=>{if(dialog.hidden){e.preventDefault();move(e.deltaY>0?1:-1)}}
document.addEventListener('visibilitychange',()=>{if(document.hidden){v.pause();openPin=false}else if(playing&&!locked(playing))play()})
setInterval(()=>{
 let t=now(),due=cfg.alarms.filter(x=>x.t<=t)
 if(due.length){cfg.alarms=cfg.alarms.filter(x=>x.t>t);save();let a=due[due.length-1],c=byKey(a.k);if(c&&t-a.t<60)toast(label(c)+' · '+a.title)}
},5000)
setInterval(()=>{if(top()&&dialog.hidden)draw()},60000)
theme();if(cfg.source)load(cfg.source);else providers()
})()

