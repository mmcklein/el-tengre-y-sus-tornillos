/* Ferretería El Tengre: prototipo local para enseñanza y pruebas. NO facturación electrónica. */
'use strict';
const KEY='ferrecontrol_demo_v1';
const $=sel=>document.querySelector(sel);
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const money=n=>new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(Number(n)||0);
const num=n=>new Intl.NumberFormat('es-PE',{maximumFractionDigits:3}).format(Number(n)||0);
const round=(n,p=2)=>Math.round((Number(n)+Number.EPSILON)*10**p)/10**p;
const dateOnly=(dt=new Date())=>{let d=new Date(dt);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const dtText=d=>new Date(d).toLocaleString('es-PE',{dateStyle:'short',timeStyle:'short'});
let uidCounter=0; const uid=()=>`${Date.now().toString(36)}_${(++uidCounter).toString(36)}`;
let page='dashboard', cart=[], selectedKardex='', filterSearch='', dateStart='', dateEnd='', salesStart='', salesEnd='', productActiveIndex=-1, modalSubmit=null;
let db=load();
function load(){return window.serverState.data || {products:[],movements:[],sales:[],closures:[],audit:[]}}
let persisted=JSON.stringify(db),saving=false;
async function save(){
 if(saving)throw Error('Espera a que termine el guardado.');
 saving=true;document.body.classList.add('saving');
 try{const result=await api('state',{revision:window.serverState.revision,data:db});window.serverState.revision=result.revision;persisted=JSON.stringify(db)}
 catch(err){db=JSON.parse(persisted);throw err}
 finally{saving=false;document.body.classList.remove('saving')}
}
function seed(){
 const st={products:[],movements:[],sales:[],closures:[],audit:[]};
 const initial=[
  ['CEM-001','Cemento Portland 42.5 kg','Construcción','bolsa','pallet',42,36.5,28,120,20],
  ['FIE-003','Barra de fierro 3/8" x 9 m','Fierros','unidad','atado',10,26,20,80,15],
  ['TOR-010','Tornillo drywall 1"','Fijaciones','unidad','caja',100,0.28,0.13,850,100],
  ['CAB-021','Cable THW 2.5 mm²','Electricidad','metro','rollo',100,3.8,2.2,320,50],
  ['TUB-014','Tubo PVC 1/2" x 3 m','Sanitarios','unidad','paquete',20,11.5,7.6,90,10],
  ['PNT-004','Pintura látex blanca 1 galón','Pinturas','galón','caja',4,57,37,19,5],
  ['CLA-007','Clavos para madera 2"','Fijaciones','kg','saco',25,8.5,5.7,60,10],
  ['LJA-002','Lija al agua N.º 120','Acabados','unidad','paquete',50,1.7,0.85,145,25],
  ['CIN-001','Cinta aislante negra','Electricidad','unidad','caja',12,4.8,2.9,42,12],
  ['PIN-003','Brocha 3 pulgadas','Pinturas','unidad','caja',12,8.9,5.5,30,8],
  ['LLA-019','Llave francesa 10 pulgadas','Herramientas','unidad','caja',6,39,28,9,3],
  ['DIS-001','Disco de corte 4.5 pulgadas','Herramientas','unidad','caja',25,5.5,3.2,64,15]
 ];
 for(const x of initial){let p={id:uid(),sku:x[0],name:x[1],category:x[2],base:x[3],pack:x[4],factor:x[5],price:x[6],stock:0,avg:0,min:x[9]};st.products.push(p);addMov(st,p,'APERTURA',x[8],x[7],'INICIO','Inventario inicial de ejemplo','Sistema demo')}
 st.audit.push({id:uid(),date:new Date().toISOString(),actor:'Sistema demo',action:'INICIO',detail:'Datos de muestra creados: 12 productos ficticios.'});
 return st
}
function addMov(store,p,kind,qty,cost,ref,note,actor){
 const before=p.stock,prevValue=round(before*p.avg),incoming=['APERTURA','COMPRA','AJUSTE +'].includes(kind);const signed=incoming?qty:-qty;
 if(!incoming&&qty>before+1e-8)throw Error('Stock insuficiente para realizar la salida.');
 if(qty<=0||!Number.isFinite(qty))throw Error('La cantidad debe ser mayor que cero.');
 const newStock=round(before+signed,4);
 if(incoming){const entryCost=Number.isFinite(cost)&&cost>=0?cost:p.avg; p.avg=newStock?round((before*p.avg+qty*entryCost)/newStock,6):0;}
 p.stock=newStock;
 const unitCost=incoming?(Number.isFinite(cost)?cost:p.avg):p.avg;
 const movement={id:uid(),date:new Date().toISOString(),pid:p.id,sku:p.sku,name:p.name,kind,qtyIn:incoming?qty:0,qtyOut:incoming?0:qty,unitCost:round(unitCost,6),costOut:incoming?0:round(qty*unitCost),costIn:incoming?round(qty*unitCost):0,balance:newStock,balanceValue:round(newStock*p.avg),avgCost:p.avg,ref,note,actor,before,beforeValue:prevValue};
 store.movements.push(movement);return movement;
}
function audit(action,detail){db.audit.push({id:uid(),date:new Date().toISOString(),actor:role(),action,detail})}
const role=()=>window.sessionUser;
const currentClosure=()=>[...db.closures].reverse().find(c=>c.day===dateOnly()&&!c.reopenedAt);
function ensureOpen(){if(currentClosure())throw Error('El día actual está cerrado. No se permiten más movimientos hoy. En este prototipo puedes reiniciar los datos para repetir la prueba.')}
function sum(xs){return round(xs.reduce((a,b)=>a+b,0))}
function todaySales(){return db.sales.filter(s=>dateOnly(s.date)===dateOnly())}
function todayMov(){return db.movements.filter(m=>dateOnly(m.date)===dateOnly()&&m.kind!=='APERTURA')}
function caption(t,sub,act=''){return `<div class="page-head"><div><h1>${t}</h1><p>${sub}</p></div><div class="actions">${act}</div></div>`}
function button(txt,cmd,cls=''){return `<button class="btn ${cls}" data-action="${cmd}">${txt}</button>`}
function pill(t,type='gray'){return `<span class="pill ${type}">${esc(t)}</span>`}
function empty(n=6,t='Todavía no hay registros.') {return `<tr><td colspan="${n}" class="empty">${esc(t)}</td></tr>`}
function selProducts(name='pid',chosen=''){return `<select class="select" name="${name}" required>${db.products.map(p=>`<option value="${esc(p.id)}" ${chosen===p.id?'selected':''}>${esc(p.sku)} · ${esc(p.name)}</option>`).join('')}</select>`}
function saleProductAutocomplete(){return `<div class="field full sale-autocomplete"><label for="sale-product-search">Producto</label><input class="input" id="sale-product-search" type="search" role="combobox" aria-autocomplete="list" aria-controls="sale-product-suggestions" aria-expanded="false" autocomplete="off" placeholder="Escribe el nombre o código del producto"><input type="hidden" name="pid" value=""><div id="sale-product-suggestions" class="autocomplete-list" role="listbox" hidden></div><small>Elige un producto del catálogo para agregarlo a la venta.</small></div>`}
function updateSaleSuggestions(query){const box=$('#sale-product-suggestions'),input=$('#sale-product-search');if(!box||!input)return;const q=query.trim().toLowerCase();productActiveIndex=-1;if(!q){box.innerHTML='';box.hidden=true;input.setAttribute('aria-expanded','false');return}const matches=db.products.filter(p=>`${p.sku} ${p.name} ${p.category} ${p.barcode||''} ${p.brand||''} ${p.spec||''}`.toLowerCase().includes(q)).slice(0,8);box.innerHTML=matches.map(p=>`<button type="button" class="autocomplete-option" role="option" aria-selected="false" data-action="choose-sale-product" data-id="${esc(p.id)}"><span><strong>${esc(p.name)}</strong><small>${esc(p.sku)} · ${esc(p.category)}</small></span><em>${num(p.stock)} ${esc(p.base)}</em></button>`).join('')||'<div class="autocomplete-empty">No encontramos ese producto en el catálogo.</div>';box.hidden=false;input.setAttribute('aria-expanded','true')}
function chooseSaleProduct(id){const p=getProd(id),form=$('#form-cart'),input=$('#sale-product-search'),box=$('#sale-product-suggestions');if(!form||!input)return;form.elements.pid.value=p.id;input.value=`${p.name} · ${p.sku}`;box.hidden=true;box.innerHTML='';input.setAttribute('aria-expanded','false');const unit=$('#cart-unit');unit.innerHTML=unitOptions(p);unit.disabled=false;form.elements.qty.disabled=false;$('#cart-price').disabled=false;form.querySelector('[type="submit"]').disabled=false;updateCartPrice();input.focus();}
function clearSaleProductSelection(){const form=$('#form-cart');if(!form)return;form.elements.pid.value='';$('#cart-unit').disabled=true;$('#cart-unit').innerHTML='<option value="">Selecciona un producto</option>';form.elements.qty.disabled=true;$('#cart-price').disabled=true;form.querySelector('[type="submit"]').disabled=true;}
function presentations(p){return p.presentations?.length?p.presentations:(p.pack?[{name:p.pack,factor:Number(p.factor)||1,price:round((Number(p.price)||0)*(Number(p.factor)||1),2)}]:[])}
function unitOptions(p){return `<option value="base">${esc(p.base)}</option>${presentations(p).map((x,i)=>`<option value="p${i+1}">${esc(x.name)} (1 = ${num(x.factor)} ${esc(p.base)})</option>`).join('')}`}
function unitChoice(p,value){if(value==='pack')return presentations(p)[0]||{name:p.base,factor:1};if(value?.startsWith('p'))return presentations(p)[Number(value.slice(1))-1]||{name:p.base,factor:1};return {name:p.base,factor:1};}
function shiftDate(value,delta){const d=new Date(`${value}T00:00:00`);d.setDate(d.getDate()+delta);return dateOnly(d)}
function salesBuckets(from,to,sales){
 const start=new Date(`${from}T00:00:00`),end=new Date(`${to}T00:00:00`),days=Math.floor((end-start)/86400000)+1;
 let step,unit;
 if(days<=31){step='day';unit='día'}else if(days<=366){step='week';unit='semana'}else if(days<=3650){step='month';unit='mes'}else{step='year';unit='año'}
 const buckets=[];let cursor=new Date(start);
 while(cursor<=end){
  const begin=new Date(cursor),finish=new Date(cursor);
  if(step==='day')finish.setDate(finish.getDate());
  if(step==='week')finish.setDate(finish.getDate()+6);
  if(step==='month')finish=new Date(begin.getFullYear(),begin.getMonth()+1,0);
  if(step==='year')finish=new Date(begin.getFullYear(),11,31);
  if(finish>end)finish.setTime(end.getTime());
  const label=step==='day'?begin.toLocaleDateString('es-PE',{day:'2-digit',month:'short'}):step==='week'?`${begin.toLocaleDateString('es-PE',{day:'2-digit',month:'short'})}–${finish.toLocaleDateString('es-PE',{day:'2-digit',month:'short'})}`:step==='month'?begin.toLocaleDateString('es-PE',{month:'short',year:'2-digit'}):String(begin.getFullYear());
  const fromKey=dateOnly(begin),toKey=dateOnly(finish),value=sum(sales.filter(s=>dateOnly(s.date)>=fromKey&&dateOnly(s.date)<=toKey).map(s=>s.total));
  buckets.push({label,value});cursor=new Date(finish);cursor.setDate(cursor.getDate()+1);
 }
 return {buckets,unit};
}
function rangeSales(days){const start=new Date();start.setHours(0,0,0,0);start.setDate(start.getDate()-days+1);return db.sales.filter(s=>new Date(s.date)>=start)}
function chartPanel(title,labels,values){const max=Math.max(1,...values);return `<div class="panel"><h2>${title}</h2><div class="sales-chart" role="img" aria-label="${esc(title)}: ${values.map((v,i)=>`${labels[i]} ${money(v)}`).join(', ')}">${values.map((v,i)=>`<div class="chart-col"><strong>${money(v)}</strong><div class="chart-track"><i style="height:${Math.max(v?4:0,Math.round(v/max*100))}%"></i></div><small>${esc(labels[i])}</small></div>`).join('')}</div></div>`}
function salesTrendPanel(title,days,period='día'){
 const W=760,H=270,L=68,R=18,T=18,B=42,pw=W-L-R,ph=H-T-B;
 const peak=Math.max(0,...days.map(d=>d.value)),max=peak?Math.ceil(peak/100)*100:100;
 const pts=days.map((d,i)=>({x:L+(days.length===1?pw/2:i*pw/(days.length-1)),y:T+ph-(d.value/max)*ph,...d}));
 const curve=pts.map((p,i)=>i===0?`M ${p.x} ${p.y}`:`C ${pts[i-1].x+(p.x-pts[i-1].x)/3} ${pts[i-1].y}, ${pts[i-1].x+2*(p.x-pts[i-1].x)/3} ${p.y}, ${p.x} ${p.y}`).join(' ');
 const area=`${curve} L ${pts.at(-1).x} ${T+ph} L ${pts[0].x} ${T+ph} Z`;
 const ticks=Array.from({length:4},(_,i)=>Math.round(max*i/3));
 return `<div class="panel trend-panel"><div class="trend-heading"><div><h2>${title}</h2><p>Importe vendido por ${esc(period)}</p></div><span class="trend-legend"><i></i> Ventas (S/)</span></div><div class="trend-scroll"><svg class="sales-trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}: ${days.map(d=>`${d.label}, ${money(d.value)}`).join('; ')}"><defs><linearGradient id="sales-area-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#31c2ac" stop-opacity=".26"/><stop offset="100%" stop-color="#31c2ac" stop-opacity=".015"/></linearGradient></defs>${ticks.map(v=>{const y=T+ph-(v/max)*ph;return `<line class="trend-grid" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/><text class="trend-y-label" x="${L-10}" y="${y+4}" text-anchor="end">${v===0?'0':`S/ ${num(v)}`}</text>`}).join('')}<path class="trend-area" d="${area}"/><path class="trend-line" d="${curve}"/>${pts.map((p,i)=>`<g><title>${esc(p.label)}: ${money(p.value)}</title><circle class="trend-point-ring" cx="${p.x}" cy="${p.y}" r="6"/><circle class="trend-point" cx="${p.x}" cy="${p.y}" r="3.2"/><text class="trend-x-label" x="${p.x}" y="${H-12}" text-anchor="middle">${esc(p.label)}</text></g>`).join('')}</svg></div></div>`;
}
function nField(name,label,val='',type='text',required=true,attrs=''){return `<div class="field"><label for="f-${name}">${label}</label><input class="input" id="f-${name}" name="${name}" type="${type}" value="${esc(val)}" ${required?'required':''} ${attrs}></div>`}
function toast(t){let el=$('#toast');el.textContent=t;el.classList.add('show');clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>el.classList.remove('show'),4500)}
function render(){let map={dashboard:renderDashboard,productos:renderProducts,movimientos:renderMovements,ventas:renderSales,kardex:renderKardex,cierre:renderClosure,config:renderConfig};$('#app').innerHTML=map[page]();$('#top-title').textContent=({dashboard:'Mostrador',productos:'La Bodega',movimientos:'Sube y Baja',ventas:'Caja del Tengre',kardex:'Libreta de Bodega',cierre:'Cuadre de Caja',config:'Cajón de Copias'})[page];document.querySelectorAll('[data-page]').forEach(x=>x.classList.toggle('active',x.dataset.page===page));}
function renderDashboard(){
 const totalVal=sum(db.products.map(p=>p.stock*p.avg)),today=todaySales(),recent=[...db.movements].reverse().slice(0,8),low=db.products.filter(p=>p.stock<=p.min);
 const now=new Date(),monthSales=db.sales.filter(s=>{const d=new Date(s.date);return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()});
 const daily=Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-6+i);return {label:d.toLocaleDateString('es-PE',{weekday:'short'}),value:sum(db.sales.filter(s=>dateOnly(s.date)===dateOnly(d)).map(s=>s.total))}});
 const weeks=Array.from({length:Math.ceil(now.getDate()/7)},(_,i)=>{const first=i*7+1,last=Math.min(first+6,now.getDate()),rangeFrom=`${dateOnly(new Date(now.getFullYear(),now.getMonth(),first))}`,rangeTo=`${dateOnly(new Date(now.getFullYear(),now.getMonth(),last))}`;return {label:`${first}–${last}`,value:sum(monthSales.filter(s=>dateOnly(s.date)>=rangeFrom&&dateOnly(s.date)<=rangeTo).map(s=>s.total))}});
 const shortLink=(icon,title,detail,dest)=>`<button class="home-shortcut" data-page="${dest}"><span class="shortcut-icon">${icon}</span><span><strong>${title}</strong><small>${detail}</small></span><b class="shortcut-arrow">›</b></button>`;
 return `${caption('Mostrador del Tengre','Bienvenido a Ferretería El Tengre. Mira cómo va la caja y entra a las tareas del local.',button('＋ Nueva venta','nav-ventas','primary'))}
 <div class="stats home-stats"><div class="stat"><small>Ventas de hoy</small><div class="number">${money(sum(today.map(s=>s.total)))}</div><div class="hint">${today.length} ventas registradas</div></div><div class="stat"><small>Ventas del mes</small><div class="number">${money(sum(monthSales.map(s=>s.total)))}</div><div class="hint">${monthSales.length} ventas registradas</div></div><div class="stat"><small>Productos</small><div class="number">${db.products.length}</div><div class="hint">En el catálogo</div></div><div class="stat"><small>Valor del inventario</small><div class="number">${money(totalVal)}</div><div class="hint">Costo promedio · referencial</div></div></div>
 <div class="dashboard-charts">${salesTrendPanel('Ventas · últimos 7 días',daily,'día')}${salesTrendPanel('Ventas · semanas de este mes',weeks,'semana')}</div>
 <div class="home-modules"><section class="home-module"><div class="home-module-head operations-head"><span>▣</span> Operaciones</div><div class="home-shortcuts">${shortLink('＋','Cobrar en caja','Registrar una venta interna','ventas')}${shortLink('▤','La Bodega','Buscar o actualizar productos','productos')}${shortLink('⇄','Sube y baja','Registrar compra o ajuste','movimientos')}</div></section><section class="home-module"><div class="home-module-head inventory-head"><span>▥</span> Inventario</div><div class="home-shortcuts">${shortLink('▥','Libreta de bodega','Consultar existencias y ventas','kardex')}${shortLink('⚠','Stock por reponer',`${low.length} productos en mínimo o menos`,'productos')}${shortLink('✓','Cuadrar la caja','Revisar las operaciones del día','cierre')}</div></section><section class="home-module administration-module"><div class="home-module-head admin-head"><span>⚙</span> Administración</div><div class="home-shortcuts">${shortLink('⇧','Cajón de copias','Guardar o restaurar los datos','config')}</div></section></div>
 <div class="panels"><div class="panel"><h2>Movimientos recientes del Kardex</h2><div class="table-wrap"><table><thead><tr><th>Hora</th><th>Producto</th><th>Movimiento</th><th class="num">Cantidad</th></tr></thead><tbody>${recent.map(m=>`<tr><td class="subtle">${dtText(m.date)}</td><td>${esc(m.name)}</td><td>${pill(m.kind,m.qtyIn?'green':'amber')}</td><td class="num">${m.qtyIn?'+':'−'}${num(m.qtyIn||m.qtyOut)}</td></tr>`).join('')||empty(4,'Todavía no hay movimientos registrados.')}</tbody></table></div></div><div class="panel"><h2>Productos por reponer</h2><div class="table-wrap"><table><thead><tr><th>Producto</th><th class="num">Disponible</th><th class="num">Mínimo</th></tr></thead><tbody>${low.map(p=>`<tr><td>${esc(p.name)}</td><td class="num">${pill(`${num(p.stock)} ${p.base}`,'red')}</td><td class="num">${num(p.min)}</td></tr>`).join('')||empty(3,'Sin alertas de stock bajo.')}</tbody></table></div><div class="section-note">${currentClosure()?'✓ Día cerrado y aprobado.':'El cierre diario está disponible en «Cierre diario».'}</div></div></div>`;
}
function renderProducts(){return `${caption('La Bodega del Tengre','Productos, presentaciones y cuánto queda en el estante.',button('＋ Agregar producto','new-product','primary')+button('Importar CSV','import')+button('Plantilla CSV','template'))}
 <div class="panel"><div class="toolbar"><input class="input search" id="search-products" placeholder="Buscar por código, nombre o categoría" aria-label="Buscar productos"><span class="fineprint">${db.products.length} productos · 1 ferretería</span></div><div class="table-wrap"><table id="product-table"><thead><tr><th>Código</th><th>Producto</th><th>Unidad / presentación</th><th class="num">Stock</th><th class="num">Costo prom.</th><th class="num">Valor</th><th class="num">Precio venta</th><th>Acción</th></tr></thead><tbody>${db.products.map(p=>`<tr data-search="${esc(`${p.sku} ${p.name} ${p.category} ${p.barcode||''} ${p.brand||''} ${p.spec||''}`.toLowerCase())}"><td><strong>${esc(p.sku)}</strong><div class="muted">${esc(p.category)}</div></td><td>${esc(p.name)}<div class="muted">${esc(p.brand||'')} ${esc(p.spec||'')} · ${esc(p.location||'Sin ubicación')}</div></td><td>${esc(p.base)}${presentations(p).map(x=>`<div class="muted">1 ${esc(x.name)} = ${num(x.factor)} ${esc(p.base)}</div>`).join('')}</td><td class="num">${num(p.stock)} ${esc(p.base)} ${p.stock<=p.min?pill('Bajo','red'):''}</td><td class="num">${money(p.avg)}</td><td class="num">${money(p.stock*p.avg)}</td><td class="num">${money(p.price)}</td><td><button class="btn small" data-action="edit-product" data-id="${p.id}">Editar</button></td></tr>`).join('')||empty(8)}</tbody></table></div></div><p class="fineprint">Agrega productos reales manualmente o importa el CSV del catálogo. Modificar datos del catálogo no altera el historial del Kardex.</p>`}
