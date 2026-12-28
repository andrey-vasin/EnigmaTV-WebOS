'use strict'
// Test the actual video adapter with a fake clock and no network or hardware.
const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const code=fs.readFileSync('app/player.js','utf8')
function run(events,attempts,backups=[],archive=false){
 const history=[], timers=new Map(), listeners={}
 let id=0
 const v={style:{},volume:1,readyState:0,textTracks:[],audioTracks:[],
  play(){history.push(this.src.split('/').pop())},pause(){},
  removeAttribute(k){this[k]=''},load(){history.push('stop')}}
 const noop=()=>{}
 const TV={attempts,streamReset:noop,trouble:noop,streamTick:noop,hasSegmentRate:()=>false,
  black:noop,hideSplash:noop,streamPlaying:noop,playing:noop}
 const env={TV,window:{addEventListener:(k,cb)=>listeners[k]=cb},
  document:{hidden:false,getElementById:()=>v},navigator:{onLine:true},
  clearTimeout:k=>timers.delete(k),setTimeout:(fn,delay)=>{
   assert(delay>=0&&delay<=10000)
   timers.set(++id,fn);return id
  }}
 vm.runInNewContext(code,env)
 TV.play('https://test.invalid/main',{},archive,backups)
 for(const step of events){
  if(step==='-')env.navigator.onLine=false
  if(step==='+'){env.navigator.onLine=true;listeners.online()}
  if(step==='e')v.onerror()
  if(step==='b')for(let i=0;i<15;i++)TV.playerTick()
  if(step==='p')v.onplaying()
  if(step==='x'){v.onerror();TV.stop()}
  if(step==='z'){v.onerror();TV.play('https://test.invalid/next',{},false,[])}
  for(const [k,fn] of [...timers]){timers.delete(k);fn()}
 }
 return history
}
for(const seq of ['e','-e+','b'])assert.deepEqual(run(seq,0),['main','main'])
const reserve=['https://test.invalid/backup','https://test.invalid/last']
for(let n=0;n<=5;n++){
 const k=Math.max(1,n)+1
 assert.deepEqual(run('e'.repeat(50),n),Array(51).fill('main'))
 assert.deepEqual(run('e'.repeat(50),n,reserve),[...Array(k).fill('main'),
  ...Array(k).fill('backup'),...Array(51-2*k).fill('last')])
}
assert.deepEqual(run('epe',0,reserve),['main','main','main'])
assert.deepEqual(run('eee',0,reserve,true),['main','main','main','main'])
assert.deepEqual(run('x+',0),['main','stop'])
assert.deepEqual(run('z',0),['main','next'])
console.log('OK: live recovery, failover, offline, timeout, cancellation and archive')
