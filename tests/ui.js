'use strict'
const {execFileSync}=require('node:child_process')
for(const mode of ['SETUP','PLAYBACK','LEGEND','EDEM','RESERVE','ORDER','CLOCK','STATUS','CATEGORY','HINTS','MATRIX']){
 execFileSync(process.execPath,[require.resolve('./port')],{stdio:'inherit',env:{...process.env,...(mode==='HINTS'||mode==='STATUS'?{COLORS:'1',SCALE:'4',SKIN:'MX_Titanium_C'}:{}),[mode]:'1'}})
}
