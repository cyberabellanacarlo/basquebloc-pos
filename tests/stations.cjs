const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}: {})});
 const errors=[],host={active:false,snapshot:{orders:[],checkout:{phase:"idle",lines:[],totalCentavos:0}},commands:new Map(),k:'a'.repeat(24),d:'b'.repeat(24)};
 const make=async()=>{
   const context=await browser.newContext({viewport:{width:1280,height:800}});
   await context.exposeFunction('stationRpc',async(method,...a)=>{
     if(method==='start'){host.active=true;return ''}
     if(method==='stop'){return ''}
     if(method==='publish'){host.snapshot=JSON.parse(a[0]);return}
     if(method==='commands')return JSON.stringify([...host.commands.values()]);
     if(method==='ack'){host.commands.delete(a[0]);return}
     if(method==='exchange'){
       const q=JSON.parse(a[0]);if(!host.active)return {error:'Cashier unreachable'};
       if(q.key!==(q.role==='production'?host.k:host.d))return {error:'Incorrect pairing code'};
       if(q.role==='production'&&q.command)host.commands.set(q.command.id,q.command);
       return {data:q.role==='customer'?{checkout:host.snapshot.checkout}:{orders:host.snapshot.orders}};
     }
   });
   await context.addInitScript(()=>{
     window.mockCommands='[]';
     window.MisoAndroid={
       lanAddress:()=> '192.168.1.10',lanKey:(()=>{let i=0;return()=> (++i===1?'a':'b').repeat(24)})(),
       lanStart:()=>{stationRpc('start');return ''},lanStop:()=>stationRpc('stop'),lanPublish:s=>stationRpc('publish',s),
       lanCommands:()=>{stationRpc('commands').then(cmd=>window.mockCommands=cmd);return window.mockCommands;},
       lanAck:id=>stationRpc('ack',id),lanExchange:(id,ip,q)=>stationRpc('exchange',q).then(r=>window.misoLanReply(id,JSON.stringify(r))),
       keepScreenOn:()=>{},speak:()=>{}
     };
   });
   const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
   await page.goto('http://127.0.0.1:8877/?qa=1');await page.locator('.item-card').first().waitFor();
   return page;
 };
 async function settings(page){await page.locator('#nav-settings').click();for(const n of '1234')await page.locator('#pin-pad').getByRole('button',{name:n,exact:true}).click();await page.locator('[data-stab=stations]').click();}
 async function pair(page,mode,key){
   await settings(page);await page.locator('[data-mode="'+mode+'"]').click();
   await page.locator('#station-ip').fill('192.168.1.10');await page.locator('#station-key').fill(key);
   await page.getByRole('button',{name:'Save & open station'}).click();
   await page.getByText('Connected to cashier',{exact:true}).waitFor();
 }
 const cashier=await make();await settings(cashier);await cashier.locator('#station-host-enabled').check();await cashier.getByRole('button',{name:'Save cashier mode'}).click();await cashier.getByText('Production code: '+host.k).waitFor();await cashier.locator('#nav-counter').click();
 const kitchen=await make();await pair(kitchen,'production',host.k);
 const customer=await make();await pair(customer,'customer',host.d);
 await customer.locator('.station-promo img').waitFor();
 fs.mkdirSync('dist/screenshots',{recursive:true});
 await customer.screenshot({path:'dist/screenshots/MISO-v1.3-Customer-Idle.png'});
 await cashier.getByRole('button',{name:/Spanish Latte/}).click();
 await customer.locator('.station-price-row').getByText('Spanish Latte',{exact:true}).waitFor();
 await customer.locator('.station-grand-total').filter({hasText:/^₱120$/}).waitFor();
 assert.equal(await kitchen.locator('.station-ticket').count(),0);
 await cashier.locator('#cart-lines').getByRole('button',{name:'More'}).click();
 await customer.locator('.station-grand-total').filter({hasText:/^₱240$/}).waitFor();
 await cashier.getByRole('button',{name:/Matcha Latte/}).click();
 await customer.locator('.station-price-row').getByText('Matcha Latte',{exact:true}).waitFor();
 await customer.locator('.station-grand-total').filter({hasText:/^₱400$/}).waitFor();
 await cashier.locator('#customer-name').fill('PRIVATE TEST CUSTOMER');
 assert(!JSON.stringify(host.snapshot).includes('PRIVATE TEST CUSTOMER'));
 await customer.screenshot({path:'dist/screenshots/MISO-v1.3-Customer-Live.png'});
 await cashier.locator('.cart-line').filter({hasText:'Matcha Latte'}).getByText('Remove',{exact:true}).click();
 await cashier.locator('#cart-lines').getByRole('button',{name:'Fewer'}).click();
 await customer.locator('.station-grand-total').filter({hasText:/^₱120$/}).waitFor();
 await cashier.locator('#btn-pay').click();await cashier.locator('#btn-confirm-pay').click();await cashier.locator('#receipt-total').waitFor();
 await customer.getByText('Payment confirmed',{exact:true}).waitFor();
 await customer.screenshot({path:'dist/screenshots/MISO-v1.3-Customer-Paid.png'});
 await kitchen.getByText('1 × Spanish Latte',{exact:true}).waitFor();
 await kitchen.screenshot({path:'dist/screenshots/MISO-v1.3-Production.png'});
 await cashier.locator('#btn-new-order').click();
 await customer.locator('.station-promo img').waitFor();
 assert.equal(await kitchen.locator('.station-ticket').count(),1);
 await kitchen.getByRole('button',{name:'Mark ready'}).click();
 await kitchen.getByRole('button',{name:'Picked up'}).waitFor();
 assert.equal(await customer.locator('.station-promo img').count(),1);
 assert.equal(await customer.locator('.station-number').count(),0);
 await kitchen.getByRole('button',{name:'Picked up'}).click();
 await kitchen.locator('.station-ticket').waitFor({state:'detached'});
 assert.equal(await cashier.evaluate(()=>window.__bbposQA.state().sales[0].status),'PICKED_UP');
 assert.equal(await cashier.evaluate(()=>window.__bbposQA.state().sales[0].totalCentavos),12000);
 assert.equal(await kitchen.evaluate(()=>window.__bbposQA.state().sales.length),0);
 await kitchen.reload();await kitchen.getByText('Connected to cashier',{exact:true}).waitFor();
 assert.equal(await kitchen.locator('#station-screen').isVisible(),true);
 await cashier.close();host.active=false;await customer.getByText('Waiting for cashier',{exact:true}).waitFor();
 assert.equal(await customer.locator('.station-grand-total').count(),0);
 assert.deepEqual(errors,[]);
 await browser.close();console.log('PASS: live cart prices and quantity updates, privacy projection, paid display, idle ads during open production orders, checkout, ready, pickup, ledger integrity and disconnect (mock native transport)');
})().catch(e=>{console.error(e);process.exit(1)});