function renderMovements(){let ms=[...db.movements].reverse();return `${caption('Sube y Baja de Bodega','Compras, ajustes y el rastro de cada producto.',button('＋ Registrar movimiento','new-mov','primary'))}<div class="panel"><div class="toolbar"><span class="fineprint">Cada movimiento conserva fecha, motivo y responsable. Las salidas no pueden exceder el stock.</span></div><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Producto</th><th>Operación</th><th>Referencia</th><th class="num">Entrada</th><th class="num">Salida</th><th class="num">Saldo</th><th>Responsable</th></tr></thead><tbody>${ms.map(m=>`<tr><td>${dtText(m.date)}</td><td><strong>${esc(m.sku)}</strong><div class="muted">${esc(m.name)}</div></td><td>${pill(m.kind,m.qtyIn?'green':'amber')}<div class="muted">${esc(m.note||'')}</div></td><td>${esc(m.ref)}</td><td class="num">${m.qtyIn?num(m.qtyIn):'—'}</td><td class="num">${m.qtyOut?num(m.qtyOut):'—'}</td><td class="num">${num(m.balance)}</td><td>${esc(m.actor)}</td></tr>`).join('')||empty(8)}</tbody></table></div></div>`}
function renderSales(){let recent=[...db.sales].reverse();return `${caption('Caja del Tengre','Arma la venta, registra el pago e imprime el comprobante interno.',button('Ver Kardex','nav-kardex'))}
 <div class="split"><div class="panel"><h2>Nueva venta</h2><form id="form-cart" class="form-grid">${saleProductAutocomplete()}<div class="field"><label for="cart-unit">Presentación</label><select class="select" id="cart-unit" name="unit" disabled><option value="">Selecciona un producto</option></select></div>${nField('qty','Cantidad',1,'number',true,'min="0.001" step="0.001" disabled')}
 <div class="field full"><label for="cart-price">Precio por presentación (S/)</label><input class="input" id="cart-price" name="price" type="number" min="0.01" step="0.01" value="" required disabled></div><div class="field full"><button class="btn primary" type="submit" disabled>＋ Agregar a la venta</button></div></form><p class="fineprint">El precio se puede ajustar por venta. La cantidad descuenta stock según la equivalencia de la presentación.</p></div>
 <div class="panel"><h2>Detalle de venta</h2><form id="form-sale"><div class="form-grid"><div class="field"><label>Tipo de registro interno</label><select name="type" class="select"><option>Boleta interna</option><option>Factura prevista</option></select></div><div class="field"><label>Tipo de documento del cliente</label><select name="docType" class="select"><option value="DNI">DNI</option><option value="RUC">RUC</option></select></div><div class="field"><label>Número de documento *</label><input class="input" name="doc" inputmode="numeric" required placeholder="8 dígitos DNI" minlength="8" maxlength="11"></div><div class="field"><label>Cliente / razón social *</label><input class="input" name="customer" required maxlength="120" placeholder="Nombre completo o razón social"></div><div class="field full"><label>Dirección del cliente (opcional)</label><input class="input" name="customerAddress" maxlength="180" placeholder="Dirección"></div><div class="field"><label>Descuento (S/)</label><input class="input" name="discount" type="number" min="0" step="0.01" value="0"></div><div class="field"><label>Forma de pago</label><select class="select" name="payment"><option>Efectivo</option><option>Tarjeta</option><option>Transferencia</option><option>Otro</option></select></div><div class="field full"><label>Monto recibido (S/)</label><input class="input" name="received" type="number" min="0" step="0.01" value="0"></div></div>
 <div class="table-wrap" style="margin-top:16px"><table><thead><tr><th>Producto</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Importe</th><th></th></tr></thead><tbody>${cart.map((it,i)=>`<tr><td>${esc(it.name)}<div class="muted">${esc(it.unit)}</div></td><td class="num">${num(it.qty)}</td><td class="num">${money(it.price)}</td><td class="num">${money(it.total)}</td><td><button type="button" class="btn small" data-action="remove-cart" data-index="${i}" aria-label="Quitar ${esc(it.name)}">×</button></td></tr>`).join('')||empty(5,'Agrega productos para iniciar la venta.')}</tbody></table></div><div class="receipt-totals"><div><span>Subtotal</span><strong id="sale-subtotal">${money(sum(cart.map(i=>i.total)))}</strong></div><div><span>Descuento</span><strong id="sale-discount">${money(0)}</strong></div><div class="cart-total"><span>Total a pagar</span><strong id="sale-total">${money(sum(cart.map(i=>i.total)))}</strong></div><div><span>Vuelto estimado</span><strong id="sale-change">${money(0)}</strong></div></div>
 <button type="submit" class="btn primary" ${cart.length?'':'disabled'}>Registrar venta y habilitar impresión</button></form></div></div>
 <div class="panel"><div class="toolbar"><div><h2 style="margin:0">Historial de ventas</h2><small>Las impresiones son comprobantes internos de la demo.</small></div><div class="field"><label for="receipt-size">Tamaño de impresión</label><select class="select" id="receipt-size"><option value="80">Térmico · 80 mm</option><option value="a4">A4</option></select></div></div><div class="table-wrap"><table><thead><tr><th>Registro interno</th><th>Fecha</th><th>Cliente</th><th>Vendedor / caja</th><th class="num">Total</th><th>Imprimir</th></tr></thead><tbody>${recent.map(s=>`<tr><td><strong>${esc(s.code)}</strong></td><td>${dtText(s.date)}</td><td>${esc(s.customer)}</td><td>${esc(s.actor)}</td><td class="num">${money(s.total)}</td><td><button class="btn small" data-action="print-sale" data-id="${esc(s.id)}">Imprimir boleta</button></td></tr>`).join('')||empty(6,'Aún no hay ventas.')}</tbody></table></div></div>`}
