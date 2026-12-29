'use strict'
const {execFileSync}=require('node:child_process')
for(const suite of ['./recovery','./library','./portal','./guide-service'])execFileSync(process.execPath,[require.resolve(suite)],{stdio:'inherit'})
execFileSync(process.execPath,[require.resolve('./port')],{stdio:'inherit',env:{...process.env,SETUP:'1',PROVIDERS:'1'}})
execFileSync(process.execPath,[require.resolve('./port')],{stdio:'inherit',env:{...process.env,GUIDE_SCOPE:'1'}})
for(const skin of ['OttPlay Classic','Default-FHD'])
 execFileSync(process.execPath,[require.resolve('./port')],{stdio:'inherit',env:{...process.env,DESCRIPTIONS:'1',SKIN:skin}})
for(const mode of ['REMOTE','MENU_BACK','ARCHIVE_KEYS','STUDIO','CLASSIC','DEFAULT_FHD','DESCRIPTIONS','SETUP','PLAYBACK','LEGEND','EDEM','RESERVE','ORDER','CLOCK','STATUS','CATEGORY','HINTS','MATRIX']){
 execFileSync(process.execPath,[require.resolve('./port')],{stdio:'inherit',env:{...process.env,...(mode==='MENU_BACK'?{SKIN:'Crystal'}:{}),...(mode==='HINTS'||mode==='STATUS'?{COLORS:'1',SCALE:'4',SKIN:'MX_Titanium_C'}:{}),[mode]:'1'}})
}
