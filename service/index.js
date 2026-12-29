'use strict';
// On-device service. No network listener and no persistent files.
const http=require('http'), https=require('https'), url=require('url'), zlib=require('zlib');
const sax=require('./sax');
const programmeReader=require('./epg');
const sessions=new Map();
function stamp(v){
 const a=/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-])?(\d\d)?(\d\d)?/.exec(v);
 if(!a)return 0;
 return Date.UTC(+a[1],a[2]-1,+a[3],+a[4],+a[5],+(a[6]||0))/1000-(a[7]==='-'?-1:1)*((+a[8]||0)*3600+(+a[9]||0)*60);
}
function xmlGuide(stream,emit,done,now){
 const parser=sax.createStream(false,{lowercase:true,trim:false,strictEntities:true});
 let channel='',event,field='',value='';
 parser.on('opentag',function(t){
  const a=t.attributes;
  if(t.name==='channel')channel=a.id;
  if(t.name==='programme'){
    const start=stamp(a.start),stop=stamp(a.stop);
    event=stop>now-5*86400&&start<now+3*86400&&stop>start?[a.channel,start,stop,'','']:null;
  }
  if((event&&(t.name==='title'||t.name==='desc'))||(channel&&t.name==='display-name')){field=t.name;value=''}
 });
 function append(s){if(field&&value.length<720)value+=s.slice(0,720-value.length)}
 parser.on('text',append);parser.on('cdata',append);
 parser.on('closetag',function(n){
  if(n===field){
    if(n==='display-name')emit([channel,value.trim()]);
    else if(event&&!event[n==='title'?3:4])event[n==='title'?3:4]=value.trim().slice(0,n==='title'?720:600);
    field='';
  }
  if(n==='channel')channel='';
  if(n==='programme'){if(event&&event[3])emit(event);event=null}
 });
 parser.on('error',()=>done('XMLTV'));
 parser.on('end',()=>done());stream.pipe(parser);
}
function download(p,emit,done){
 if(p.portal)return portal(p,emit,done);
 return transfer(p,emit,done)
}
// Only these portal operations can attach credentials. The app supplies a MAC
// and an optional channel command. The bearer never crosses the service bridge.
function portal(p,emit,done){
 const mac=p.portal.mac,cmd=p.portal.cmd,listing=cmd===null;
 const fail=()=>{done('portal');return ()=>{}};
 if(p.guide||typeof mac!=='string'||!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(mac)||
    !listing&&(typeof cmd!=='string'||!cmd.trim()||/[\r\n]/.test(cmd)))return fail();
 let base,endpoint;
 try{
  base=p.url.replace(/\/+$/,'').replace(/\/c$/,'');
  endpoint=url.parse(base)
 }catch(e){return fail()}
 if(!endpoint.hostname||!/^https?:$/.test(endpoint.protocol)||endpoint.auth||endpoint.search||endpoint.hash||
    /[\x00-\x20\\]/.test(base))return fail();
 const api=base+(/\.php$/.test(base)?'':/\/stalker_portal$/.test(base)?'/server/load.php':'/portal.php');
 const auth={origin:endpoint.protocol+'//'+endpoint.host,mac:encodeURIComponent(mac),token:''};
 let finished=false,cancel=null;
 function finish(err){
  if(finished)return;
  finished=true;auth.token='';
  if(cancel)cancel();
  done(err)
 }
 function call(type,action,params){
  return new Promise((resolve,reject)=>{
   if(finished)return reject();
   const chunks=[];
   const uri=api+'?type='+type+'&action='+action+(params||'')+'&JsHttpRequest=1-xml';
   cancel=transfer({url:uri,agent:p.agent},b=>chunks.push(b),err=>{
    cancel=null;
    if(err||finished)return reject();
    try{
     const reply=JSON.parse(Buffer.concat(chunks).toString('utf8'));
     if(reply&&reply.js!=null)resolve(reply.js);else reject()
    }catch(e){reject()}
   },auth)
  })
 }
 function connect(){
  auth.token='';
  return call('stb','handshake').then(stb=>{
   if(finished||!stb||typeof stb.token!=='string'||!/^[\x21-\x7e]+$/.test(stb.token))throw Error('portal');
   auth.token=stb.token;
   return call('stb','get_profile')
  })
 }
 function channels(){
  const groups=new Map();
  return call('itv','get_genres').then(genres=>{
   if(!Array.isArray(genres))throw Error('portal');
   // The webOS 4 service engine rejects for-of at parse time, before
   // the shared playlist and XMLTV handler can register with Luna.
   genres.forEach(function(g){
    if(g&&g.id!=null)groups.set(String(g.id),String(g.title||''))
   });
   return call('itv','get_all_channels')
  }).then(reply=>{
   const rows=Array.isArray(reply)?reply:reply.data;
   if(finished||!Array.isArray(rows))throw Error('portal');
   rows.forEach(function(c){
    if(!c||typeof c.cmd!=='string'||!c.cmd.trim()||c.name==null||!String(c.name).trim()||Number(c.censored)===1)return;
    emit([c.id==null?'':String(c.id),String(c.name),groups.get(String(c.tv_genre_id))||'',String(c.logo||''),c.cmd])
   })
  })
 }
 function link(){
  const encoded=encodeURIComponent(cmd).replace(/[!'()~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
  return call('itv','create_link','&cmd='+encoded+'&series=0&forced_storage=0&disable_ad=0&download=0').then(reply=>{
   const stream=typeof reply.cmd==='string'&&reply.cmd.trim().split(/\s+/).find(s=>{
    if(!/^https?:\/\//i.test(s)||/[\\\x00-\x20]/.test(s))return false;
    try{const u=url.parse(s);return !!u.hostname&&!u.auth}catch(e){return false}
   });
   if(finished||!stream)throw Error('portal');
   emit(stream)
  })
 }
 connect().then(()=>listing?channels():link().catch(()=>connect().then(link)))
  .then(()=>finish(),()=>finish('portal'));
 return ()=>finish('cancelled')
}
function transfer(p,emit,done,auth){
 const reserve=p.guide&&p.url==='https://iptvx.one/EPG_NOARCH';
 let closed=false,req,body,read=0;
 function finish(err){
  if(closed)return;
  closed=true;clearTimeout(timer);
  if(err){
   if(req)req.destroy();
   // Node 0.12's Gunzip has no destroy(). The transfer owns cleanup,
   // including XML failures in both readers.
   if(body&&typeof body.destroy==='function')body.destroy();
   else if(body&&typeof body.pause==='function')body.pause()
  }
  done(err)
 }
 const timer=setTimeout(()=>finish('timeout'),p.guide?900000:180000);
 function get(uri,left){
  try{
   const u=url.parse(uri);
   if(closed)return;
   if(!u.hostname||!/^https?:$/.test(u.protocol)||left<0)return finish('URL');
   if(reserve)u.headers={'User-Agent':'EnigmaTV/0.1'};
   else if(typeof p.agent==='string'&&p.agent&&!/[\r\n]/.test(p.agent))u.headers={'User-Agent':p.agent};
   if(auth){
    if(u.auth||u.protocol+'//'+u.host!==auth.origin)return finish('redirect');
    if(!u.headers)u.headers={};
    u.headers.Cookie='mac='+auth.mac;
    if(auth.token)u.headers.Authorization='Bearer '+auth.token
   }
   req=(u.protocol==='https:'?https:http).get(u,res=>{
    if(res.statusCode>=300&&res.statusCode<400&&res.headers.location){
     res.resume();
     try{return get(url.resolve(uri,res.headers.location),left-1)}catch(e){return finish('URL')}
    }
    if(res.statusCode!==200){res.resume();return finish('HTTP '+res.statusCode)}
    res.on('error',()=>finish('network'));
    // On webOS 4 the socket may close while a complete HTTP response
    // is still draining into Gunzip. Let the reader consume its tail.
    res.on('aborted',()=>{if(!res.complete)finish('network')});
    res.once('readable',()=>{
     const first=res.read(2);
     if(!first)return finish('empty');
     res.unshift(first);
     body=first[0]===31&&first[1]===139?res.pipe(zlib.createGunzip()):res;
     body.on('error',()=>finish('decode'));
     body.on('data',buf=>{read+=buf.length;if(read>(p.guide?512:12)*1048576)finish('size')});
     if(reserve||p.guide&&u.hostname==='cdn.epg.one'&&u.pathname==='/epg.xml.gz')programmeReader(body,emit,finish,Date.now()/1000,stamp,sax,reserve);
     else if(p.guide)xmlGuide(body,emit,finish,Date.now()/1000);
     else {body.on('data',b=>{if(!closed)emit(auth?b:b.toString('base64'))});body.on('end',()=>finish())}
    });
   });
   req.on('error',()=>finish('network'));req.setTimeout(30000,()=>finish('timeout'));
  }catch(e){finish('URL')}
 }
 get(p.url,5);return ()=>finish('cancelled')
}
function start(){
 const Service=require('webos-service'),service=new Service('ru.e2tv.webos.data');
 // Single subscribed call, bounded message batches for Luna.
 service.register('fetch',function(m){
  if(!m.isSubscription||!m.payload||typeof m.payload.url!=='string')return m.respond({returnValue:false,errorText:'subscription'});
  const sender=String(m.sender||'');
  if(sender&&sender.split(' ')[0]!=='ru.e2tv.webos'&&sender.indexOf('ru.e2tv.webos-')!==0)return m.respond({returnValue:false,errorText:'sender'});
  const id=m.uniqueToken,guide=m.payload.guide;
  let rows=[],size=0,ended=false;
  function flush(final,err){
    m.respond({returnValue:!err,errorText:err||'',subscribed:!final,rows:rows,done:final});rows=[];size=0;
  }
  flush(false);
  const cancel=download(m.payload,function(row){
    rows.push(row);size+=m.payload.portal?Buffer.byteLength(JSON.stringify(row))+1:typeof row==='string'?row.length:row[3]?row[3].length+row[4].length+64:100;
    if(size>=42000)flush(false)
  },function(err){
    ended=true;
    if(!err&&(guide||m.payload.portal&&m.payload.portal.cmd===null)){
     // webOS 4 drops queued Luna messages if the service closes the
     // subscription before the TV has consumed them. The client cancels
     // on complete. Keep the subscription until then, with a bounded wait.
     if(rows.length)flush(false)
     const complete=setTimeout(()=>{
      m.respond({returnValue:true,subscribed:true,rows:[],complete:true})
     },1200)
     const timeout=setTimeout(()=>{
      if(sessions.delete(id))flush(true)
     },15000)
     sessions.set(id,()=>{clearTimeout(complete);clearTimeout(timeout)})
     return
    }
    sessions.delete(id);flush(true,err)
  });
  if(!ended)sessions.set(id,cancel)
 },function(m){const cancel=sessions.get(m.uniqueToken);sessions.delete(m.uniqueToken);if(cancel)cancel()});
}
if(process.env.E2_TEST!=='1')start();
module.exports={stamp,xmlGuide,download};


