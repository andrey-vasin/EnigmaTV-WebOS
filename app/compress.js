'use strict'
importScripts('runtime/fflate.js')
self.onmessage=function(e){
 const bytes=fflate.deflateSync(fflate.strToU8(JSON.stringify(e.data.payload)),{level:2})
 self.postMessage({id:e.data.id,bytes},[bytes.buffer])
}
