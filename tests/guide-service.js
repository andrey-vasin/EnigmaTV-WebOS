'use strict'
// Simulate a TV which cancels only after processing all messages.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
let fetchGuide,cancel
class Service{
 register(name,f,c){fetchGuide=f;cancel=c}
}
const timers=new Map()
const context={
 require:n=>n==='webos-service'?Service:n.startsWith('./')?require('../service/'+n.slice(2)):require(n),
 module:{},process:{env:{}},
 setTimeout(f,ms){timers.set(ms,f);return ms},
 clearTimeout(id){timers.delete(id)}
}
vm.runInNewContext(fs.readFileSync('service/index.js','utf8'),context)
context.download=(payload,emit,done)=>{
 setImmediate(()=>{
  for(let i=0;i<421;i++)emit([String(i),'ТВ'])
  done()
 })
 return ()=>{}
}
const messages=[],msg={isSubscription:true,uniqueToken:'test',sender:'ru.e2tv.webos',
 payload:{guide:true,url:'https://test.invalid'},respond:r=>messages.push(r)}
fetchGuide(msg)
setImmediate(()=>{
 assert.deepEqual(messages.map(x=>x.rows.length),[0,420,1])
 assert(messages.every(x=>x.subscribed&&!x.done&&!x.complete))
 timers.get(1200)()
 assert.equal(messages[3].complete,true)
 assert.equal(messages[3].subscribed,true)
 cancel(msg)
 assert.equal(timers.size,0)
 console.log('OK: last guide block delivered before completion, subscription released by TV')
})

// webOS 4 / Node 0.12 reports "aborted" when the socket closes with
// buffered data. Gunzip on this runtime lacks destroy().
const {EventEmitter}=require('node:events')
function drain(complete,malformed){
 const req=new EventEmitter(),res=new EventEmitter(),gunzip=new EventEmitter()
 req.destroy=req.setTimeout=gunzip.pause=()=>{}
 res.complete=complete;res.statusCode=200
 res.read=()=>Buffer.from([31,139]);res.unshift=()=>{}
 res.pipe=target=>target
 const http={get(u,cb){cb(res);return req}}
 const zlib={createGunzip:()=>gunzip}
 const sandbox={module:{},process:{env:{E2_TEST:'1'}},setTimeout,clearTimeout,
  require:n=>n==='https'?http:n==='zlib'?zlib:context.require(n)}
 vm.runInNewContext(fs.readFileSync('service/index.js','utf8'),sandbox)
 const rows=[],results=[]
 sandbox.module.exports.download({guide:true,url:'https://cdn.epg.one/epg.xml.gz'},
  r=>rows.push(r),err=>results.push(err))
 res.emit('readable')
 gunzip.emit('data',Buffer.from('<tv><channel id="1"><display-name>TV</display-name></channel><programme '))
 res.emit('aborted')
 if(complete){
  assert.equal(results.length,0)
  const stamp=offset=>new Date(Date.now()+offset).toISOString().replace(/\D/g,'').slice(0,14)+' +0000'
  gunzip.emit('data',Buffer.from(malformed?'bad></programme>':
   'start="'+stamp(-3000)+'" stop="'+stamp(60000)+'" channel="1"><title>Last</title></programme></tv>'))
  gunzip.emit('end')
  if(!malformed)assert.equal(rows[1][3],'Last')
 }
 gunzip.emit('error',new Error('late error'))
 assert.deepEqual(results,[complete?(malformed?'XMLTV':undefined):'network'])
}
drain(true,false)
drain(true,true)
drain(false,false)
console.log('OK: buffered gzip tail, invalid XML and genuine connection loss on legacy LG')
