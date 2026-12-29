'use strict'
const {execFileSync}=require('node:child_process')
for(const suite of ['./recovery','./library'])execFileSync(process.execPath,[require.resolve(suite)],{stdio:'inherit'})
execFileSync(process.execPath,[require.resolve('./port')],{stdio:'inherit',env:{...process.env,DESCRIPTIONS:'1',SKIN:'OttPlay Classic'}})
for(const mode of ['REMOTE','MENU_BACK','ARCHIVE_KEYS','STUDIO','CLASSIC','DESCRIPTIONS','SETUP','PLAYBACK','LEGEND','EDEM','RESERVE','ORDER','CLOCK','STATUS','CATEGORY','HINTS','MATRIX']){
 execFileSync(process.execPath,[require.resolve('./port')],{stdio:'inherit',env:{...process.env,...(mode==='MENU_BACK'?{SKIN:'Crystal'}:{}),...(mode==='HINTS'||mode==='STATUS'?{COLORS:'1',SCALE:'4',SKIN:'MX_Titanium_C'}:{}),[mode]:'1'}})
}
