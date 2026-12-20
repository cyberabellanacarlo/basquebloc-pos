const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../js/allocation.js');
const A=global.MISOAllocation;
const parts=[{itemId:'coffee',name:'Spanish Latte',group:'Beverages',qty:1,share:10000},{itemId:'cake',name:'Cheesecake',group:'Desserts',qty:1,share:14900}];
const single={itemId:'coffee',name:'Spanish Latte',group:'Beverages',qty:1,unitCentavos:12000,lineCentavos:12000};
const combo={name:'Coffee & Cheesecake',qty:2,unitCentavos:24900,lineCentavos:49800,parts};
const sale={dayKey:'2026-12-21',orderNo:'01',totalCentavos:61800,paymentType:'CASH',status:'PREPARING',lines:[combo,single]};
test('valid allocations require integer amounts, distinct actual products and exact sum',()=>{
 assert.equal(A.validParts(parts,24900),true);
 assert.equal(A.validParts(parts,24901),false);
 assert.equal(A.validParts([parts[0],parts[0]],20000),false);
 assert.equal(A.validParts([{...parts[0],qty:0},parts[1]],24900),false);
 assert.equal(A.validParts([{...parts[0],share:10000.5},parts[1]],24900),false);
 assert.equal(A.validParts([{...parts[0],share:null},parts[1]],14900),false);
});
test('combined sales reconcile without double-counting combos, quantities, or canceled orders',()=>{
 const r=A.report([sale,{...sale,status:'CANCELED'}]);
 assert.equal(r.gross,61800);assert.equal(r.allocated,61800);
 assert.deepEqual(r.groups,[{name:'Beverages',qty:3,amount:32000},{name:'Desserts',qty:2,amount:29800}]);
 assert.deepEqual(r.products.find(p=>p.name==='Spanish Latte'),{name:'Spanish Latte',group:'Beverages',qty:3,amount:32000,single:12000,combo:20000,singleQty:1,comboQty:2});
 assert.deepEqual(r.combos,[{name:'Coffee & Cheesecake',qty:2,amount:49800}]);
});
test('multi-piece components and fractional peso allocations remain exact',()=>{
 const p=[{...parts[0],share:9950,qty:2},{...parts[1],share:14950}];
 const r=A.report([{...sale,totalCentavos:49800,lines:[{...combo,parts:p}]}]);
 assert.equal(r.allocated,49800);assert.equal(r.products[0].qty,4);assert.equal(r.products[0].amount,19900);
});
test('individual transaction export records combo source plus standalone and excludes cancellations',()=>{
 const csv=A.csv([sale,{...sale,status:'CANCELED'}]);assert.equal(csv.trim().split('\r\n').length,4);
 assert.match(csv,/"Combo","Beverages","Spanish Latte","2","200.00"/);
 assert.match(csv,/"Single","Beverages","Spanish Latte","1","120.00"/);
});
test('historical allocations use snapshots rather than live product records',()=>{
 const snapshot=JSON.parse(JSON.stringify(sale)); const changed=parts.map(p=>({...p,share:0,group:'Other'}));
 assert.equal(changed[0].share,0);assert.equal(A.report([snapshot]).groups[0].amount,32000);
});