function renderKardexSales(){
 const salesToday=todaySales(),salesWeek=rangeSales(7),now=new Date();
 const salesMonth=db.sales.filter(s=>{const d=new Date(s.date);return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()});
 const today=dateOnly(),defaultStart=shiftDate(today,-6),from=salesStart||defaultStart,to=salesEnd||today;
 const selectedSales=db.sales.filter(s=>dateOnly(s.date)>=from&&dateOnly(s.date)<=to);
 const graph=salesBuckets(from,to,selectedSales),recent=[...selectedSales].reverse();
 return `<section class="kardex-sales-dashboard" aria-labelledby="kardex-sales-title"><div class="section-heading"><div><h2 id="kardex-sales-title">Dashboard de ventas</h2><p>Estadísticas reales e historial de ventas por periodo.</p></div></div>
 <div class="stats three-stats"><div class="stat"><small>Ventas de hoy</small><div class="number">${money(sum(salesToday.map(s=>s.total)))}</div><div class="hint">${salesToday.length} ventas</div></div><div class="stat"><small>Últimos 7 días</small><div class="number">${money(sum(salesWeek.map(s=>s.total)))}</div><div class="hint">${salesWeek.length} ventas</div></div><div class="stat"><small>Este mes</small><div class="number">${money(sum(salesMonth.map(s=>s.total)))}</div><div class="hint">${salesMonth.length} ventas</div></div></div>
 <div class="panel date-range-panel"><div class="range-label"><strong>Consultar ventas por fechas</strong><span>El rango se aplica a la gráfica y al historial</span></div><div class="date-range-controls"><label>Desde<input id="sales-from" class="input" type="date" value="${from}" max="${today}"></label><label>Hasta<input id="sales-to" class="input" type="date" value="${to}" max="${today}"></label><button class="btn primary" data-action="apply-sales-range">Aplicar rango</button><button class="btn" data-action="clear-sales-range">Últimos 7 días</button></div></div>
 ${salesTrendPanel(`Ventas por ${graph.unit} · ${from} al ${to}`,graph.buckets,graph.unit)}
 <div class="panel"><h2>Historial de ventas · ${from} al ${to}</h2><div class="table-wrap"><table><thead><tr><th>Registro interno</th><th>Fecha y hora</th><th>Cliente</th><th>Vendedor / caja</th><th class="num">Total</th></tr></thead><tbody>${recent.map(s=>`<tr><td><strong>${esc(s.code)}</strong></td><td>${dtText(s.date)}</td><td>${esc(s.customer||'')}</td><td>${esc(s.actor||'')}</td><td class="num">${money(s.total)}</td></tr>`).join('')||empty(5,'No hay ventas registradas en este rango de fechas.')}</tbody></table></div></div></section>`;
}
function renderKardex(){if(!db.products.length)return caption('Libreta de Bodega','Agrega un producto para generar el reporte.');if(!selectedKardex||!db.products.find(p=>p.id===selectedKardex))selectedKardex=db.products[0].id;let p=db.products.find(x=>x.id===selectedKardex);let m=db.movements.filter(x=>x.pid===p.id&&(!dateStart||dateOnly(x.date)>=dateStart)&&(!dateEnd||dateOnly(x.date)<=dateEnd));let last=m.at(-1);let totalIn=sum(m.map(x=>x.qtyIn)),totalOut=sum(m.map(x=>x.qtyOut));return `${caption('La Libreta de Bodega','Historial por producto, periodo, cantidades y costos.',button('↓ Exportar CSV','export-kardex','primary')+button('Imprimir','print-kardex'))}
 ${renderKardexSales()}
 <div class="panel"><div class="toolbar"><div class="field"><label>Producto</label>${selProducts('kpid',selectedKardex)}</div><div class="field"><label>Desde</label><input id="k-from" class="input" type="date" value="${dateStart}"></div><div class="field"><label>Hasta</label><input id="k-to" class="input" type="date" value="${dateEnd}"></div>${button('Limpiar fechas','clear-kardex')}</div><div class="metrics-strip"><span><small>Stock actual</small> <strong>${num(p.stock)} ${esc(p.base)}</strong></span><span><small>Costo promedio</small> <strong>${money(p.avg)}</strong></span><span><small>Valor actual</small> <strong>${money(p.stock*p.avg)}</strong></span></div></div>
 <div class="panel"><h2>Movimientos · ${esc(p.sku)} — ${esc(p.name)}</h2><div class="table-wrap"><table id="kardex-table"><thead><tr><th>Fecha</th><th>Concepto / Referencia</th><th class="num">Entrada</th><th class="num">Salida</th><th class="num">Saldo</th><th class="num">Costo unitario</th><th class="num">Costo entrada</th><th class="num">Costo salida</th><th class="num">Saldo valorizado</th></tr></thead><tbody>${m.map(x=>`<tr><td>${dtText(x.date)}</td><td><strong>${esc(x.kind)}</strong> · ${esc(x.ref)}<div class="muted">${esc(x.note||'')}</div></td><td class="num">${x.qtyIn?num(x.qtyIn):'—'}</td><td class="num">${x.qtyOut?num(x.qtyOut):'—'}</td><td class="num"><strong>${num(x.balance)}</strong></td><td class="num">${money(x.unitCost)}</td><td class="num">${x.qtyIn?money(x.costIn):'—'}</td><td class="num">${x.qtyOut?money(x.costOut):'—'}</td><td class="num"><strong>${money(x.balanceValue)}</strong></td></tr>`).join('')||empty(9,'No hay movimientos en el periodo seleccionado.')}</tbody></table></div><div class="metrics-strip"><span><small>Entradas del periodo</small> <strong>+${num(totalIn)}</strong></span><span><small>Salidas del periodo</small> <strong>−${num(totalOut)}</strong></span><span><small>Saldo del último movimiento mostrado</small> <strong>${last?num(last.balance):'—'}</strong></span></div><p class="fineprint">Unidades expresadas en ${esc(p.base)}. Método de costo: promedio ponderado móvil. El saldo del historial es el registrado tras cada movimiento, incluso cuando se filtra por fechas; no representa un libro SUNAT certificado.</p></div>`}
