'use strict';
// Streaming fast path for epg.one and IPTVX.ONE. The general XMLTV reader handles other providers.
const StringDecoder=require('string_decoder').StringDecoder;
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
function unescapeXML(s){
 if(s.indexOf('&')===-1)return s;
 return s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/g,(all,k)=>{
  if(k[0]!=='#')return entities[k];
  const n=k[1]==='x'?parseInt(k.slice(2),16):+k.slice(1);
  return n>=0&&n<=0x10ffff?String.fromCodePoint(n):all
 })
}
function text(s,name,limit){
 const i=s.indexOf('<'+name);
 if(i<0)return '';
 const a=s.indexOf('>',i),b=s.indexOf('</'+name+'>',a);
 if(a<0||b<=a)return '';
 const v=s.slice(a+1,b).trim();
 return (v.indexOf('<![CDATA[')===0?v.slice(9,-3):unescapeXML(v)).slice(0,limit)
}
function programmeReader(stream,emit,done,now,stamp,sax,reserve){
 const decoder=new StringDecoder('utf8'),days=Object.create(null);
 let s='',head=true,broken=false,complete=false;
 const start=reserve?now:now-5*86400,end=now+(reserve?1:3)*86400;
 function time(t){
  if(t.length!==20)return stamp(t);
  const k=t.slice(0,8)+t.slice(14);
  if(!days[k])days[k]=stamp(t.slice(0,8)+'000000'+t.slice(14));
  return days[k]+t.slice(8,10)*3600+t.slice(10,12)*60+Number(t.slice(12,14))
 }
 function channels(header){
  const parser=sax.parser(false,{lowercase:true,strictEntities:true});
  let id='',field=false,label='';
  parser.onopentag=t=>{
   if(t.name==='channel')id=t.attributes.id;
   if(id&&t.name==='display-name'){field=true;label=''}
  };
  parser.ontext=parser.oncdata=v=>{if(field)label+=v};
  parser.onclosetag=n=>{
   if(n==='display-name'&&field){emit([id,label.trim()]);field=false}
   if(n==='channel')id=''
  };
  parser.write(header+'</tv>').close()
 }
 function fail(){if(!broken){broken=true;stream.destroy();done('XMLTV')}}
 function read(b){
  if(broken||complete)return;
  s+=b;
  if(head){
   const at=s.indexOf('<programme ');
   if(at<0){if(s.length>8388608)fail();return}
   channels(s.slice(0,at));s=s.slice(at);head=false
  }
  let i=0,j;
  while((j=s.indexOf('</programme>',i))!==-1){
   const p=s.slice(i,j);i=j+12;
   const m=/<programme start="([^"]+)" stop="([^"]+)" channel="([^"]+)">/.exec(p);
   if(!m){fail();return}
   const stop=time(m[2]);if(stop<=start)continue;
   const t=time(m[1]);if(t>=end||t>=stop)continue;
   const title=text(p,'title',720);
   if(title)emit([m[3],t,stop,title,text(p,'desc',600)])
  }
  s=s.slice(i);
  if(s.indexOf('</tv>')!==-1&&s.indexOf('<programme ')===-1){
   complete=true;done();return
  }
  if(s.length>1048576)fail()
 }
 stream.on('data',buf=>{try{read(decoder.write(buf))}catch(e){fail()}});
 stream.on('end',()=>{if(!broken&&!complete){read(decoder.end());if(!complete)fail()}})
}
module.exports=programmeReader;
