import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let value, last
globalThis.__walkInHttp = async (url, init) => { last = {url,init}; return {data:value} }
const result = await build({stdin:{contents:"export {ecafeApi} from './src/shared/api/ecafeApi';export * from './src/features/walkIn/walkInIntent';export {ApiError} from './src/shared/api/httpClient'",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'http-fixture',setup(builder){
  builder.onResolve({filter:/\/httpClient$/},()=>({path:'http',namespace:'fixture'}))
  builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export class ApiError extends Error{constructor(message,statusCode,details=[],code){super(message);this.statusCode=statusCode;this.details=details;this.code=code}};export const httpClient=(...args)=>globalThis.__walkInHttp(...args);export const fetchProtectedBlob=()=>{};export const getApiOrigin=()=>"";'}))
}}]})
const api = await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))
let cases=0
const check=(actual,expected)=>{assert.deepEqual(actual,expected);cases++}
const option={tableId:10,tableNo:2,tableName:'Masa-2',capacity:4,mustVacateAt:'2026-12-06T18:00:00Z',timeZone:'Asia/Baku'}
const page=(items=[option])=>({items,pageIndex:1,totalPages:2,totalCount:21,hasPreviousPage:false,hasNextPage:true})
const controller=new AbortController()
value=page()
check((await api.ecafeApi.tableSessions.walkInTables('7',2,1,controller.signal)).items,[option])
check(last.url,'/restaurants/7/table-sessions/walk-in/tables?peopleCount=2&pageNumber=1&pageSize=20')
check(last.init.signal,controller.signal)
for(const bad of [{...option,tableId:0},{...option,capacity:1},{...option,mustVacateAt:null},{...option,mustVacateAt:'2026-12-06T18:00:00'},{...option,timeZone:''},{...option,timeZone:'Not/AZone'}]){
  value=page([bad]);await assert.rejects(api.ecafeApi.tableSessions.walkInTables('7',2,1));cases++
}
for(const bad of [{...page(),pageIndex:2},page([option,option]),page(Array.from({length:21},(_,i)=>({...option,tableId:i+1})))]){value=bad;await assert.rejects(api.ecafeApi.tableSessions.walkInTables('7',2,1));cases++}
const request=api.createWalkInIntent(option,2,false)
check(api.parseWalkInIntent(JSON.stringify(request)),request)
check(request.customerConsent,false)
const legacy={...request,customerConsent:true}
check(api.parseWalkInIntent(JSON.stringify(legacy)),legacy)
check(api.createWalkInIntent(option,2,true).customerConsent,true)
for(const patch of [{requestId:'bad'},{tableId:0},{peopleCount:0},{peopleCount:101},{peopleCount:1.5},{customerConsent:null},{customerConsent:undefined},{customerConsent:'false'},{expectedMustVacateAt:'bad'},{expectedMustVacateAt:'2026-12-06T18:00:00'}])check(api.parseWalkInIntent(JSON.stringify({...request,...patch})),null)
check(api.parseWalkInIntent('{'),null)
check(api.parseWalkInIntent(JSON.stringify({...request,waiterUserId:999,statusId:7002})),request)
value={id:22,restaurantId:7,tableId:10,peopleCount:2,reservationId:null,statusId:7001,mustVacateAt:option.mustVacateAt}
const opened=await api.ecafeApi.tableSessions.openWalkIn('7',{...request,waiterUserId:999,openedAt:'bad'},controller.signal)
check(JSON.parse(last.init.body),request)
check(last.init.signal,controller.signal)
check(last.url,'/restaurants/7/table-sessions/walk-in')
check(api.matchesWalkInSession(opened,'7',request),true)
check(api.matchesWalkInSession({...opened,statusId:7002},'7',request),true)
check(api.matchesWalkInSession({...opened,mustVacateAt:'2026-12-06T17:00:00Z'},'7',request),true)
check(api.matchesWalkInSession({...opened,mustVacateAt:'2026-12-06T19:00:00Z'},'7',request),false)
for(const count of [0,-1,101,1.5]){await assert.rejects(api.ecafeApi.tableSessions.walkInTables('7',count,1));cases++}
for(const patch of [{id:0},{restaurantId:8},{tableId:11},{peopleCount:3},{reservationId:9},{statusId:7003}])check(api.matchesWalkInSession({...opened,...patch},'7',request),false)
value={...value,statusId:7002}
check((await api.ecafeApi.tableSessions.completeWalkIn('7',22)).statusId,7002)
check(last.url,'/restaurants/7/table-sessions/22/complete-walk-in')
check(last.init.method,'POST');check(last.init.body,undefined)
check((await api.ecafeApi.tableSessions.completeWalkInForRestaurant('7',22)).statusId,7002)
check(last.url,'/restaurants/7/table-sessions/22/complete-walk-in-for-restaurant')
check(last.init.method,'POST');check(last.init.body,undefined)
for(const [code,key] of [['WalkInRequestInvalid','requestInvalid'],[5125,'requestInvalid'],['WalkInRequestConflict','conflict'],[5126,'conflict'],['WalkInTermsChanged','termsChanged'],[5127,'termsChanged'],['WalkInConsentRequired','consentRequired'],[5128,'consentRequired'],['TableAlreadyReserved','tableTaken'],[5018,'tableTaken']])check(api.walkInErrorKey(new api.ApiError('untrusted text',409,[],code)),key)
check(api.walkInErrorKey(new Error('WalkInTermsChanged')),null)
const memory=new Map()
globalThis.window={sessionStorage:{setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)||null,removeItem:k=>memory.delete(k)}}
api.saveWalkInIntent('fixture',request,'America/New_York')
check(api.readWalkInIntent('fixture'),request)
check(api.readWalkInTimeZone('fixture',request.requestId),'America/New_York')
check(api.readWalkInTimeZone('fixture','other-request'),undefined)
api.clearWalkInIntent('fixture');check(api.readWalkInIntent('fixture'),null)
memory.set('fixture',JSON.stringify(request));check(api.readWalkInIntent('fixture'),request)
memory.set('fixture',JSON.stringify(legacy));check(api.readWalkInIntent('fixture'),legacy)
delete globalThis.window
const messages=JSON.parse(fs.readFileSync('docs/walk-in-ui-messages.json','utf8'))
const workspace=JSON.parse(fs.readFileSync('docs/waiter-workspace-ui-messages.json','utf8'))
for(const lang of ['az','en','ru']){
  const catalog=JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${lang}.json`,'utf8'))
  check(Object.keys(messages[lang]),Object.keys(messages.az))
  for(const [key,text] of Object.entries(messages[lang]))check(catalog[key],text)
  check(Object.keys(workspace[lang]),Object.keys(workspace.az))
  for(const [key,text] of Object.entries(workspace[lang]))check(catalog[key],text)
}
console.log(`PASS ${cases} walk-in contract checks: query/abort, validated options, sanitized stable intent/payload, open/closed replay identity, bodyless closure, numeric/named errors and AZ/EN/RU handoff`)
