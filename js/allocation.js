/* Immutable per-sale allocations. Prices and amounts are integer centavos. */
(function(global){
  "use strict";
  function validParts(parts, price) {
    return Number.isSafeInteger(price) && price > 0 && Array.isArray(parts) && parts.length >= 2 &&
      parts.every(function(p){return p.itemId && p.name && p.group && Number.isSafeInteger(p.qty) && p.qty > 0 && p.qty <= 999 && Number.isSafeInteger(p.share) && p.share >= 0;}) &&
      new Set(parts.map(function(p){return p.itemId;})).size === parts.length &&
      parts.reduce(function(n,p){return n+p.share;},0) === price;
  }
  function saleRows(sale) {
    var rows = [];
    sale.lines.forEach(function(line){
      if (validParts(line.parts,line.unitCentavos)) {
        line.parts.forEach(function(p){
          rows.push({itemId:p.itemId,name:p.name,group:p.group,qty:p.qty*line.qty,amount:p.share*line.qty,source:line.name,kind:"Combo"});
        });
      } else {
        rows.push({itemId:line.itemId || line.name,name:line.name,group:line.group || "Unallocated",qty:line.qty,amount:line.lineCentavos,source:line.name,kind:"Single"});
      }
    });
    return rows;
  }
  function report(sales){
    var groups=new Map(), products=new Map(), combos=new Map();
    var gross=0,allocated=0;
    sales.filter(function(s){return s.status!=="CANCELED";}).forEach(function(s){
      gross+=s.totalCentavos;
      s.lines.forEach(function(l){if(validParts(l.parts,l.unitCentavos)){
        var e=combos.get(l.name)||{name:l.name,qty:0,amount:0};e.qty+=l.qty;e.amount+=l.lineCentavos;combos.set(l.name,e);
      }});
      saleRows(s).forEach(function(r){
        allocated+=r.amount;
        var g=groups.get(r.group)||{name:r.group,qty:0,amount:0};g.qty+=r.qty;g.amount+=r.amount;groups.set(r.group,g);
        var k=JSON.stringify([r.group,r.itemId]);var p=products.get(k)||{name:r.name,group:r.group,qty:0,amount:0,single:0,combo:0,singleQty:0,comboQty:0};
        p.qty+=r.qty;p.amount+=r.amount;
        if(r.kind==="Combo"){p.combo+=r.amount;p.comboQty+=r.qty;} else {p.single+=r.amount;p.singleQty+=r.qty;}
        products.set(k,p);
      });
    });
    return {gross:gross,allocated:allocated,groups:Array.from(groups.values()),products:Array.from(products.values()),combos:Array.from(combos.values())};
  }
  function csv(sales){
    function e(s){s=String(s);if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
    var rows=[["date","order","payment","source","type","revenue_group","product","quantity","allocated_php"]];
    sales.filter(function(s){return s.status!=="CANCELED";}).forEach(function(s){saleRows(s).forEach(function(r){rows.push([s.dayKey,s.orderNo,s.platformName||s.paymentType,r.source,r.kind,r.group,r.name,r.qty,(r.amount/100).toFixed(2)]);});});
    return rows.map(function(r){return r.map(e).join(",");}).join("\r\n")+"\r\n";
  }
  global.MISOAllocation={validParts:validParts,saleRows:saleRows,report:report,csv:csv};
})(typeof window!=="undefined"?window:globalThis);
