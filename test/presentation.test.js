// Automated rehearsal of docs/PRESENTACION.md. Every result the script promises is
// checked here through the real HTTP API on freshly seeded demo data, so a change
// that would break the presentation fails `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openStore} from '../server/store.js';
import {seedData,DEMO_PASSWORD} from '../server/seed.js';
import {createApp} from '../server/index.js';
import {plantStatus} from '../server/domain.js';

const SITE='plant-1',HOUR=3600000;
let store,server,base;
test.before(async()=>{
 store=await openStore({memory:true});const seed=seedData(true);await store.seed(seed.state,seed.accounts);
 ({server}=await createApp({store,demo:true}));await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
});
test.after(async()=>{await new Promise(r=>server.close(r));await store.close();});

async function signIn(id){
 const r=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`${id}@fastup.local`,password:DEMO_PASSWORD})});
 assert.equal(r.status,200,`login ${id}`);const {csrf}=await r.json();const cookie=r.headers.get('set-cookie').split(';')[0];
 const session={
  get:path=>fetch(base+path,{headers:{cookie}}),
  async state(){const s=await fetch(`${base}/api/state?site=${SITE}`,{headers:{cookie}});assert.equal(s.status,200);return s.json();},
  async act(type,payload,record){
   const r=await fetch(base+'/api/actions',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf,cookie},body:JSON.stringify({type,siteId:SITE,operationId:randomUUID(),expectedVersion:record?.version,payload})});
   const body=await r.json();assert.equal(r.status,200,`${id} ${type}: ${body.error}`);return body.result;
  }};
 return session;
}
const status=async(code)=>{const s=await store.load();const a=s.assets.find(x=>x.code===code);return plantStatus(s,SITE).machines.find(m=>m.id===a.id).status;};

