'use strict';
var E2=(function(){
 function pad(x){return ('0'+x).slice(-2)}
 function norm(x){return String(x||'').toLowerCase().replace(/(?:\s+(?:fhd|hd|uhd|4k|sd))+$/i,'').replace(/[\s.:-]/g,'')}
 function attrs(line){let a={};line.replace(/([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s,]+))/g,(_,k,x,y,z)=>{a[k.toLowerCase()]=x||y||z||''});return a}
 function parse(text,base){
 let list=[],meta={},a={},name='',group='',keys=Object.create(null)
 function resolve(s){try{let u=new URL(s,base);return s&&/^https?:$/.test(u.protocol)?u.href:''}catch(e){return ''}}
 text.split(/\r?\n/).forEach(l=>{
 l=l.trim()
 if(/^#EXTM3U/i.test(l))meta=attrs(l)
 else if(/^#EXTINF:/i.test(l)){
 let i=l.search(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
 a=Object.assign({},meta,attrs(l.slice(0,i)));name=i>=0?l.slice(i+1).trim():a['tvg-name'];group=a['group-title']||''
 }else if(/^#EXTGRP:/i.test(l))group=l.slice(8).trim()
 else if(l&&l[0]!=='#'&&name){
 let url=resolve(l.split('|')[0])
 if(url){
 let key=name+'|'+group,idx=keys[key]=(keys[key]||0)+1
 list.push({url,name,group:group||'Без группы',key:key+(idx>1?'|'+idx:''),id:a['tvg-id'],alias:norm(a['tvg-name']||name),logo:resolve(a['tvg-logo']),days:+(a['catchup-days']||a['tvg-rec']||0),shift:Math.round((+a['tvg-shift']||0)*3600),mode:(a.catchup||'').toLowerCase(),src:a['catchup-source']||'',num:list.length+1})
 }
 name='';group='';a={}
 }
 })
 return {list,guide:resolve((meta['x-tvg-url']||meta['url-tvg']||'').split(',')[0])}
 }
 function archive(c,start,end,now){
 if(!c.days||start<now-c.days*86400||start>=now||end<=start)return ''
 let d=new Date(start*1000),dur=end-start,u=c.url
 let vars={utc:start,start,timestamp:now,lutc:now,now,utcend:end,end,duration:dur,offset:now-start,Y:d.getFullYear(),m:pad(d.getMonth()+1),d:pad(d.getDate()),H:pad(d.getHours()),M:pad(d.getMinutes()),S:pad(d.getSeconds())}
 function fill(t){return t.replace(/\$?\{(\w+)(?::(\d+))?\}/g,(m,k,n)=>Object.prototype.hasOwnProperty.call(vars,k)?(n?Math.floor(vars[k]/Math.max(1,+n)):vars[k]):m)}
 if(/^(fs|flussonic(-ts|-hls)?)$/.test(c.mode))return u.replace(/[^/?]+(?=\?|$)(\?.*)?$/,(_,q)=>(/(mpegts|\.ts)(\?|$)/.test(u)?'timeshift_abs-'+start+'.ts':'index-'+start+'-'+dur+'.m3u8')+(q||''))
 if(c.mode==='xc'){let m=/^(https?:\/\/[^/]+)\/(?:live\/)?([^/]+)\/([^/]+)\/(\d+)(?:\.\w+)?$/.exec(u);return m?fill(m[1]+'/timeshift/'+m[2]+'/'+m[3]+'/{duration:60}/{Y}-{m}-{d}:{H}-{M}/'+m[4]+'.ts'):''}
 if(c.src&&!/^(shift|archive|siptv)$/.test(c.mode))return (/^https?:/i.test(c.src)?'':u)+fill(c.src)
 return u+(u.indexOf('?')<0?'?':'&')+'utc='+start+'&lutc='+now
 }
 function ilook(text,host,key){return text.replace(/http:\/\/localhost\//g,'http://'+host+'/').replace(/\/00000000000000\//g,'/'+key.toUpperCase()+'/').replace(/http:\/\/(?:epg.it999.ru|epg.one)\/img/g,'https://cdn.epg.one/img')}
 function urls(s){
 if(s.type==='iLook')return ['https://cdn.epg.one/edem_epg_ico'+['3','2',''][s.set]+'.m3u8','https://cdn.epg.one/epg.xml.gz']
 if(s.type==='Xtream'){let q='?username='+encodeURIComponent(s.user)+'&password='+encodeURIComponent(s.pass),h=s.host.replace(/\/+$/,'');return [h+'/get.php'+q+'&type=m3u_plus&output=m3u8',h+'/xmltv.php'+q]}
 return [s.url,s.epg]
 }
 return {parse,pad,norm,archive,ilook,urls}
})()
if(typeof module!=='undefined')module.exports=E2
