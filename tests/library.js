'use strict'
// Use the compiled Kotlin/JS library and the real order store. Replace only app startup.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=fs.readFileSync('app/runtime/enigma.js','utf8')
const web=fs.readFileSync('app/webos.js','utf8')
const store=web.slice(web.indexOf('function read(key)'),web.indexOf(' T.date=function'))
assert(store.includes('T.saveOrder')&&code.includes('  main();'))
const prefs={provider:'M3U',o_adult:1,channelLocks:['Old|G'],'omit:G':['Hidden|G'],
 'tv:M3U:zoom/Old|G':'1:5',favs:['Old|G'],own:JSON.stringify({Custom:['Old']})}
const stored=new Map([['e2tv',JSON.stringify(prefs)],['e2-order:G',JSON.stringify({mode:2,ids:['Old|G\u001eold']})]])
const context=vm.createContext({assert,console,TV:{keys:Object.keys,problem(){throw Error('storage')}},
 localStorage:{setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k),getItem:k=>stored.get(k)||null}})
vm.runInContext('(function(T){'+store+'})(TV)',context)
function test(){
 function call(obj,name,...args){
  const k=Object.getOwnPropertyNames(Object.getPrototypeOf(obj)).find(key=>key.startsWith(name+'_'))
  assert(k,name);return obj[k](...args)
 }
 const p=new SharedPreferences(),o=new Options(p)
 const mk=(i,n,id=String(i),g='G')=>new Channel(i,n,'https://video.invalid/'+i,g,null,id,null,0,null,null,0,emptyMap())
 let l
 const setup=(items,g='G')=>{
  l=new Library(p,o)
  call(l,'set',new Playlist(asList(items),emptyList()))
  call(l,'setGroup',g)
 }
 const run=(name,...args)=>call(l,name,...args)
 const view=()=>run('view').toArray().map(c=>c.num_1).join(',')
 const ref=c=>run('channelId',c)
 const zoom=c=>call(l.tv_1,'get','zoom/'+ref(c)).toString()
 const twin1=mk(1,'News','n'),twin2=mk(2,'News','n'),other=mk(3,'News','other')
 const old=mk(4,'Old','old'),hidden=mk(5,'Hidden'),foreign=mk(6,'Sports','s','Other')
 const items=[twin1,twin2,other,old,hidden,foreign]
 setup(items)
 assert.equal(view(),'1,2,3')
 assert.equal(run('locked',old),true)
 assert.equal(zoom(old),'[5]')
 assert.equal(run('isFav',old),true)
 assert.equal(TV.orderIDs('G')[0],ref(old))
 assert.equal(new globalThis.Set([ref(twin1),ref(twin2),ref(other)]).size,3)
 assert.equal(run('local',ref(twin2)),twin2)
 call(l.tv_1,'save','zoom/'+ref(twin2),listOf('4'))
 run('toggleFav',twin2)
 run('add',twin2,'Custom')
 run('add',foreign,'G')
 run('toggleLock',twin2)
 setup(items)
 assert.equal(zoom(twin1),'[]');assert.equal(zoom(twin2),'[4]')
 assert.equal(run('isFav',twin1),false);assert.equal(run('isFav',twin2),true)
 assert.equal(run('locked',twin1),false);assert.equal(run('locked',twin2),true)
 assert.equal(view(),'1,3,6')
 run('toggleLock',twin2)
 assert.equal(run('channelsOf','Custom').toArray()[0],twin2)
 run('drop',twin2)
 setup(items)
 assert.equal(view(),'1,3,6')
 run('toggleLock',other)
 TV.prefs.provider='XTREAM'
 run('set',new Playlist(asList(items),emptyList()))
 assert.equal(view(),'1,2,3,4,5')
 assert.equal(zoom(twin2),'[]');assert.equal(run('locked',other),false)
 assert.equal(TV.orderIDs('G').length,0)
 TV.prefs.provider='M3U'
 setup(items)
 assert.equal(view(),'1,6')
 assert.equal(run('locked',other),true)
 const order=[mk(1,'Alpha','a','Order'),mk(2,'Bravo','b','Order'),mk(3,'Charlie','c','Order'),mk(4,'Delta','d','Order')]
 setup(order,'Order')
 run('move',order[3],1)
 assert.equal(view(),'4,1,2,3')
 run('alphabet');assert.equal(view(),'1,2,3,4')
 setup(order,'Order');run('alphabet');assert.equal(view(),'4,1,2,3')
 run('alphabet');run('shuffle',true);assert.equal(view(),'4,1,2,3')
 setup(order.slice(1),'Order')
 run('move',order[2],-1);assert.equal(view(),'4,3,2')
 setup(order,'Order');assert.equal(view(),'4,1,3,2')
 console.log('OK: duplicate IDs, locks, settings, migration, provider isolation, ABC and missing channels')
}
vm.runInContext(code.replace('  main();',()=> '  ('+test.toString()+')();'),context)