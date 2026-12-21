(function(g){
 "use strict";
 var bridge=()=>g.MisoAndroid, el=id=>document.getElementById(id);
 var api, config={}, mode="cashier", data=null, connected=false, message="", pending=null, inflight=false, generation=0, busyHost=false, hostError="", hostIP="", lastIP="", slide=0, lastSlide=0, lastRender="", admin=false;
 var requests=new Map();
 g.misoLanReply=function(id,reply){var cb=requests.get(id);if(cb){requests.delete(id);try{cb(JSON.parse(reply));}catch(e){cb({error:"Invalid cashier response"});}}};
 function call(ip,request){
   if(!bridge()||!bridge().lanExchange)return Promise.resolve({error:"Install the Android APK to connect stations."});
   return new Promise(resolve=>{var id=String(Date.now())+"-"+Math.random().toString(36).slice(2);requests.set(id,resolve);bridge().lanExchange(id,ip,JSON.stringify(request));setTimeout(()=>{if(requests.delete(id))resolve({error:"Cashier did not respond"});},6500);});
 }
 function text(tag,cls,value){var x=document.createElement(tag);if(cls)x.className=cls;x.textContent=value;return x;}
 function button(label,cls,fn){var x=text("button",cls,label);x.type="button";x.onclick=fn;return x;}
 function liveOrders(){return api.sales().filter(o=>["PREPARING","CALLED"].includes(o.status)).sort((a,b)=>a.paidAt-b.paidAt).map(o=>({id:o.id,orderNo:o.orderNo,status:o.status,paidAt:o.paidAt,lines:o.lines.map(l=>({name:l.name,qty:l.qty,parts:(l.parts||[]).map(p=>({name:p.name,qty:p.qty*l.qty}))}))}));}
 function publish(){if(bridge()&&bridge().lanPublish&&config.hostEnabled)bridge().lanPublish(JSON.stringify({orders:liveOrders(),checkout:api.checkout(),at:Date.now()}));}
 async function hostTick(){
   if(!config.hostEnabled||mode!=="cashier"||!bridge()||!bridge().lanStart||busyHost)return;
   busyHost=true;
   try{
     hostIP=bridge().lanAddress();
     if(hostIP!==lastIP){bridge().lanStop();lastIP=hostIP;}
     hostError=bridge().lanStart(config.kitchenKey,config.displayKey);
     if(hostError)return;
     publish();
     var commands=JSON.parse(bridge().lanCommands());
     for(var c of commands){
       try{await api.command(c);publish();bridge().lanAck(c.id);}catch(e){console.error("Station action could not be saved",e);}
     }
   }finally{busyHost=false;var h=el("station-host-status");if(h)h.textContent=hostError||("Cashier address: "+hostIP);}
 }
 function status(){return connected?"Connected to cashier":(message||"Connecting to cashier…");}
 function setAdmin(open){admin=open;el("station-screen").classList.toggle("hidden",open||mode==="cashier");if(!open)render(true);}
 function activate(){
   generation++;pending=null;inflight=false;data=null;connected=false;message="";admin=false;lastRender="";mode=config.deviceMode||"cashier";slide=0;lastSlide=Date.now();
   if(mode!=="cashier"&&bridge()&&bridge().lanStop)bridge().lanStop();
   if(bridge()&&bridge().keepScreenOn)bridge().keepScreenOn(mode!=="cashier"||!!config.hostEnabled);
   document.body.dataset.deviceMode=mode;
   el("station-screen").classList.toggle("hidden",mode==="cashier");
   if(mode!=="cashier"){render(true);clientTick();}else{hostTick();}
 }
 function back(){if(mode==="cashier")return false;if(admin){api.closeSettings();setAdmin(false);}else api.unlock();return true;}
 function action(order,kind){
   if(!connected||pending)return;
   pending={id:"cmd-"+Date.now()+"-"+Math.random().toString(36).slice(2),saleId:order.id,action:kind,started:Date.now(),expected:kind==="ready"?"CALLED":"PICKED_UP"};
   render(true);clientTick();
 }
 async function clientTick(){
   if(mode==="cashier"||inflight)return;
   var gen=generation;inflight=true;
   try{
     var req={role:mode,key:config.stationKey||""};
     if(pending)req.command={id:pending.id,saleId:pending.saleId,action:pending.action};
     var reply=await call(config.stationIP||"",req);
     if(gen!==generation)return;
     if(reply.error||!reply.data||(mode==="production"&&!Array.isArray(reply.data.orders))||(mode==="customer"&&!validCheckout(reply.data.checkout))){connected=false;message=reply.error||"Cashier unavailable. Use matching app versions.";data=null;}
     else{
       data=reply.data;connected=true;message="";
       if(pending){var row=data.orders.find(o=>o.id===pending.saleId);if((pending.action==="ready"&&row&&row.status==="CALLED")||(pending.action==="pickup"&&!row)){pending=null;}else if(!row||Date.now()-pending.started>20000){pending=null;message="Action not confirmed. Check with cashier and try again.";}}
     }
     if(pending&&Date.now()-pending.started>20000){pending=null;message="Action not confirmed. Check the cashier before retrying.";}
   }catch(e){if(gen===generation){connected=false;data=null;message="Connection lost. Check cashier.";}}
   finally{if(gen===generation){inflight=false;render();}}
 }
 function validCheckout(c){return c&&["idle","order","paid"].includes(c.phase)&&Array.isArray(c.lines)&&Number.isSafeInteger(c.totalCentavos)&&c.totalCentavos>=0&&c.lines.every(l=>typeof l.name==="string"&&Number.isSafeInteger(l.qty)&&l.qty>0&&Number.isSafeInteger(l.unitCentavos)&&l.unitCentavos>=0&&l.lineCentavos===l.qty*l.unitCentavos)&&c.lines.reduce((n,l)=>n+l.lineCentavos,0)===c.totalCentavos&&(c.phase==="idle"?c.lines.length===0:c.lines.length>0);}
 function pesos(v){return g.BBMoney.peso(v);}
 function render(force){
   if(mode==="cashier"||admin)return;
   var orders=connected&&data&&mode==="production"?data.orders:[], checkout=connected&&data&&mode==="customer"?data.checkout:null, now=Date.now();
   if(now-lastSlide>api.slideSeconds()*1000){slide++;lastSlide=now;}
   var key=JSON.stringify([mode,connected,message,pending&&pending.id,orders,checkout,mode==="customer"&&checkout&&checkout.phase==="idle"?slide:mode==="production"?Math.floor(now/15000):0]);
   if(!force&&key===lastRender)return;lastRender=key;
   var screen=el("station-screen");screen.replaceChildren();
   var header=text("header","station-top","");var brand=document.createElement("img");brand.src="assets/miso-wordmark.svg";brand.alt="MISO";header.append(brand,text("h1","",mode==="production"?"Production":"Customer display"),text("span","station-status "+(connected?"online":"offline"),status()),button("Manager","station-admin",api.unlock));screen.append(header);
   if(!connected){var offline=text("div","station-empty","");offline.append(text("h2","","Waiting for cashier"),text("p","","Verify both units are on the same Wi-Fi and the pairing code is correct."));screen.append(offline);return;}
   if(message)screen.append(text("div","station-alert",message));
   if(mode==="customer"){
     if(checkout.phase==="idle"){var promo=api.playlist(),p=promo[slide%promo.length],wrap=text("div","station-promo","");if(p){var art=document.createElement("img");art.src=p.src;art.alt=p.name||"MISO promotion";wrap.append(art);}var copy=text("div","station-promo-copy","");copy.append(text("div","station-kicker","COFFEE & DESSERT"),text("h2","",p&&p.product?p.product:"Made for good moods."),text("p","","Order at the counter. See your items and total here."));wrap.append(copy);screen.append(wrap);return;}
     var wrap=text("section","station-checkout","");
     var order=text("div","station-checkout-list","");
     order.append(text("h2","",checkout.phase==="paid"?"Payment confirmed":"Your order"));
     var table=text("div","station-price-scroll","");
     var hdr=text("div","station-price-row station-price-head","");
     hdr.append(text("span","","Item"),text("span","","Qty"),text("span","","Unit price"),text("span","","Amount"));table.append(hdr);
     checkout.lines.forEach(l=>{var row=text("div","station-price-row","");row.append(text("strong","",l.name),text("span","",String(l.qty)),text("span","",pesos(l.unitCentavos)),text("strong","",pesos(l.lineCentavos)));table.append(row);});order.append(table);
     var total=text("div","station-checkout-total","");
     total.append(text("div","station-total-label",checkout.phase==="paid"?"Total paid":"Total to pay"),text("div","station-grand-total",pesos(checkout.totalCentavos)));
     if(checkout.phase==="paid"){if(Number.isSafeInteger(checkout.changeCentavos)&&checkout.changeCentavos>=0)total.append(text("p","station-change","Change: "+pesos(checkout.changeCentavos)));total.append(text("div","station-thanks","Thank you!"));}
     wrap.append(order,total);screen.append(wrap);
   }else{
     var grid=text("div","station-kitchen","");[["PREPARING","Preparing"],["CALLED","Ready for pickup"]].forEach(pair=>{var lane=text("section","station-lane",""),found=orders.filter(o=>o.status===pair[0]);lane.append(text("h2","",pair[1]+" · "+found.length));if(!found.length)lane.append(text("p","station-none","No orders"));found.forEach(o=>{var card=text("article","station-ticket "+(pair[0]==="CALLED"?"ready":""),"");var head=text("div","station-ticket-head","");head.append(text("strong","",o.orderNo),text("span","",Math.max(0,Math.floor((now-o.paidAt)/60000))+" min"));card.append(head);var items=text("ul","station-items","");(o.lines||[]).forEach(l=>{var li=text("li","",l.qty+" × "+l.name);(l.parts||[]).forEach(p=>li.append(text("div","station-part",p.qty+" × "+p.name)));items.append(li);});card.append(items);var b=button(pending&&pending.saleId===o.id?"Sending…":pair[0]==="PREPARING"?"Mark ready":"Picked up","station-action",()=>action(o,pair[0]==="PREPARING"?"ready":"pickup"));b.disabled=!!pending;card.append(b);lane.append(card);});grid.append(lane);});screen.append(grid);
   }
 }
 function settings(box){
   var selected=config.deviceMode||"cashier";
   box.innerHTML='<div class="station-settings"><h2>Device mode</h2><p class="msg">Use one cashier as the host. Pair each station on the same private Wi-Fi. Internet is not needed.</p><div id="station-mode-buttons"></div><div id="station-form"></div><p class="msg" id="station-settings-message"></p></div>';
   var buttons=el("station-mode-buttons");
   var form=el("station-form"),error=el("station-settings-message");
   function draw(){
     Array.from(buttons.children).forEach(b=>b.classList.toggle("selected",b.dataset.mode===selected));form.replaceChildren();
     if(selected==="cashier"){
       var toggle=document.createElement("input");toggle.type="checkbox";toggle.id="station-host-enabled";toggle.checked=!!config.hostEnabled;var label=text("label","station-check","");label.append(toggle,text("span","","Enable local station server"));form.append(label);
       var h=text("p","msg",hostIP?"Cashier address: "+hostIP:"Save mode to start the server.");h.id="station-host-status";form.append(h);
       if(config.kitchenKey){form.append(text("p","station-code","Production code: "+config.kitchenKey),text("p","station-code","Customer code: "+config.displayKey));}
       form.append(button("Save cashier mode","gold-btn",async()=>{try{var k=config.kitchenKey,d=config.displayKey;if(toggle.checked&&!k){if(!bridge()||!bridge().lanKey)throw Error("Use the Android APK to host stations.");k=bridge().lanKey();d=bridge().lanKey();}await save({deviceMode:"cashier",hostEnabled:toggle.checked,kitchenKey:k||"",displayKey:d||""},false);api.reloadSettings();}catch(e){error.textContent=e.message;}}));
     }else{
       var ip=document.createElement("input");ip.id="station-ip";ip.placeholder="192.168.1.10";ip.value=config.stationIP||"";ip.inputMode="decimal";
       var code=document.createElement("input");code.id="station-key";code.placeholder="24-character pairing code";code.value=config.deviceMode===selected?config.stationKey||"":"";
       var la=text("label","field","Cashier IPv4 address");la.append(ip);var lb=text("label","field",selected==="production"?"Production pairing code":"Customer pairing code");lb.append(code);form.append(la,lb,button("Save & open station","gold-btn",async()=>{var addr=ip.value.trim(),key=code.value.trim().toLowerCase();if(!/^(\d{1,3}\.){3}\d{1,3}$/.test(addr)||!(/^[a-f0-9]{24}$/.test(key))){error.textContent="Enter the cashier address and exact 24-character code.";return;}try{await save({deviceMode:selected,stationIP:addr,stationKey:key,hostEnabled:false},true);}catch(e){error.textContent=e.message;}}));
     }
   }
   [["cashier","Cashier POS","Payments, sales and reports"],["production","Production","Kitchen tickets and pickup"],["customer","Customer display","Live prices, total and idle promos"]].forEach(m=>{var b=button("","station-mode-choice",()=>{selected=m[0];draw();});b.dataset.mode=m[0];b.append(text("strong","",m[1]),text("small","",m[2]));buttons.append(b);});draw();
 }
 async function save(partial,close){
   if(api.hasCart())throw Error("Finish or clear the current order before changing device mode.");
   config=await api.save(partial);
   if(!config.hostEnabled&&bridge()&&bridge().lanStop)bridge().lanStop();
   activate();if(close)api.closeSettings();
 }
 function init(opts){api=opts;config=api.settings();activate();setInterval(()=>{if(mode==="cashier")hostTick();else clientTick();},1200);}
 g.MISOStations={init,settings,back,admin:setAdmin,refresh:()=>{if(mode==="cashier"&&config.hostEnabled)publish();},isRemote:()=>mode!=="cashier",mode:()=>mode};
})(window);
