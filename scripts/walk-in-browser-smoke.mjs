import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin='https://walk-in.test',dist=path.resolve('dist'),shots=path.resolve(process.env.WALK_IN_OUTPUT || path.join(dist,'walk-in'))
fs.mkdirSync(shots,{recursive:true})
const stamp='2026-12-05T10:00:00Z',deadline='2026-12-06T18:00:00Z'
const messages=JSON.parse(fs.readFileSync('docs/walk-in-ui-messages.json','utf8'))
let cases=0
const check=(a,b,description)=>{assert.deepEqual(a,b,description);cases++}
const until=async predicate=>{const end=Date.now()+10000;while(!predicate()){assert.ok(Date.now()<end,'mock event timed out');await new Promise(r=>setTimeout(r,10))}}
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})})
async function fixture(role=4,language='az'){
 const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 const state={userId:'42',sid:'walk-in-session-a',restaurantId:1,role,timeZone:'Asia/Baku',requests:[],opens:[],closed:0,open:false,phase:0,paid:false,payment:null,closeMode:'success',openMode:'success',listMode:'success',listDelay:0,openDelay:0,closeDelay:0,deadline,listPages:2,errors:[]}
 const token=()=>`header.${Buffer.from(JSON.stringify({userId:state.userId,name:'QA',surname:'Waiter',roleId:String(state.globalRole||state.role),restaurantId:String(state.restaurantId),restaurantRoles:[`${state.restaurantId}:${state.role}`],sessionId:state.sid,sessionVersion:1,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')}.signature`
 const session=(statusId=7001)=>({id:22,restaurantId:state.restaurantId,tableId:10,tableNo:2,tableName:'Masa-2',tableCapacity:4,statusId,reservationId:null,customerName:null,peopleCount:2,openedAt:stamp,mustVacateAt:state.deadline,requiresCloseReview:false,closeReviewDueAt:null,closeReviewConfirmedAt:null,timeZone:'Asia/Baku',readyOrderCount:0,unsentOrderCount:state.phase===2001?1:0})
 const order=()=>({id:501,restaurantId:1,tableId:10,tableSessionId:22,reservationId:null,waiterUserId:42,sourceId:2,statusId:state.phase,openedAt:stamp,sentToKitchenAt:state.phase>=2002?stamp:null,servedAt:state.phase===2005?stamp:null,canMarkServed:state.phase===2004,subtotal:5,items:[{id:1,itemId:1,name:'Tea',quantity:1,unitPrice:5,lineTotal:5}]})
 const response=(route,data)=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data})})
 const failure=(route,code,status=409)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify({code,message:status===503?'Temporary test failure':''})})
 await context.addInitScript(()=>localStorage.setItem('ecafe.activeProfile.42','1:4'))
 await context.routeWebSocket('**',ws=>ws.close())
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname
  if(u.origin!==origin)return route.abort()
  if(!p.startsWith('/api/v1/')){
   const file=path.join(dist,!path.extname(p)?'index.html':p.slice(1))
   if(!file.startsWith(dist)||!fs.existsSync(file))return route.fulfill({status:404,body:''})
   return route.fulfill({status:200,body:fs.readFileSync(file),contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream'})
  }
  state.requests.push({path:p,method:req.method(),headers:req.headers(),body:req.postData()})
  if(p.endsWith('/user/refresh')||p.endsWith('/user/login'))return response(route,{accessToken:token()})
  if(p.endsWith('/user/logout'))return route.fulfill({status:204})
  if(p==='/api/v1/profile')return response(route,{userId:state.userId,name:'QA',surname:'Waiter',roleId:state.globalRole||state.role,restaurantId:state.restaurantId,isActive:true,profiles:state.role===5||state.role===1?[]:[{restaurantId:state.restaurantId,restaurantName:'QA Restaurant',roleId:state.role,roleName:'Waiter',isActive:true}]})
  if(p.endsWith('/localization/preference'))return response(route,{language})
  if(p.includes('/localization/dictionaries/'))return response(route,{language,version:'fixture',messages:{}})
  if(p.endsWith('/announcements/pending'))return response(route,{roleId:state.role,restaurantId:state.restaurantId,items:[],hasMore:false})
  if(p.endsWith('/notifications/paged'))return response(route,{items:[],pageIndex:1,totalPages:0,totalCount:0,hasPreviousPage:false,hasNextPage:false})
  if(p.endsWith('/unread-count'))return response(route,{count:0})
  if(p.endsWith('/restaurants/getAll'))return response(route,[{id:1,name:'QA Restaurant',location:'Baku',hasActiveContract:true,isActive:true}])
  if(p.endsWith('/table-sessions/walk-in/tables')){
   const page=Number(u.searchParams.get('pageNumber')),count=Number(u.searchParams.get('peopleCount'))
   if(state.listDelay)await new Promise(r=>setTimeout(r,state.listDelay))
    if(state.listMode==='error')return failure(route,'Unavailable',503)
   const items=count>4||state.listMode==='empty'||page>state.listPages?[]:[{tableId:page===1?10:11,tableNo:page===1?2:3,tableName:page===1?'Masa-2':'Çoxuzunadlımasanınmobilgörünüşü',capacity:4,mustVacateAt:state.deadline,timeZone:state.timeZone}]
   return response(route,{items,pageIndex:page,totalPages:state.listPages,totalCount:items.length?21:0,hasPreviousPage:page>1,hasNextPage:page<state.listPages})
  }
  if(p.endsWith('/table-sessions/walk-in')){
   const body=req.postDataJSON();state.opens.push({body,raw:req.postData()})
   if(state.openDelay)await new Promise(r=>setTimeout(r,state.openDelay))
   if(state.openMode==='terms'){state.deadline='2026-12-06T17:00:00Z';return failure(route,5127)}
   if(state.openMode==='taken')return failure(route,'TableAlreadyReserved')
   if(state.openMode==='conflict')return failure(route,5126)
   if(state.openMode==='denied')return failure(route,'AccessDenied',403)
   if(state.openMode==='rollback')return failure(route,'DatabaseError',503)
   if(state.openMode==='network'){state.open=true;return route.abort('failed')}
   if(state.openMode==='closed')return response(route,{...session(7002),tableId:body.tableId,peopleCount:body.peopleCount})
   state.open=true
   return response(route,{...session(),tableId:body.tableId,peopleCount:body.peopleCount})
  }
  if(p.endsWith('/table-sessions/mine'))return response(route,{items:state.open?[session()]:[],pageIndex:1,totalPages:1,totalCount:state.open?1:0})
  if(p.endsWith('/table-sessions/mine/ready-orders'))return response(route,{items:[],pageIndex:1,totalPages:0,totalCount:0})
  if(p.endsWith('/table-sessions/close-reviews'))return response(route,{items:state.open?[{...session(),requiresCloseReview:true,closeReviewDueAt:stamp}]:[],pageIndex:1,totalPages:1,totalCount:state.open?1:0})
  if(p.endsWith('/table-sessions/mine/22'))return state.hideClosed&&!state.open?failure(route,'NotFound',404):response(route,session())
  if(p.endsWith('/public/restaurants/1/menu'))return response(route,[{id:1,name:'Drinks',isActive:true,items:[{id:1,name:'Tea',price:5,isActive:true,imageUrl:state.photoUrl}]}])
  if(p.endsWith('/table-sessions/22/orders')&&req.method()==='POST'){state.phase=2001;return response(route,order())}
  if(p.endsWith('/table-sessions/22/orders'))return response(route,{items:state.phase?[order()]:[],pageIndex:1,totalPages:1,totalCount:state.phase?1:0})
  if(p.endsWith('/table-sessions/22/orders/501'))return response(route,order())
  if(p.endsWith('/orders/501/send-to-kitchen')){state.phase=2002;return response(route,order())}
  if(p.endsWith('/orders/501/serve')){state.phase=2005;return response(route,order())}
  if(p.endsWith('/table-sessions/22/bill')){
   const total=state.billTotal??(state.phase?5:0),unserved=Boolean(state.phase&&state.phase!==2005),pending=state.payment?.statusId===3001
   return response(route,{tableSessionId:22,restaurantId:1,reservationId:null,currencyCode:'AZN',totalAmount:total,depositCreditAmount:0,paidAmount:state.paid?total:0,remainingAmount:state.paid?0:total,hasUnservedOrders:unserved,isOpen:state.open,enabled:true,isTest:true,canPay:total>0&&!state.paid&&!pending&&!unserved,canClose:(!total||state.paid)&&!unserved&&!pending&&!state.payment?.requiresRefund,latestPayment:state.payment})
  }
  if(p.endsWith('/bill/checkout')){state.payment={id:91,tableSessionId:22,amount:5,currencyCode:'AZN',statusId:3001,status:'Pending',isTest:true,requiresRefund:false};return response(route,state.payment)}
  if(p.endsWith('/bill/payments/91/test-outcome')){state.paid=req.postDataJSON().outcome==='Succeeded';state.payment={...state.payment,statusId:state.paid?3002:3001,status:state.paid?'Succeeded':'Pending'};return response(route,state.payment)}
  if(p.endsWith('/complete-walk-in')||p.endsWith('/complete-walk-in-for-restaurant')){
   state.closed++
   if(state.closeDelay)await new Promise(r=>setTimeout(r,state.closeDelay))
   if(state.closeMode==='denied')return failure(route,'AccessDenied',403)
   if(state.closeMode==='rollback')return failure(route,'DatabaseError',503)
   if(state.closeMode==='billChanged')return failure(route,'SessionBillUnpaid')
   state.open=false
   if(state.closeMode==='network')return route.abort('failed')
   return response(route,session(7002))
  }
  return response(route,{})
 })
 const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>state.errors.push(e.message))
 return{page,context,state}
}
async function start(page,language='az'){await page.goto(`${origin}/waiter?view=tables`);await page.getByRole('button',{name:messages[language]['ui.walkIn.open'],exact:true}).click();await page.getByRole('radio').first().waitFor();return page.getByRole('dialog')}
async function choose(dialog,consent=true){await dialog.getByRole('radio').first().check();await dialog.locator('[name=walkInConsent]').setChecked(consent)}
async function safeLayout(page){
 check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 const box=await page.getByRole('dialog').boundingBox();check(box.x>=0&&box.x+box.width<=page.viewportSize().width+1&&box.y>=0&&box.y+box.height<=page.viewportSize().height+1,true)
 check(await page.getByRole('dialog').evaluate(node=>{const header=node.querySelector('.walk-in-header').getBoundingClientRect(),body=node.querySelector('.walk-in-body').getBoundingClientRect(),footer=node.querySelector('.walk-in-footer').getBoundingClientRect();return header.bottom<=body.top+1&&body.bottom<=footer.top+1&&footer.bottom<=innerHeight+1}),true,'header/body/footer do not overlap')
}
try{
 const {page,context,state}=await fixture()
 let dialog=await start(page)
 const submit=dialog.getByRole('button',{name:'Masa aç',exact:true})
 check(await submit.isDisabled(),true)
 await dialog.getByRole('radio').first().check();check(await submit.isEnabled(),true,'selected table may open without acknowledgment')
 check(await dialog.locator('[name=walkInConsent]').isChecked(),false,'not auto-checked')
 await dialog.locator('[name=walkInConsent]').check();check(await submit.isEnabled(),true)
 await dialog.getByRole('button',{name:/Növbəti səhifə/}).click();await dialog.getByText('Çoxuzunadlımasanınmobilgörünüşü').waitFor()
 check(await dialog.locator('[name=walkInConsent]').count(),0,'selection reset on page change')
 await dialog.getByRole('button',{name:/Əvvəlki səhifə/}).click();await dialog.getByRole('radio',{name:/Masa-2/}).waitFor();await choose(dialog,false)
 state.openMode='terms';await submit.click();await dialog.getByText(messages.az['ui.walkIn.termsChanged']).waitFor();await dialog.getByRole('radio').first().waitFor()
 check(state.opens.length,1);check(await submit.isDisabled(),true)
 await choose(dialog);state.openMode='success';state.openDelay=150
 await submit.evaluate(button=>{button.click();button.click()})
 await page.waitForURL(/sessions\/22\/orders\?tab=new/)
 check(state.opens.length,2);check(state.opens[0].body.requestId===state.opens[1].body.requestId,false,'new terms require new request')
 check(state.opens.map(row=>row.body.customerConsent),[false,true],'actual optional acknowledgment is sent, not invented')
 check(state.opens[1].body.expectedMustVacateAt,state.deadline)
 check(Object.keys(state.opens[1].body).sort(),['requestId','tableId','peopleCount','expectedMustVacateAt','customerConsent'].sort())
 await page.getByRole('button',{name:'Tea əlavə et'}).click();await page.getByRole('button',{name:'Sifarişi yarat',exact:true}).click()
 await page.getByRole('button',{name:'Mətbəxə göndər',exact:true}).click();await page.getByText('Sifariş #501 mətbəxə göndərildi.',{exact:true}).waitFor()
 check(state.phase,2002)
 state.phase=2004;await page.getByRole('button',{name:'Sifarişləri yenilə',exact:true}).click();await page.getByRole('button',{name:'Təqdim et',exact:true}).click();await page.getByText('Sifariş #501 təqdim edildi.',{exact:true}).waitFor()
 await page.getByRole('button',{name:'Hesab',exact:true}).click()
 const complete=()=>page.getByRole('button',{name:'Xidməti bitir',exact:true})
 await complete().waitFor();check(await complete().isDisabled(),true,'unpaid walk-in cannot close')
 await page.getByRole('button',{name:'Test ödənişi yarat',exact:true}).click();await page.getByRole('button',{name:'Uğurlu',exact:true}).click();await until(()=>state.paid)
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Xidməti bitir'&&!b.disabled))
 await complete().click();await page.getByRole('dialog').getByRole('button',{name:'Xidməti bitir',exact:true}).click();await page.waitForURL(/waiter\?view=tables/)
 check(state.closed,1);check(state.open,false);check(state.requests.find(r=>r.path.endsWith('/complete-walk-in')).body,null)
 check(state.requests.some(r=>r.path.includes('/reservations/')&&r.method==='POST'),false,'walk-in never calls reservation completion')
 check(state.errors,[]);await context.close()

 for(const mode of ['network','rollback']){
  const {page,context,state}=await fixture();state.openMode=mode;state.timeZone='America/New_York'
  const dialog=await start(page);await choose(dialog,mode==='network');await dialog.getByRole('button',{name:'Masa aç',exact:true}).click()
  await dialog.getByRole('button',{name:messages.az['ui.walkIn.retry'],exact:true}).waitFor()
  check(state.opens.length,1);check(await dialog.locator('[name=walkInPeople]').isDisabled(),true)
  await page.reload();await page.getByRole('button',{name:'Masa aç',exact:true}).click()
  await page.getByRole('dialog').getByText(messages.az['ui.walkIn.pending']).waitFor()
  check((await page.getByRole('dialog').locator('.walk-in-terms').innerText()).includes('America/New_York'),true,'request restoration retains its time zone')
  check(state.opens.length,1,'restoring a pending request never posts automatically')
  state.openMode=mode==='network'?'closed':'success'
  if(mode==='network')state.deadline='2026-12-06T17:00:00Z'
  await page.getByRole('dialog').getByRole('button',{name:messages.az['ui.walkIn.retry'],exact:true}).click()
  if(mode==='network')await page.getByText(messages.az['ui.walkIn.alreadyClosed'],{exact:true}).waitFor()
  else await page.waitForURL(/sessions\/22\/orders\?tab=new/)
  check(state.opens.length,2);check(state.opens[0].raw,state.opens[1].raw,'retry keeps exact UUID and payload')
  check(state.opens[1].body.customerConsent,mode==='network','both legacy true and new false survive reload/retry')
  if(mode==='network'){
   check(new URL(page.url()).pathname,'/waiter','closed replay must not enter new-order screen')
   check(await page.locator('.form-message-info').count(),1)
  }
  check(state.errors,[]);await context.close()
 }
 for(const [mode,key] of [['taken','tableTaken'],['conflict','conflict'],['denied',null]]){
  const {page,context,state}=await fixture();state.openMode=mode
  const dialog=await start(page);await choose(dialog);await dialog.getByRole('button',{name:'Masa aç',exact:true}).click()
  await dialog.locator('.form-message-danger').waitFor()
  if(key)await dialog.getByText(messages.az[`ui.walkIn.${key}`]).waitFor()
  await dialog.getByRole('radio').first().waitFor()
  check(await dialog.getByRole('button',{name:'Masa aç',exact:true}).isDisabled(),true)
  check(await dialog.locator('[name=walkInConsent]').count(),0)
  check(await page.locator('.form-message-success').count(),0)
  check(new URL(page.url()).pathname,'/waiter','business denial does not sign out')
  check(state.opens.length,1);check(state.errors,[]);await context.close()
 }
 {
  const {page,context,state}=await fixture();let dialog=await start(page)
  check(await page.locator('#root').evaluate(root=>root.inert),true)
  check(await page.evaluate(()=>document.activeElement.className),'walk-in-close')
  await page.keyboard.press('Shift+Tab');check(await page.evaluate(()=>document.activeElement.closest('.walk-in-dialog')!==null),true)
  await dialog.locator('[name=walkInPeople]').fill('101');await page.waitForTimeout(350)
  check(await dialog.getByRole('radio').count(),0);check(state.requests.filter(r=>r.path.endsWith('/walk-in/tables')).length,1)
  await dialog.locator('[name=walkInPeople]').fill('8');await dialog.getByText(messages.az['ui.walkIn.empty']).waitFor()
  state.listMode='error';await dialog.getByRole('button',{name:messages.az['ui.walkIn.refresh']}).click();await dialog.locator('.form-message-danger').waitFor()
  check(new URL(page.url()).pathname,'/waiter');check(state.opens.length,0)
  state.listMode='success';await dialog.locator('[name=walkInPeople]').fill('2');await dialog.getByRole('radio').first().waitFor()
  await page.keyboard.press('Escape');check(await page.getByRole('dialog').count(),0)
  check(await page.locator('#root').evaluate(root=>root.inert),false)
  check(await page.evaluate(()=>document.activeElement.textContent.includes('Masa aç')),true)
  check(state.errors,[]);await context.close()
 }
 for(const setup of ['unpaid','unserved','pending','review']){
  const {page,context,state}=await fixture();state.open=true;state.phase=setup==='unserved'?2004:2005;state.paid=setup!=='unpaid'
  if(setup==='pending'||setup==='review')state.payment={id:91,tableSessionId:22,amount:5,currencyCode:'AZN',statusId:setup==='pending'?3001:3002,status:setup==='pending'?'Pending':'Succeeded',isTest:true,requiresRefund:setup==='review'}
  await page.goto(`${origin}/waiter/restaurants/1/sessions/22/orders?tab=bill`)
  const complete=page.getByRole('button',{name:'Xidməti bitir',exact:true});await complete.waitFor()
  check(await complete.isDisabled(),true,setup+' blocks close');check(state.closed,0);check(state.errors,[]);await context.close()
 }
 {
  const {page,context,state}=await fixture();state.open=true;state.closeMode='rollback'
  await page.goto(`${origin}/waiter/restaurants/1/sessions/22/orders?tab=bill`)
  await page.getByRole('button',{name:'Xidməti bitir',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Xidməti bitir',exact:true}).click()
  await page.getByRole('button',{name:messages.az['ui.walkIn.retryClose'],exact:true}).waitFor()
  check(state.closed,1);check(state.open,true);check(await page.locator('.form-message-success').count(),0)
  state.closeMode='success';await page.getByRole('button',{name:messages.az['ui.walkIn.retryClose'],exact:true}).click();await page.waitForURL(/waiter\?view=tables/)
  check(state.closed,2);check(state.open,false);check(state.requests.filter(r=>r.path.endsWith('/complete-walk-in')).map(r=>r.body),[null,null])
  check(state.errors,[]);await context.close()
 }
 {
  const {page,context,state}=await fixture();state.open=true
  await page.goto(`${origin}/waiter/restaurants/1/sessions/22/orders?tab=bill`)
  await page.getByRole('button',{name:'Xidməti bitir',exact:true}).click();state.phase=2001
  await page.getByRole('dialog').getByRole('button',{name:'Xidməti bitir',exact:true}).click()
  await page.getByText('Sifarişlər təqdim edilməyib. Xidməti bitirməzdən əvvəl sifarişləri tamamlayın.').waitFor()
  check(state.closed,0,'fresh bill recheck prevents POST');check(state.open,true);check(state.errors,[]);await context.close()
 }
 for(const role of [1,2,3,5,6]){
  const {page,context,state}=await fixture(role);await page.goto(`${origin}/waiter?view=tables`);await page.waitForTimeout(150)
  check(await page.getByRole('button',{name:'Masa aç',exact:true}).count(),0,'role '+role+' cannot open walk-in')
  check(state.requests.some(r=>r.path.includes('/walk-in')),false);await context.close()
 }
 for(const role of [2,3]){
  const {page,context,state}=await fixture(role);state.open=true
  await page.goto(`${origin}/admin/reservations?restaurantId=1`)
  const queue=page.locator('.session-close-review-queue')
  await queue.getByText(messages.az['ui.walkIn.label'],{exact:true}).waitFor()
  check(await page.getByRole('button',{name:'Masa aç',exact:true}).count(),0,'management cannot open waiter walk-ins')
  if(role===2){
   check(await queue.getByRole('button',{name:'Hesabı yoxla',exact:true}).count(),0,'owner has no walk-in closure action')
   check(await queue.getByRole('button',{name:'Xidməti bitir',exact:true}).count(),0)
   check(state.requests.some(r=>r.path.includes('/complete-walk-in')),false)
   check(state.open,true);check(state.errors,[]);await context.close();continue
  }
  await queue.getByRole('button',{name:'Hesabı yoxla',exact:true}).click()
  const complete=queue.getByRole('button',{name:'Xidməti bitir',exact:true})
  await complete.click();await page.getByRole('dialog').getByRole('button',{name:'Xidməti bitir',exact:true}).click()
  await page.getByText('Masa xidməti bitirildi.',{exact:true}).waitFor()
  check(state.closed,1);check(state.open,false)
  check(state.requests.find(r=>r.path.endsWith('/complete-walk-in-for-restaurant')).headers['x-active-role-id'],String(role))
  check(state.requests.some(r=>r.path.endsWith('/complete-walk-in')),false,'manager uses management route')
  check(state.errors,[]);await context.close()
 }
 {
  const {page,context,state}=await fixture();state.globalRole=3
  const dialog=await start(page);await choose(dialog);state.openMode='terms';await dialog.getByRole('button',{name:'Masa aç',exact:true}).click();await until(()=>state.opens.length===1)
  const request=state.requests.find(r=>r.path.endsWith('/table-sessions/walk-in'))
  check(request.headers['x-active-role-id'],'4');check(request.headers['x-active-restaurant-id'],'1')
  check(state.errors,[]);await context.close()
 }
 {
  const {page,context,state}=await fixture();const dialog=await start(page);await choose(dialog);state.openDelay=800
  const other=await context.newPage();await other.goto(`${origin}/waiter?view=tables`);await other.locator('.logout-action').waitFor()
  await dialog.getByRole('button',{name:'Masa aç',exact:true}).click();await until(()=>state.opens.length===1)
  await other.locator('.logout-action').click();await other.waitForURL(/login/)
  state.userId='43';state.sid='new-session-b'
  await other.locator('input[type=email]').fill('qa@example.test');await other.locator('input[type=password]').fill('Test-only-password')
  await other.locator('button[type=submit]').click();await other.getByRole('button',{name:'Masa aç',exact:true}).waitFor();await page.waitForTimeout(900)
  check(new URL(other.url()).pathname,'/waiter','old completion cannot redirect or sign out fresh login')
  check(await page.getByRole('dialog').count(),0,'cross-tab logout removed old modal')
  await other.getByRole('button',{name:'Masa aç',exact:true}).click();await other.getByRole('radio').first().waitFor()
  check(await other.getByRole('dialog').getByText(messages.az['ui.walkIn.pending']).count(),0,'old session intent isolated from new login')
  check(state.opens.length,1);check(state.errors,[]);await context.close()
 }
 {
  const {page,context,state}=await fixture();state.open=true;state.phase=2004;state.billTotal=129.75
  await page.goto(`${origin}/waiter/restaurants/1/sessions/22/orders`)
  await page.locator('.waiter-order-products').waitFor()
  await page.locator('.waiter-session-rail').getByText('129.75 AZN',{exact:true}).first().waitFor()
  check(await page.locator('.waiter-order-products tbody tr').count(),1,'products visible without detail click')
  check(await page.locator('.waiter-order-stages [aria-current=step]').innerText(),'Hazırdır')
  const filters=page.getByRole('group',{name:'Sifariş vəziyyəti',exact:true})
  await filters.getByRole('button',{name:/^Aktiv/}).click()
  check(await page.locator('.waiter-order-row').count(),0,'local filter does not fabricate data')
  await filters.getByRole('button',{name:/^Hazır/}).click()
  check(await page.locator('.waiter-order-row').count(),1)
  check(state.requests.filter(r=>r.method==='POST'&&!r.path.endsWith('/user/refresh')).length,0,'presentation makes no mutations')
  await page.locator('.waiter-session-rail').getByRole('button',{name:'Əlavə sifariş'}).click()
  await page.getByRole('button',{name:'Tea əlavə et'}).waitFor()
  check(state.requests.some(r=>r.path.endsWith('/orders')&&r.method==='POST'),false,'CTA only opens existing compose')
  await context.close()
 }
 for(const phase of [2001,2007,2009,9999]){
  const {page,context,state}=await fixture();state.open=true;state.phase=phase
  await page.goto(`${origin}/waiter/restaurants/1/sessions/22/orders`);await page.locator('.waiter-order-products').waitFor()
  check(await page.locator('.waiter-order-stages').count(),0,'unsent/cancelled/pending/unknown orders do not claim kitchen progress')
  check(state.errors,[]);await context.close()
 }
 {
  const {page,context,state}=await fixture();state.open=true;state.photoUrl='/ecafe-icon.png'
  await page.goto(`${origin}/waiter/restaurants/1/sessions/22/orders?tab=new`)
  const image=page.locator('.waiter-product-art img');await image.waitFor()
  await image.evaluate(el=>el.complete?undefined:new Promise(resolve=>el.addEventListener('load',resolve,{once:true})))
  check(await image.evaluate(el=>el.naturalWidth>0),true,'API-supplied local image loads')
  state.photoUrl='/missing-product.png';await page.getByRole('button',{name:'Menyunu yenilə'}).click()
  await page.locator('.waiter-product-art img[hidden]').waitFor({state:'attached'})
  check(await page.locator('.waiter-product-art > svg').isVisible(),true,'broken image has a library icon fallback')
  await context.close()
 }
 for(const language of ['az','en','ru']){
  const {page,context,state}=await fixture(4,language);state.open=true;state.phase=2004
  for(const view of ['tables','orders','new','bill']){
   await page.goto(view==='tables'?`${origin}/waiter?view=tables`:`${origin}/waiter/restaurants/1/sessions/22/orders?tab=${view}`)
   await page.locator(view==='tables'?'.waiter-session-row':view==='orders'?'.waiter-order-products':view==='new'?'.waiter-orders-menu-item':'.session-bill').first().waitFor()
   await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'})
   for(const [width,height] of [[1440,1000],[390,900],[320,900]])for(const theme of ['light','dark']){
    await page.setViewportSize({width,height});await page.evaluate(value=>document.documentElement.dataset.theme=value,theme)
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${view} ${language} ${width} no horizontal overflow`)
    check(await page.locator('.staff-page').evaluate(node=>[...node.querySelectorAll('button,input,select,table')].filter(el=>el.getClientRects().length).every(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1})),true,'visible controls fit')
    await page.screenshot({path:path.join(shots,`workspace-${view}-${language}-${width}-${theme}.png`),fullPage:true})
   }
  }
  check(state.errors,[]);await context.close()
 }
 for(const language of ['az','en','ru']){
  const {page,context,state}=await fixture(4,language),dialog=await start(page,language);await choose(dialog,false)
  for(const [width,height] of [[1440,900],[390,900],[320,900],[844,390]])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height});await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'})
   await page.evaluate(value=>document.documentElement.dataset.theme=value,theme)
   await safeLayout(page)
   check(await dialog.evaluate(node=>[...node.querySelectorAll('input,button')].every(el=>el.scrollWidth<=el.clientWidth+1)),true,'no clipped controls')
   await page.screenshot({path:path.join(shots,`walk-in-${language}-${width}-${theme}.png`)})
  }
  await page.keyboard.press('Escape');check(state.errors,[]);await context.close()
 }
 const screenshots=fs.readdirSync(shots).filter(file=>file.endsWith('.png')).length
 fs.writeFileSync(path.join(shots,'results.json'),JSON.stringify({checks:cases,screenshots,passed:true,mockApi:true,actualChrome:true,combinedBackendE2E:false},null,2))
 console.log(`PASS ${cases} walk-in browser assertions: optional acknowledgment/pagination/terms, exact true/false replay across reload, role/global-claim boundaries, native two-tab logout/new-login race, bill guards/closure retry, full order/payment flow, 3 languages x 4 viewports x 2 themes`)
}finally{await browser.close()}
