'use strict'
const assert=require('node:assert/strict'),http=require('http'),zlib=require('zlib'),fs=require('fs')
process.env.E2_TEST='1'
// The webOS 4 Luna runtime uses Node 0.12.2 with --harmony. One unsupported
// loop in a provider prevents even unrelated XMLTV requests from starting.
for(const name of ['index.js','epg.js','sax.js']){
 const source=fs.readFileSync('service/'+name,'utf8')
 assert.doesNotMatch(source,/\bfor\s*\(\s*(?:(?:const|let|var)\s+)?[\w$]+\s+of\b/,name+' needs legacy Node loop syntax')
}
const {download,stamp}=require('../service/index'),E=require('../app/logic')
assert.equal(stamp("20260211100000 +0300"),Date.UTC(2026,1,11,7)/1000)
for(let i=0;i<3;i++){
 let l=E.parse(E.ilook(fs.readFileSync('app/edem'+i+'.txt','utf8'),'example.invalid','sample'),'https://example.invalid/list').list
 assert(l.length>100);assert(l[0].url.includes('/SAMPLE/'));console.log(i,l.length,'channels')
}
let c=E.parse('#EXTM3U x-tvg-url="/epg"\n#EXTINF:0 tvg-rec="7" group-title="A",Test\n/x/i.m3u8?q=1','https://example.invalid/list').list[0]
assert.equal(E.archive(c,90,120,100),c.url+'&utc=90&lutc=100')
assert.equal(E.archive({...c,mode:'fs'},90,120,100),'https://example.invalid/x/index-90-30.m3u8?q=1')
assert.equal(E.archive({...c,mode:'append',src:'&start={utc}&end={end}'},90,120,100),c.url+'&start=90&end=120')
assert.equal(E.archive(c,90,120,900000),'')
let stampNow=n=>new Date(Date.now()+n).toISOString().replace(/\D/g,'').slice(0,14)+' +0000'
let xml='<tv><channel id="1"><display-name>ТВ</display-name></channel><programme channel="1" start="'+stampNow(-80000)+'" stop="'+stampNow(80000)+'"><title>Новость &amp; спорт</title><desc><![CDATA[Обзор]]></desc></programme></tv>'
let server=http.createServer((req,res)=>{
 if(req.url==='/go'){res.writeHead(302,{Location:'/xml'});res.end()}
 else res.end(req.url==='/xml'?zlib.gzipSync(xml):'Пример')
})
function get(path,guide){return new Promise((resolve,reject)=>{let rows=[]
 let cancel=download({url:'http://127.0.0.1:'+server.address().port+path,guide},x=>rows.push(x),e=>{clearTimeout(timer);e?reject(Error(e)):resolve(rows)})
 let timer=setTimeout(cancel,4000)})}
server.listen(0,'127.0.0.1',async()=>{try{
 let r=await get('/go',true);assert.deepEqual(r[0],['1','ТВ']);assert.deepEqual(r[1].slice(3),['Новость & спорт','Обзор'])
 assert.equal(Buffer.concat((await get('/plain',false)).map(x=>Buffer.from(x,'base64'))).toString(),'Пример')
 console.log('OK: XMLTV, gzip, redirect, text, archives')
}finally{server.close()}})



// The accelerated iLook reader must preserve XML entities, CDATA,
// UTF-8 across chunk boundaries, and the same timezone handling.
const {PassThrough}=require('node:stream')
const pipe=new PassThrough(),rows=[]
let completed=0
require('../service/epg')(pipe,row=>rows.push(row),err=>{
 assert.ifError(err);completed++
 assert.equal(rows.length,2)
 assert.deepEqual(rows[1].slice(3),['Новость & спорт','Обзор'])
},Date.now()/1000,stamp,require('../service/sax'))
const body=Buffer.from(xml.replace(/<programme channel="1" start="([^"]+)" stop="([^"]+)">/,'<programme start="$1" stop="$2" channel="1">'))
for(let i=0;i<body.length;i+=7)pipe.write(body.subarray(i,i+7))
pipe.on('end',()=>assert.equal(completed,1))
pipe.end()
