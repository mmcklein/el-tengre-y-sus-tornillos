const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const dummy={addEventListener(){},classList:{toggle(){},add(){},remove(){}},querySelectorAll(){return []},insertAdjacentHTML(){},elements:{},style:{},dataset:{},close(){}};
const context=vm.createContext({console,Intl,Date,JSON,Math,Number,String,Array,Object,Map,Set,Error,setTimeout,clearTimeout,FormData:class {constructor(f){return Object.entries(f.values)}},window:{serverState:{data:null,revision:0},sessionUser:'owner'},document:{querySelector(){return dummy},querySelectorAll(){return []},addEventListener(){},body:dummy},api:async()=>({revision:1}),assert});
for(const file of ['app.js','business.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),context,{filename:file});
vm.runInContext(`
render=()=>{};toast=()=>{};closeModal=()=>{};
function f(kind,values,id=''){return {dataset:{business:kind,id},values}}
(async()=>{
 assert.equal(documentPE('12345678','DNI'),'12345678');assert.equal(documentPE('20123456789','RUC'),'20123456789');assert.throws(()=>documentPE('123456789','DNI'));assert.throws(()=>documentPE('12345678','RUC'));assert.throws(()=>documentPE('abcd5678','DNI'));assert.equal(mobilePE('987654321'),'+51987654321');assert.equal(mobilePE('+51 987 654 321'),'+51987654321');assert.throws(()=>mobilePE('+91 987654321'));assert.throws(()=>mobilePE('887654321'));assert.throws(()=>mobilePE('98765432'));
 db.products.push({id:'p',sku:'P',name:'Tornillos',base:'unidad',stock:0,avg:0,price:2});
 await businessSubmit(f('supplier',{name:'Proveedor',document:'12345678',phone:'',address:'',contact:''}));
 const supplier=db.suppliers[0];
 const purchase=f('purchase',{supplier:supplier.id,document:'F001',date:'2026-12-01',due:'2026-12-30',freight:'10'});
 purchase.querySelectorAll=()=>[{querySelector(sel){return {value:sel.includes('pid')?'p':sel.includes('qty')?'100':'1'}}}];
 await businessSubmit(purchase);const p=db.purchases[0];assert.equal(p.total,110);assert.equal(db.products[0].stock,0);
 await businessSubmit(f('receive',{qty0:'40',note:'Guía 1'},p.id));assert.equal(db.products[0].stock,40);assert.equal(db.products[0].avg,1.1);
 await assert.rejects(()=>businessSubmit(f('receive',{qty0:'61',note:'Exceso'},p.id)));assert.equal(db.products[0].stock,40);
 await businessSubmit(f('receive',{qty0:'60',note:'Guía 2'},p.id));assert.equal(db.products[0].stock,100);
 await businessSubmit(f('cash-open',{opening:'100'}));
 await businessSubmit(f('purchase-pay',{amount:'30',method:'Efectivo',reference:'abono'},p.id));assert.equal(purchaseBalance(p),80);assert.equal(expectedCash(openShift()),70);
 db.customers.push({id:'c',name:'Cliente',document:'12345678'});
 cart=[{pid:'p',name:'Tornillos',qty:15,qtyBase:15,price:2,total:30,unit:'unidad'}];
 await confirmSale({values:{customer:'Cliente',customerId:'c',doc:'12345678',docType:'DNI',type:'Boleta interna',discount:'0',cash:'10',digital:'5',digitalMethod:'Yape',due:'2026-12-30',delivery:'done',customerAddress:''}});
 const sale=db.sales[0];assert.equal(db.products[0].stock,85);assert.equal(debt(sale),15);assert.equal(expectedCash(openShift()),80);
 await businessSubmit(f('return',{qty0:'2',reason:'Cambio',method:'Efectivo'},sale.id));assert.equal(db.products[0].stock,87);assert.equal(debt(sale),11);assert.equal(expectedCash(openShift()),80);
 await businessSubmit(f('sale-pay',{amount:'11',method:'Efectivo',reference:'cancelación'},sale.id));assert.equal(debt(sale),0);assert.equal(expectedCash(openShift()),91);
 await businessSubmit(f('return',{qty0:'13',reason:'Anulación restante',method:'Efectivo'},sale.id));assert.equal(db.products[0].stock,100);assert.equal(debt(sale),0);assert.equal(returnedTotal(sale),30);assert.equal(expectedCash(openShift()),65);
 await assert.rejects(()=>businessSubmit(f('return',{qty0:'1',reason:'Duplicado',method:'Efectivo'},sale.id)));
 await businessSubmit(f('cash-close',{counted:'65',note:'Conforme'}));assert.equal(db.cashSessions[0].difference,0);
 const before=db.sales.length;cart=[{pid:'p',name:'Tornillos',qty:1,qtyBase:1,price:2,total:2,unit:'unidad'}];
 await assert.rejects(()=>confirmSale({values:{customer:'Cliente',customerId:'c',doc:'',type:'Boleta interna',discount:'0',cash:'2',digital:'0',due:'',delivery:'done'}}));assert.equal(db.sales.length,before);
 await businessSubmit(f('daily-close',{note:'Cierre nocturno de prueba'}));assert.ok(currentClosure());
 await assert.rejects(()=>businessSubmit(f('cash-open',{opening:'10'})));
 window.sessionRole='cashier';await assert.rejects(()=>businessSubmit(f('daily-reopen',{note:'No autorizado'})));
 window.sessionRole='supervisor';await businessSubmit(f('daily-reopen',{note:'Corrección autorizada'}));assert.equal(currentClosure(),undefined);
 await businessSubmit(f('cash-open',{opening:'10'}));assert.ok(openShift());
 console.log('PASS: cierre diario, bloqueo, permisos y reapertura;  compra, recepción parcial/exceso, abonos, caja, venta mixta/crédito, devoluciones y cierre.');
})().catch(e=>{console.error(e);process.exitCode=1});
`,Object.assign(context,{process}));