function renderClosure(){const cl=currentClosure(),ss=todaySales(),ms=todayMov(),todayAud=db.audit.filter(a=>dateOnly(a.date)===dateOnly()),pending=ss.length;const allowed=canManage();return `${caption('Cuadre de Caja','Revisión y aprobación del responsable · '+dateOnly())}
 <div class="stats"><div class="stat"><small>Ventas registradas</small><div class="number">${ss.length}</div><div class="hint">${money(sum(ss.map(x=>x.total)))}</div></div><div class="stat"><small>Movimientos de stock</small><div class="number">${ms.length}</div><div class="hint">Excluye inventario inicial</div></div><div class="stat"><small>Correcciones / ajustes</small><div class="number">${ms.filter(x=>x.kind.startsWith('AJUSTE')).length}</div><div class="hint">Revisar razones de ajustes</div></div><div class="stat"><small>Documentos por emitir</small><div class="number">${pending}</div><div class="hint">No enviados ni emitidos electrónicamente</div></div></div>
 ${cl?`<div class="success"><strong>✓ Cierre aprobado</strong> por ${esc(cl.actor)} a las ${dtText(cl.date)}. Los movimientos posteriores quedan bloqueados durante el día.${cl.sentSimulated?`<br><strong>✓ Simulación de envío registrada</strong> el ${dtText(cl.simulatedAt)} (${cl.simulatedCount} registros). No se transmitió nada a SUNAT.`:''}</div>`:`<div class="alert"><strong>Revisión pendiente.</strong> Antes de aprobar, verifica importes, movimientos, ajustes y registros de auditoría. Cambia el usuario de prueba a Especialista para habilitar el cierre.</div>`}
 <div class="panels" style="margin-top:16px"><div class="panel"><h2>Operaciones registradas hoy</h2><div class="review-list">${ss.map(s=>`<div class="review-row"><span><strong>${esc(s.code)}</strong> · ${esc(s.type)} · ${esc(s.customer||'Mostrador')}</span><strong>${money(s.total)}</strong></div>`).join('')||'<p>No hay ventas hoy.</p>'}</div></div><div class="panel"><h2>Bitácora de auditoría</h2><div class="review-list">${[...todayAud].reverse().map(a=>`<div class="review-row"><span><strong>${esc(a.action)}</strong><br>${esc(a.detail)}<br><span class="muted">${esc(a.actor)} · ${dtText(a.date)}</span></span></div>`).join('')||'<p>Sin acciones registradas.</p>'}</div></div></div>
 <div class="panel"><h2>Autorización de cierre y transmisión</h2><p>El visto bueno bloquea las operaciones del día en esta demo. El botón de SUNAT solicita una segunda confirmación, pero <strong>no envía nada</strong>: la integración tributaria todavía no existe.</p><div class="actions"><button class="btn primary" data-action="approve-close" ${cl||!allowed?'disabled':''}>✓ Dar visto bueno al cierre</button><button class="btn" data-action="sunat-send" ${!cl||!allowed||cl.sentSimulated?'disabled':''}>⇧ ${cl?.sentSimulated?'Simulación registrada':'Enviar a SUNAT (solo demostración)'}</button>${button('↓ Reporte cierre CSV','export-close')}</div><p class="fineprint">No reemplaza la emisión tributaria. En producción serán necesarios una cola de documentos válidos, firma digital, reglas tributarias, respuesta CDR y control de errores.</p></div>`}