test('the six presentation steps work end to end',async()=>{
 const supervisor=await signIn('supervisor'),operator=await signIn('operator'),technician=await signIn('technician'),warehouse=await signIn('warehouse');

 // 1. Estado de planta: C-003 is red, first in the ranking, stopped about 9 days.
 {const board=plantStatus(await store.load(),SITE),first=board.ranking[0];
  assert.equal(first.code,'C-003');assert.ok(first.hours>=9*24&&first.hours<10*24,`${first.hours} h`);
  assert.equal(first.orders[0].code,'OT-0247');assert.equal(first.orders[0].status,'En espera de repuesto');
  assert.equal(await status('C-003'),'Detenida');assert.equal(await status('V-006'),'Operativa');
  assert.equal(board.counts.Detenida,3);}

 // 2. Scanning C-003's QR opens its public page.
 {const html=await (await fetch(base+'/m/C-003')).text();
  assert.match(html,/Equipo detenido/);assert.match(html,/Detenida hace <strong>9 d/);assert.match(html,/OT-0247/);}

 // 3. The operator reports a fault on V-006 from its QR page; the machine turns amber.
 {const html=await (await fetch(base+'/m/V-006')).text();assert.match(html,/href="\/\?report=fan&amp;site=plant-1"/);}
 const report=await operator.act('request.create',{assetId:'fan',condition:'Operando con anomalía',description:'Ruido metálico y vibración en el ventilador de extracción'});
 assert.equal(report.code,'AV-0105','code named in the script');assert.equal(report.status,'Por revisar');
 assert.equal(await status('V-006'),'Atención');

 // 4. The supervisor accepts it as a work order and assigns a two-person team with a lead.
 let state=await supervisor.state();
 const triaged=await supervisor.act('request.triage',{id:report.id,decision:'accept',type:'Correctiva',title:'Ruido metálico en ventilador V-006'},state.requests.find(r=>r.id===report.id));
 state=await supervisor.state();let order=state.orders.find(o=>o.id===triaged.orderId);
 assert.equal(order.code,'OT-0257','code named in the script');assert.equal(order.status,'Registrada');assert.equal(order.assetId,'fan');assert.deepEqual(order.requestIds,[report.id]);
 await supervisor.act('order.assign',{id:order.id,technicianIds:['technician','tech2'],leadId:'technician',reason:'Rodamiento: Carlos lidera, Ana apoya'},order);
 state=await supervisor.state();order=state.orders.find(o=>o.id===order.id);
 assert.equal(order.status,'Asignada');assert.equal(order.leadId,'technician');assert.deepEqual(order.technicianIds,['technician','tech2']);
 assert.equal(await status('V-006'),'Operativa','the report is no longer pending');
 {const notices=(await technician.state()).notices;assert.ok(notices.some(n=>n.title==='Trabajo asignado'&&n.orderId===order.id),'Carlos is notified');}

 // 5. Carlos starts, records the diagnosis and asks for a bearing; the supervisor approves; the warehouse is told.
 let mine=(await technician.state()).orders.find(o=>o.id===order.id);
 await technician.act('order.transition',{id:order.id,status:'En proceso'},mine);
 const started=new Date(Date.now()-HOUR).toISOString(),ended=new Date(Date.now()-15*60000).toISOString();
 mine=(await technician.state()).orders.find(o=>o.id===order.id);
 await technician.act('intervention.add',{orderId:order.id,diagnosis:'Rodamiento lado polea con juego',activity:'Desmontaje de polea y medición de juego',startedAt:started,endedAt:ended,hours:0.75},mine);
 const asked=await technician.act('partRequest.create',{orderId:order.id,partId:'bearing',quantity:1,note:'Rodamiento lado polea'},null);
 state=await supervisor.state();
 const approved=await supervisor.act('partRequest.decide',{id:asked.id,decision:'approve'},state.partRequests.find(r=>r.id===asked.id));
 assert.equal(asked.code,'SR-0006','code named in the script');assert.equal(approved.status,'Aprobada');assert.ok(approved.reservationId,'stock is reserved for the order');
 state=await warehouse.state();
 assert.ok(state.partRequests.some(r=>r.id===asked.id));
 assert.ok(state.notices.some(n=>n.title==='Preparar repuesto'&&n.orderId===order.id));
 assert.ok((await technician.state()).notices.some(n=>n.title==='Solicitud aprobada'&&n.orderId===order.id));

 // 6. The warehouse issues the bearing; Carlos tests and finishes; the order and report are closed.
 await warehouse.act('stock.move',{partId:'bearing',type:'issue',quantity:1,orderId:order.id},state.parts.find(p=>p.id==='bearing'));
 mine=(await technician.state()).orders.find(o=>o.id===order.id);
 await technician.act('order.transition',{id:order.id,status:'En prueba'},mine);
 mine=(await technician.state()).orders.find(o=>o.id===order.id);
 await technician.act('order.test',{id:order.id,passed:true,note:'Sin ruido ni vibración a velocidad nominal'},mine);
 mine=(await technician.state()).orders.find(o=>o.id===order.id);
 await technician.act('order.transition',{id:order.id,status:'Finalizada'},mine);
 state=await supervisor.state();order=state.orders.find(o=>o.id===order.id);
 assert.equal(order.status,'Finalizada');
 assert.equal(state.reservations.find(r=>r.id===approved.reservationId).status,'Consumida');
 assert.equal(await status('V-006'),'Operativa');
 const html=await (await fetch(base+'/m/V-006')).text();assert.doesNotMatch(html,new RegExp(order.code));
 // Reportes' default period is the last 30 days; the script filters by V-006 and presses Aplicar.
 {const from=new Date(Date.now()-30*86400000).toISOString(),to=new Date(Date.now()+60000).toISOString();
  const r=await supervisor.get(`/api/reports?site=${SITE}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&assetId=fan`);
  assert.equal(r.status,200);const period=await r.json();assert.equal(period.closed,1,'Finalizadas: 1');assert.equal(period.onTime,1);assert.equal(period.laborHours,0.75);assert.equal(period.laborCost,13500);assert.equal(period.partsByCurrency.CLP,18500);}
});

