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
 parser.on('error',()=>{stream.destroy();done('XMLTV')});
 parser.on('end',()=>done());stream.pipe(parser);
}
function download(p,emit,done){
 const reserve=p.guide&&p.url==='https://iptvx.one/EPG_NOARCH';
 let closed=false,req,body,read=0;
 function finish(err){if(!closed){closed=true;clearTimeout(timer);if(err){if(req)req.destroy();if(body)body.destroy()}done(err)}}
 const timer=setTimeout(()=>finish('timeout'),p.guide?900000:180000);
 function get(uri,left){
  try{
   const u=url.parse(uri);
   if(!u.hostname||!/^https?:$/.test(u.protocol)||left<0)return finish('URL');
   if(reserve)u.headers={'User-Agent':'EnigmaTV/0.1'};
   else if(typeof p.agent==='string'&&p.agent&&!/[\r\n]/.test(p.agent))u.headers={'User-Agent':p.agent};
   req=(u.protocol==='https:'?https:http).get(u,res=>{
    if(res.statusCode>=300&&res.statusCode<400&&res.headers.location){
     res.resume();return get(url.resolve(uri,res.headers.location),left-1)
    }
    if(res.statusCode!==200){res.resume();return finish('HTTP '+res.statusCode)}
    res.on('error',()=>finish('network'));res.on('aborted',()=>finish('network'));
    res.once('readable',()=>{
     const first=res.read(2);
     if(!first)return finish('empty');
     res.unshift(first);
     body=first[0]===31&&first[1]===139?res.pipe(zlib.createGunzip()):res;
     body.on('error',()=>finish('decode'));
     body.on('data',buf=>{read+=buf.length;if(read>(p.guide?512:12)*1048576)finish('size')});
     if(reserve||p.guide&&u.hostname==='cdn.epg.one'&&u.pathname==='/epg.xml.gz')programmeReader(body,emit,finish,Date.now()/1000,stamp,sax,reserve);
     else if(p.guide)xmlGuide(body,emit,finish,Date.now()/1000);
     else {body.on('data',b=>emit(b.toString('base64')));body.on('end',()=>finish())}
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
  let rows=[],size=0;
  function flush(final,err){
    m.respond({returnValue:!err,errorText:err||'',subscribed:!final,rows:rows,done:final});rows=[];size=0;
  }
  flush(false);
  const cancel=download(m.payload,function(row){
    rows.push(row);size+=typeof row==='string'?row.length:row[3]?row[3].length+row[4].length+64:100;
    if(size>=42000)flush(false)
  },function(err){
    if(!err&&guide){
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
  sessions.set(id,cancel)
 },function(m){const cancel=sessions.get(m.uniqueToken);sessions.delete(m.uniqueToken);if(cancel)cancel()});
}
if(process.env.E2_TEST!=='1')start();
module.exports={stamp,xmlGuide,download};