function renderConfig(){return `${caption('Cajón de Copias','Respaldos y herramientas para cuidar los datos del local.')}
 <div class="panel"><h2>Importar y exportar</h2><p>La demo utiliza <strong>localStorage</strong>: los datos se guardan únicamente en este navegador y perfil. No está preparado para múltiples usuarios, cajas ni equipos.</p><div class="actions">${button('↓ Copia JSON completa','backup','primary')}${button('↑ Restaurar copia JSON','restore')}${button('↓ Plantilla de productos','template')}${button('↑ Importar productos CSV','import')}</div></div>
 <div class="panel"><h2>Criterios para revisar usabilidad</h2><p>Metas iniciales para la evaluación con usuarios del negocio; todavía deben medirse en una sesión de prueba.</p><ul class="info-list"><li>Completar una venta habitual en menos de 60 segundos después de encontrar el producto.</li><li>Registrar una venta en no más de 4 acciones principales y sin errores de stock, cantidad o pago.</li><li>Encontrar un producto por código o nombre en menos de 10 segundos.</li><li>Mostrar mensajes de error claros junto al dato que requiere corrección y conservar el carrito.</li><li>Completar venta, movimiento y cierre usando teclado; comprobar foco visible y lectura en móvil.</li><li>Revisar contraste, tamaño de texto y que total, vuelto y stock se distingan con claridad.</li></ul></div>
 <div class="panel"><h2>Limitaciones y próximos componentes</h2><ul class="info-list"><li>Sin backend, base de datos central ni autentificación real; los roles son simulados.</li><li>No genera XML UBL, firma digital, PDF tributario, series fiscales ni comprobantes reales.</li><li>No se conecta con SUNAT ni OSE; no existe envío ni CDR.</li><li>No implementa devoluciones, notas de crédito, compras con impuestos ni cierres históricos editables.</li><li>La moneda y los costos del ejemplo son referenciales. No usar como sistema contable o comercial real.</li></ul></div>
 <div class="panel"><h2>Reiniciar datos de demostración</h2><p>Elimina todos los cambios de este navegador y restaura los 12 artículos de muestra.</p>${button('Restablecer demostración','reset','danger')}</div>`}
