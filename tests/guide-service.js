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