function productForm(p){let edit=!!p;return `<h2>${edit?'Editar producto':'Nuevo producto'}</h2><form id="form-product" class="form-grid"><input type="hidden" name="id" value="${p?.id||''}">${nField('sku','Código / SKU',p?.sku||'')}${nField('name','Nombre del producto',p?.name||'')}${nField('category','Categoría',p?.category||'Ferretería')}${nField('brand','Marca',p?.brand||'', 'text',false)}${nField('spec','Medida / material',p?.spec||'', 'text',false)}${nField('barcode','Código de barras',p?.barcode||'', 'text',false)}${nField('location','Estante / ubicación',p?.location||'', 'text',false)}${nField('packPrice','Precio presentación 1',presentations(p||{})[0]?.price||0,'number',true,'min="0" step="0.01"')}${nField('packPrice2','Precio presentación 2',presentations(p||{})[1]?.price||0,'number',true,'min="0" step="0.01"')}<div class="field"><label>Unidad base</label><select class="select" name="base">${['unidad','metro','kg','litro','bolsa','galón','pieza','otro'].map(u=>`<option ${p?.base===u?'selected':''}>${u}</option>`).join('')}</select></div>${nField('pack','Presentación de compra/venta 1 (opcional)',presentations(p||{} )[0]?.name||'', 'text',false,'placeholder="Ejemplo: caja, rollo, paquete"')}${nField('factor','Unidades base por presentación 1',presentations(p||{} )[0]?.factor||1,'number',true,'min="1" step="0.001"')}${nField('pack2','Presentación adicional 2 (opcional)',presentations(p||{} )[1]?.name||'', 'text',false,'placeholder="Ejemplo: paquete de 10"')}${nField('factor2','Unidades base por presentación 2',presentations(p||{} )[1]?.factor||1,'number',true,'min="1" step="0.001"')}${nField('price','Precio de venta por unidad base (S/)',p?.price||0,'number',true,'min="0" step="0.01"')}${nField('min','Stock mínimo en unidades base',p?.min||0,'number',true,'min="0" step="0.001"')}${!edit?`${nField('initial','Stock inicial (unidad base)',0,'number',true,'min="0" step="0.001"')}${nField('cost','Costo inicial por unidad base (S/)',0,'number',true,'min="0" step="0.0001"')}`:''}<div class="field full"><div class="section-note">${edit?'Para cambiar stock o costo usa «Movimientos»; el Kardex no debe reescribirse.':'El stock inicial quedará registrado como apertura en el Kardex.'}</div></div><div class="field full"><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="submit" class="btn primary">Guardar producto</button></div></div></form>`}
function movementForm(){if(!db.products.length)return '<h2>No hay productos</h2>';return `<h2>Registrar movimiento</h2><form id="form-movement" class="form-grid"><div class="field full"><label>Producto</label>${selProducts()}</div><div class="field"><label>Movimiento</label><select class="select" name="kind"><option value="COMPRA">Compra / ingreso</option><option value="AJUSTE +">Ajuste positivo</option><option value="AJUSTE -">Ajuste negativo</option></select></div><div class="field"><label>Presentación</label><select class="select" name="unit" id="movement-unit">${unitOptions(db.products[0])}</select></div>${nField('qty','Cantidad en presentación elegida',1,'number',true,'min="0.001" step="0.001"')}${nField('cost','Costo por presentación (S/)',db.products[0]?.avg||0,'number',true,'min="0" step="0.0001"')}${nField('ref','Referencia / documento','COMPRA-INTERNA') }<div class="field full"><label>Motivo / observación</label><input class="input" name="note" required placeholder="Motivo verificable del movimiento"></div><div class="field full"><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="submit" class="btn primary">Registrar movimiento</button></div></div></form>`}
function openModal(html){$('#modal-body').innerHTML=html;$('#modal').showModal()}
function closeModal(){$('#modal').close();}
function download(name,content,type='text/csv;charset=utf-8'){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function csvCell(v){let s=String(v??'');return /[;\n\r"]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
function csv(rows){return '\ufeff'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')}
function kardexRows(){let p=db.products.find(x=>x.id===selectedKardex);return p?db.movements.filter(x=>x.pid===p.id&&(!dateStart||dateOnly(x.date)>=dateStart)&&(!dateEnd||dateOnly(x.date)<=dateEnd)):[]}
function exportKardex(){let p=db.products.find(x=>x.id===selectedKardex);if(!p)return;let rows=[['Fecha','Producto','Código','Movimiento','Referencia','Motivo','Unidad base','Entrada','Salida','Saldo','Costo unitario','Valor entrada','Valor salida','Costo promedio','Saldo valorizado','Responsable'],...kardexRows().map(m=>[dtText(m.date),p.name,p.sku,m.kind,m.ref,m.note,p.base,m.qtyIn,m.qtyOut,m.balance,m.unitCost,m.costIn,m.costOut,m.avgCost,m.balanceValue,m.actor])];download(`kardex_${p.sku}_${dateOnly()}.csv`,csv(rows))}
function exportClose(){let rows=[['Cierre diario',dateOnly()],['Registro','Fecha','Tipo','Cliente','Total','Estado'],...todaySales().map(s=>[s.code,dtText(s.date),s.type,s.customer,s.total,'Pendiente generación electrónica']),[],['Movimientos','Producto','Tipo','Entrada','Salida','Saldo','Motivo'],...todayMov().map(m=>[dtText(m.date),m.name,m.kind,m.qtyIn,m.qtyOut,m.balance,m.note])];download(`cierre_${dateOnly()}.csv`,csv(rows))}
function csvParse(data){let firstLine=data.split(/\r?\n/,1)[0],sep=(firstLine.match(/;/g)||[]).length>(firstLine.match(/,/g)||[]).length?';':',';let out=[],row=[],field='',q=false;for(let i=0;i<data.length;i++){let c=data[i];if(c==='"'){if(q&&data[i+1]==='"'){field+='"';i++}else q=!q}else if(c===sep&&!q){row.push(field);field=''}else if((c==='\r'||c==='\n')&&!q){if(c==='\r'&&data[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))out.push(row);row=[];field=''}else field+=c}row.push(field);if(row.some(x=>x.trim()))out.push(row);return out}
async function importCSV(file){let rows=csvParse((await file.text()).replace(/^\ufeff/,''));if(rows.length<2)throw Error('CSV vacío o sin registros.');let header=rows.shift().map(x=>x.toLowerCase().trim());let required=['codigo','nombre','categoria','unidad_base','presentacion','factor','precio_unitario','costo_unitario','stock_inicial','stock_minimo'];if(required.some(x=>!header.includes(x)))throw Error('Columnas incorrectas. Descarga y usa la plantilla CSV.');let count=0,skipped=[];ensureOpen();for(let r of rows){let obj=Object.fromEntries(header.map((h,i)=>[h,r[i]?.trim()||'']));try{if(!obj.codigo||!obj.nombre||db.products.some(p=>p.sku.toLowerCase()===obj.codigo.toLowerCase())){skipped.push(obj.codigo);continue}let p={id:uid(),sku:obj.codigo,name:obj.nombre,category:obj.categoria||'General',base:obj.unidad_base||'unidad',pack:obj.presentacion,factor:Number(obj.factor)||1,price:Number(obj.precio_unitario)||0,stock:0,avg:0,min:Number(obj.stock_minimo)||0};let stock=Number(obj.stock_inicial)||0,cost=Number(obj.costo_unitario)||0;if([p.factor,p.price,p.min,stock,cost].some(x=>!Number.isFinite(x)||x<0)||p.factor<1)throw Error('Números inválidos');db.products.push(p);if(stock>0)addMov(db,p,'APERTURA',stock,cost,'IMPORTADO','Carga inicial CSV',role());count++}catch(e){skipped.push(obj.codigo)}}audit('IMPORTACIÓN',`${count} productos cargados desde CSV; omitidos: ${skipped.length}.`);await save();page='productos';render();toast(`${count} productos importados; ${skipped.length} omitidos. Consulta códigos repetidos o datos inválidos.`)}
function updatePresentation(parent,field,unitField,priceField){let form=$(parent),p=db.products.find(x=>x.id===form?.elements.pid.value),unit=$(unitField);if(!p||!unit)return;unit.innerHTML=unitOptions(p);let cost=$(priceField);if(cost){cost.value=round(p.price,2)}}

// Controles y operaciones del prototipo (sin comunicación externa).
function requireNumber(value,label,{min=0,positive=false}={}){
 const n=Number(value);
 if(!Number.isFinite(n)||n<min||(positive&&n<=0))throw Error(`${label}: escribe un número válido${positive?' mayor que cero':''}.`);
 return n;
}
function getProd(id){let p=db.products.find(x=>x.id===id);if(!p)throw Error('Producto no encontrado.');return p}
function canManage(){return ['admin','supervisor','specialist'].includes(window.sessionRole)}
function updateCartPrice(){
 const form=$('#form-cart');if(!form)return;
 const p=db.products.find(x=>x.id===form.elements.pid.value);if(!p)return;
 const choice=unitChoice(p,form.elements.unit.value);$('#cart-price').value=round(choice.price??(p.price*choice.factor),2);
}
function updateMovementCost(){
 const form=$('#form-movement');if(!form)return;
 const p=db.products.find(x=>x.id===form.elements.pid.value);if(!p)return;
 const choice=unitChoice(p,form.elements.unit.value);form.elements.cost.value=round(p.avg*choice.factor,4);
}
async function onClickAction(action,el){
 switch(action){
  case 'nav-ventas':page='ventas';render();break;
  case 'choose-sale-product':chooseSaleProduct(el.dataset.id);break;
  case 'nav-kardex':page='kardex';render();break;
  case 'new-product':ensureOpen();openModal(productForm());break;
  case 'edit-product':ensureOpen();openModal(productForm(getProd(el.dataset.id)));break;
  case 'new-mov':ensureOpen();openModal(movementForm());break;
  case 'close-modal':closeModal();break;
  case 'remove-cart':cart.splice(Number(el.dataset.index),1);render();break;
  case 'clear-kardex':dateStart='';dateEnd='';render();break;
  case 'apply-sales-range':{const from=$('#sales-from')?.value||'',to=$('#sales-to')?.value||'';if(!from||!to)throw Error('Selecciona ambas fechas para consultar el rango.');if(from>to)throw Error('La fecha Desde debe ser anterior o igual a Hasta.');salesStart=from;salesEnd=to;render();break;}
  case 'clear-sales-range':salesStart='';salesEnd='';render();break;
  case 'export-kardex':exportKardex();toast('Archivo Kardex CSV descargado.');break;
  case 'print-kardex':window.print();break;
  case 'print-sale':printSale(el.dataset.id);break;
  case 'export-close':exportClose();toast('Archivo de cierre CSV descargado.');break;
  case 'approve-close':{
   if(!canManage())throw Error('Se requiere el rol Especialista, Supervisor o Administrador.');
   ensureOpen();
   if(!window.confirm('¿Confirmas que revisaste las operaciones y deseas dar el visto bueno al cierre de hoy? Las nuevas operaciones de este día quedarán bloqueadas.'))break;
   const cl={id:uid(),day:dateOnly(),date:new Date().toISOString(),actor:role(),sentSimulated:false};
   db.closures.push(cl);audit('CIERRE APROBADO',`Cierre de ${cl.day} aprobado. Operaciones bloqueadas.`);
   await save();render();toast('Cierre diario aprobado.');break;
  }
  case 'sunat-send':{
   if(!canManage())throw Error('Se requiere el rol Especialista, Supervisor o Administrador.');
   const cl=currentClosure();if(!cl)throw Error('Primero aprueba el cierre diario.');
   if(cl.sentSimulated){toast('Este cierre ya tiene una simulación de envío registrada.');break;}
   const intended=todaySales().filter(s=>s.type!=='Nota de venta').length;
   if(!window.confirm(`DEMOSTRACIÓN: ¿Está seguro de que desea SIMULAR el envío de ${intended} documentos previstos a SUNAT?\n\nNo se emitirán ni enviarán comprobantes reales.`))break;
   cl.sentSimulated=true;cl.simulatedAt=new Date().toISOString();cl.simulatedCount=intended;
   audit('SIMULACIÓN SUNAT',`Se simuló el botón de envío de ${intended} ventas internas; no hubo conexión ni CDR.`);
   await save();render();toast(`Simulación completada: ${intended} registros. Ningún envío real a SUNAT.`);break;
  }
  case 'backup':{
   download(`el_tengre_respaldo_${dateOnly()}.json`,JSON.stringify({format:'ferrecontrol-demo-v1',exportedAt:new Date().toISOString(),data:db},null,2),'application/json');
   toast('Respaldo JSON descargado.');break;
  }
  case 'template':{
   const header=['codigo','nombre','categoria','unidad_base','presentacion','factor','precio_unitario','costo_unitario','stock_inicial','stock_minimo'];
   const example=['EJM-001','Martillo de acero 16 oz','Herramientas','unidad','caja',6,28,19,12,3];
   download('plantilla_productos_el_tengre.csv',csv([header,example]));toast('Plantilla descargada.');break;
  }
  case 'import':ensureOpen();pickFile('.csv,text/csv',async(file)=>{await importCSV(file)});break;
  case 'restore':{
   if(!window.confirm('¿Deseas restaurar un respaldo JSON? Esto reemplazará todos los datos de la demo en este navegador.'))break;
   pickFile('.json,application/json',async(file)=>{
    const imported=JSON.parse(await file.text());const data=imported?.format==='ferrecontrol-demo-v1'?imported.data:imported;
    if(!data||!Array.isArray(data.products)||!Array.isArray(data.movements)||!Array.isArray(data.sales)||!Array.isArray(data.closures)||!Array.isArray(data.audit))throw Error('Archivo incompatible o incompleto.');
    if(data.products.some(p=>!p.id||!p.sku||!Number.isFinite(p.stock)||p.stock<0||!Number.isFinite(p.avg)||p.avg<0))throw Error('El respaldo contiene productos inválidos.');
    for(const k of ['suppliers','purchases','customers','quotes','returns','cashSessions','cashMoves','receipts'])data[k] ||= [];db=data;cart=[];selectedKardex='';await save();location.reload();toast('Respaldo restaurado en el servidor local.');
   });break;
  }
  case 'reset':{
   if(!window.confirm('¿Eliminar todos los movimientos de esta demo y volver a los 12 productos ficticios iniciales?'))break;
   db=seed();cart=[];selectedKardex='';dateStart='';dateEnd='';await save();page='dashboard';render();toast('Datos de demostración restablecidos.');break;
  }
 }
}
function pickFile(accept,cb){
 const input=document.createElement('input');input.type='file';input.accept=accept;input.style.display='none';document.body.appendChild(input);
 input.addEventListener('change',async()=>{
  try{if(input.files?.[0])await cb(input.files[0]);}catch(e){toast(`Error: ${e.message}`)}finally{input.remove()}
 },{once:true});input.click();
}
async function addProductFromForm(form){
 ensureOpen();let d=Object.fromEntries(new FormData(form));const id=d.id.trim(), sku=d.sku.trim(), name=d.name.trim(),cat=d.category.trim();
 if(!sku||!name)throw Error('Código y nombre son obligatorios.');
 if(db.products.some(p=>p.sku.toLowerCase()===sku.toLowerCase()&&p.id!==id))throw Error('Ya existe otro producto con ese código.');
 const factor=requireNumber(d.factor,'Equivalencia',{min:1}),price=requireNumber(d.price,'Precio'),min=requireNumber(d.min,'Stock mínimo');
 if(id){const p=getProd(id);if(db.movements.some(m=>m.pid===p.id)&&p.base!==d.base)throw Error('No cambies la unidad base de un producto con movimientos. Crea otro producto para conservar el Kardex.');
  const pres=[{name:d.pack.trim(),factor,price:requireNumber(d.packPrice,'Precio presentación 1')||round(price*factor,2)},{name:d.pack2.trim(),factor:requireNumber(d.factor2,'Equivalencia de presentación 2',{min:1}),price:requireNumber(d.packPrice2,'Precio presentación 2')||round(price*requireNumber(d.factor2,'Equivalencia de presentación 2',{min:1}),2)}].filter(x=>x.name);Object.assign(p,{brand:d.brand,spec:d.spec,barcode:d.barcode,location:d.location,sku,name,category:cat,base:d.base,pack:pres[0]?.name||'',factor:pres[0]?.factor||1,presentations:pres,price,min});
  audit('PRODUCTO EDITADO',`${sku}: ${name}; presentación ${p.pack||p.base}, equivalencia ${factor}.`);
 }else{
  const initial=requireNumber(d.initial,'Stock inicial'),cost=requireNumber(d.cost,'Costo inicial');
  const factor2=requireNumber(d.factor2,'Equivalencia de presentación 2',{min:1});const pres=[{name:d.pack.trim(),factor,price:requireNumber(d.packPrice,'Precio presentación 1')||round(price*factor,2)},{name:d.pack2.trim(),factor:factor2,price:requireNumber(d.packPrice2,'Precio presentación 2')||round(price*factor2,2)}].filter(x=>x.name);let p={id:uid(),brand:d.brand,spec:d.spec,barcode:d.barcode,location:d.location,sku,name,category:cat||'General',base:d.base,pack:pres[0]?.name||'',factor:pres[0]?.factor||1,presentations:pres,price,stock:0,avg:0,min};
  db.products.push(p);if(initial>0)addMov(db,p,'APERTURA',initial,cost,'ALTA', 'Inventario inicial',role());
  audit('PRODUCTO NUEVO',`${sku}: ${name}. Stock inicial ${initial} ${p.base}.`);
 }
 await save();closeModal();render();toast('Producto guardado.');
}
async function addMovementFromForm(form){
 ensureOpen();const d=Object.fromEntries(new FormData(form)),p=getProd(d.pid);
 const units=requireNumber(d.qty,'Cantidad',{positive:true}),choice=unitChoice(p,d.unit),factor=choice.factor;
 const qty=round(units*factor,4),costTotal=requireNumber(d.cost,'Costo por presentación'),cost=costTotal/factor;
 const kind=d.kind;if(!['COMPRA','AJUSTE +','AJUSTE -'].includes(kind))throw Error('Movimiento desconocido.');
 const note=d.note.trim();if(!note)throw Error('Indica el motivo del movimiento.');
 const ref=d.ref.trim()||'INTERNO';
 addMov(db,p,kind,qty,cost,ref,note,role());
 audit('MOVIMIENTO',`${kind} · ${p.sku}: ${qty} ${p.base}; motivo: ${note}`);
 await save();closeModal();render();toast('Movimiento registrado en el Kardex.');
}
function addCartItem(form){
 ensureOpen();const p=getProd(form.elements.pid.value);
 const unit=form.elements.unit.value,choice=unitChoice(p,unit),qt=requireNumber(form.elements.qty.value,'Cantidad',{positive:true});
 const price=requireNumber(form.elements.price.value,'Precio de venta',{positive:true}),factor=choice.factor;
 const qtyBase=round(qt*factor,4);
 const inCart=cart.filter(it=>it.pid===p.id).reduce((a,it)=>a+it.qtyBase,0);
 if(qtyBase+inCart>p.stock+1e-8)throw Error(`Stock insuficiente de ${p.name}. Disponible: ${num(p.stock)} ${p.base}; reservado en venta: ${num(inCart)}.`);
 cart.push({pid:p.id,name:p.name,unit:choice.name,qty:qt,qtyBase,price,total:round(qt*price)});
 render();toast(`${p.name} agregado a la venta.`);
}
async function confirmSale(form){
 ensureOpen();if(!cart.length)throw Error('Agrega productos para registrar la venta.');
 const d=Object.fromEntries(new FormData(form)),type=d.type;
 if(!['Boleta interna','Factura prevista'].includes(type))throw Error('Tipo de registro no reconocido.');
 const doc=d.doc.trim(),customer=d.customer.trim(),docType=d.docType;
 if(!customer)throw Error('El nombre o razón social del cliente es obligatorio.');
 if(!/^\d+$/.test(doc)||(docType==='DNI'&&doc.length!==8)||(docType==='RUC'&&doc.length!==11))throw Error(`Ingresa un ${docType} válido de ${docType==='DNI'?8:11} dígitos.`);
 if(type==='Factura prevista'&&docType!=='RUC')throw Error('Para una factura prevista selecciona RUC.');
 const subtotal=sum(cart.map(x=>x.total)),discount=requireNumber(d.discount,'Descuento');if(discount>subtotal)throw Error('El descuento no puede ser mayor que el subtotal.');
 const total=round(subtotal-discount);if(total<=0)throw Error('El total de la venta debe ser mayor que cero.');
 if(!['Efectivo','Tarjeta','Transferencia','Otro'].includes(d.payment))throw Error('Selecciona una forma de pago válida.');
 const received=requireNumber(d.received,'Monto recibido');if(d.payment==='Efectivo'&&received<total)throw Error('El monto recibido en efectivo no alcanza el total.');
 const requested={};for(const it of cart){requested[it.pid]=(requested[it.pid]||0)+it.qtyBase}
 for(const [id,qty] of Object.entries(requested)){const p=getProd(id);if(qty>p.stock+1e-8)throw Error(`Stock insuficiente para ${p.name}.`)}
 const next=db.sales.length+1,code=`V-${String(next).padStart(5,'0')}`;
 const sale={id:uid(),code,date:new Date().toISOString(),type,docType,doc,customer,customerAddress:d.customerAddress.trim(),items:cart.map(x=>({...x})),subtotal,discount,total,payment:d.payment,received,change:round(Math.max(0,received-total)),actor:role(),taxStatus:'SIN_EMITIR',internal:true};
 for(const it of cart){const p=getProd(it.pid);addMov(db,p,'VENTA',it.qtyBase,NaN,code,`${it.qty} ${it.unit}; venta interna`,role())}
 db.sales.push(sale);audit('VENTA',`${code}: ${type} prevista, ${money(sale.total)}, ${sale.items.length} líneas. Documento tributario NO emitido.`);
 await save();cart=[];render();toast(`Venta ${code} registrada. Ya puedes imprimir su boleta interna.`);
}
function printSale(id){const sale=db.sales.find(s=>s.id===id);if(!sale)throw Error('Venta no encontrada.');const paper=$('#receipt-size')?.value||'80';const itemRows=sale.items.map(it=>`<tr><td>${esc(it.name)}<small>${num(it.qty)} ${esc(it.unit)} × ${money(it.price)}</small></td><td>${money(it.total)}</td></tr>`).join('');$('#print-receipt').className=paper==='a4'?'paper-a4':'paper-80';document.getElementById('receipt-page-style')?.remove();const pageStyle=document.createElement('style');pageStyle.id='receipt-page-style';pageStyle.textContent=paper==='a4'?'@page{size:A4 portrait;margin:12mm}':'@page{size:80mm auto;margin:3mm}';document.head.appendChild(pageStyle);document.body.dataset.printing='receipt';$('#print-receipt').innerHTML=`<header class="receipt-head"><h1>${esc(db.settings?.name||"Ferretería El Tengre")}</h1><p>${esc(db.settings?.address||"")}<br>Teléfono: ${esc(db.settings?.phone||"")}<br>RUC: ${esc(db.settings?.ruc||"")}</p><strong>COMPROBANTE INTERNO DE LA DEMO</strong></header><div class="receipt-meta"><b>N.º ${esc(sale.code)}</b><span>${dtText(sale.date)}</span></div><p><b>Cliente:</b> ${esc(sale.customer)}<br><b>${esc(sale.docType||'Documento')}:</b> ${esc(sale.doc)}${sale.customerAddress?`<br><b>Dirección:</b> ${esc(sale.customerAddress)}`:''}<br><b>Vendedor / caja:</b> ${esc(sale.actor)}</p><table class="receipt-items"><thead><tr><th>Descripción</th><th>Total</th></tr></thead><tbody>${itemRows}</tbody></table><div class="receipt-sum"><div><span>Subtotal</span><b>${money(sale.subtotal??sale.total)}</b></div><div><span>Descuento</span><b>${money(sale.discount||0)}</b></div><div class="receipt-grand"><span>TOTAL</span><b>${money(sale.total)}</b></div><div><span>Forma de pago</span><b>${esc(sale.payment||'No registrada')}</b></div><div><span>Recibido</span><b>${money(sale.received||0)}</b></div><div><span>Vuelto</span><b>${money(sale.change||0)}</b></div></div><footer>¡Gracias por su compra!<br>Documento interno de demostración. No es boleta ni factura tributaria.<br>No emitido ni enviado a SUNAT.</footer>`;window.onafterprint=()=>{delete document.body.dataset.printing;document.getElementById('receipt-page-style')?.remove()};window.print();}
function refreshSaleTotals(){const form=$('#form-sale');if(!form)return;const subtotal=sum(cart.map(x=>x.total)),discount=Math.max(0,Number(form.elements.discount.value)||0),total=Math.max(0,subtotal-discount),received=Math.max(0,Number(form.elements.received.value)||0);$('#sale-subtotal').textContent=money(subtotal);$('#sale-discount').textContent=money(discount);$('#sale-total').textContent=money(total);$('#sale-change').textContent=money(Math.max(0,received-total));}
// Delegación de eventos; las pantallas se regeneran dinámicamente.
document.addEventListener('click',async e=>{
 if(saving)return;const target=e.target.closest('[data-page],[data-action]');if(!target)return;
 try{if(target.dataset.page){page=target.dataset.page;render();return}if(target.dataset.action)await onClickAction(target.dataset.action,target)}catch(err){toast(err.message||'Ocurrió un error.')}
});
document.addEventListener('submit',async e=>{
 if(saving){e.preventDefault();return}const fid=e.target.getAttribute('id');if(!['form-product','form-movement','form-cart','form-sale'].includes(fid))return;e.preventDefault();
 const before=JSON.stringify(db);try{switch(fid){case 'form-product':await addProductFromForm(e.target);break;case 'form-movement':await addMovementFromForm(e.target);break;case 'form-cart':addCartItem(e.target);break;case 'form-sale':await confirmSale(e.target);break;}}catch(err){db=JSON.parse(before);toast(err.message||'No se pudo guardar.')}
});
document.addEventListener('keydown',e=>{
 const input=e.target;if(input.id!=='sale-product-search')return;const options=[...document.querySelectorAll('#sale-product-suggestions .autocomplete-option')];
 if(e.key==='ArrowDown'&&options.length){e.preventDefault();productActiveIndex=(productActiveIndex+1)%options.length;options.forEach((o,i)=>{o.classList.toggle('active',i===productActiveIndex);o.setAttribute('aria-selected',String(i===productActiveIndex))})}
 if(e.key==='ArrowUp'&&options.length){e.preventDefault();productActiveIndex=(productActiveIndex<=0?options.length:productActiveIndex)-1;options.forEach((o,i)=>{o.classList.toggle('active',i===productActiveIndex);o.setAttribute('aria-selected',String(i===productActiveIndex))})}
 if(e.key==='Enter'&&productActiveIndex>=0&&options[productActiveIndex]){e.preventDefault();chooseSaleProduct(options[productActiveIndex].dataset.id)}
 if(e.key==='Escape'){const box=$('#sale-product-suggestions');box.hidden=true;input.setAttribute('aria-expanded','false')}
});
document.addEventListener('input',e=>{
 if(e.target.form?.id==='form-sale'&&['discount','received'].includes(e.target.name)){refreshSaleTotals()}
 if(e.target.id==='sale-product-search'){clearSaleProductSelection();updateSaleSuggestions(e.target.value)}
 if(e.target.id==='search-products'){


  const term=e.target.value.toLowerCase().trim();document.querySelectorAll('#product-table tbody tr[data-search]').forEach(tr=>tr.hidden=!tr.dataset.search.includes(term));
 }
});
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.id==='role'){render();return}
 if(t.name==='kpid'){selectedKardex=t.value;render();return}
 if(t.id==='k-from'){dateStart=t.value;render();return}
 if(t.id==='k-to'){dateEnd=t.value;render();return}
 const c=$('#form-cart');if(c&&c.contains(t)){
  if(t.name==='unit')updateCartPrice();return;
 }
 const f=$('#form-movement');if(f&&f.contains(t)){
  if(t.name==='pid'){const p=db.products.find(p=>p.id===t.value);if(p)$('#movement-unit').innerHTML=unitOptions(p)}
  if(t.name==='pid'||t.name==='unit')updateMovementCost();
 }
});
$('#modal').addEventListener('click',e=>{if(e.target===$('#modal'))closeModal()});
render();
