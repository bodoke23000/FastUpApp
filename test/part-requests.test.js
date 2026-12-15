import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execute,project} from '../server/domain.js';
import {WorkJournal} from '../public/journal.js';
import {seedData} from '../server/seed.js';

const seed=seedData(true);
const users=seed.accounts.map(a=>({...a.profile,id:a.id,email:a.email,active:true}));
const userOf=id=>users.find(u=>u.id===id);
function fixture(){
 let state=structuredClone(seed.state);
 return {get state(){return state;},get:(kind,id)=>state[kind].find(x=>x.id===id),
  run(type,payload,actor='supervisor'){const record=Object.values(state).flat().find(x=>x&&x.id===(payload.id??payload.partId));const outcome=execute(structuredClone(state),userOf(actor),{type,payload,siteId:'plant-1',expectedVersion:record?.version,operationId:randomUUID()},users);state=outcome.state;return outcome.result;}};
}
const free=(s,partId)=>{const part=s.parts.find(p=>p.id===partId);return part.stock-s.reservations.filter(r=>r.partId===partId&&r.status==='Activa').reduce((t,r)=>t+r.quantity,0);};

test('only the order team or supervision can request parts for an open order',()=>{
 const f=fixture();
 const r=f.run('partRequest.create',{orderId:'ot-248',partId:'grease',quantity:0.5,note:'Relubricar'},'technician');
 assert.equal(r.status,'Pendiente');assert.match(r.code,/^SR-\d{4}$/);assert.equal(r.assetId,'pump');assert.equal(r.unit,'kg');assert.equal(r.requesterId,'technician');
 assert.equal(f.state.notices.at(-1).targetRole,'supervisor');
 assert.equal(f.run('partRequest.create',{orderId:'ot-248',partId:'grease',quantity:1},'supervisor').status,'Pendiente');
 assert.throws(()=>f.run('partRequest.create',{orderId:'ot-248',partId:'grease',quantity:1},'tech5'),e=>e.status===403,'technician outside the team');
 for(const actor of ['operator','warehouse'])assert.throws(()=>f.run('partRequest.create',{orderId:'ot-248',partId:'grease',quantity:1},actor),e=>e.status===403,actor);
 for(const quantity of [0,-1,'abc'])assert.throws(()=>f.run('partRequest.create',{orderId:'ot-248',partId:'grease',quantity},'technician'),/Cantidad/);
 assert.throws(()=>f.run('partRequest.create',{orderId:'ot-248',partId:'nope',quantity:1},'technician'));
 f.run('order.transition',{id:'ot-244',status:'Cancelada',reason:'Duplicada'});
 assert.throws(()=>f.run('partRequest.create',{orderId:'ot-244',partId:'grease',quantity:1}),/cerrada/i);
});

test('approval reserves free stock for the order and tells the requester and the warehouse',()=>{
 const f=fixture(),before=free(f.state,'bearing');
 const r=f.run('partRequest.decide',{id:'sr-5',decision:'approve',note:'OK'});
 assert.equal(r.status,'Aprobada');assert.equal(r.needsPurchase,false);assert.equal(r.decision.by,'supervisor');
 const reservation=f.get('reservations',r.reservationId);
 assert.equal(reservation.orderId,'ot-248');assert.equal(reservation.quantity,2);assert.equal(reservation.status,'Activa');
 assert.equal(free(f.state,'bearing'),before-2);
 const [warehouse,requester]=f.state.notices.slice(-2);
 assert.equal(warehouse.targetRole,'warehouse');assert.equal(warehouse.title,'Preparar repuesto');
 assert.deepEqual(requester.userIds,['technician']);assert.equal(requester.title,'Solicitud aprobada');
 // Issuing the parts consumes the reservation as before.
 f.run('stock.move',{partId:'bearing',type:'issue',quantity:2,orderId:'ot-248'},'warehouse');
 assert.equal(f.get('reservations',r.reservationId).status,'Consumida');
});

test('without enough stock the request is approved for purchase and nothing is reserved',()=>{
 const f=fixture();
 const created=f.run('partRequest.create',{orderId:'ot-247',partId:'seal',quantity:3},'tech2');
 const reservations=f.state.reservations.length;
 const r=f.run('partRequest.decide',{id:created.id,decision:'approve'});
 assert.equal(r.status,'Aprobada');assert.equal(r.needsPurchase,true);assert.equal(r.reservationId,null);
 assert.equal(f.state.reservations.length,reservations);
 assert.equal(f.state.notices.at(-2).title,'Repuesto por comprar');
});

test('rejection needs a reason, a request is decided once, and only supervision decides',()=>{
 const f=fixture();
 assert.throws(()=>f.run('partRequest.decide',{id:'sr-5',decision:'approve'},'technician'),e=>e.status===403);
 assert.throws(()=>f.run('partRequest.decide',{id:'sr-5',decision:'approve'},'warehouse'),e=>e.status===403);
 assert.throws(()=>f.run('partRequest.decide',{id:'sr-5',decision:'reject'}),/Motivo del rechazo/);
 assert.throws(()=>f.run('partRequest.decide',{id:'sr-5',decision:'maybe'}),/Decisión inválida/);
 const r=f.run('partRequest.decide',{id:'sr-5',decision:'reject',note:'Usar rodamientos del kit'});
 assert.equal(r.status,'Rechazada');assert.equal(r.decision.note,'Usar rodamientos del kit');assert.equal(r.reservationId,null);
 assert.throws(()=>f.run('partRequest.decide',{id:'sr-5',decision:'approve'}),/ya fue resuelta/);
});

test('requester or supervision can cancel a pending request; closing the order cancels the rest',()=>{
 const f=fixture();
 assert.throws(()=>f.run('partRequest.cancel',{id:'sr-5'},'tech2'),e=>e.status===403);
 assert.equal(f.run('partRequest.cancel',{id:'sr-5',reason:'Ya no se necesita'},'technician').status,'Cancelada');
 assert.throws(()=>f.run('partRequest.cancel',{id:'sr-1'}),/ya fue resuelta/);
 const pending=f.run('partRequest.create',{orderId:'ot-253',partId:'grease',quantity:1},'tech9');
 f.run('order.transition',{id:'ot-253',status:'Cancelada',reason:'Se reprograma'});
 assert.equal(f.get('partRequests',pending.id).status,'Cancelada');assert.equal(f.get('partRequests','sr-4').status,'Rechazada');
});

test('targeted notices reach only the named people; assignment notices go to the team',()=>{
 const f=fixture();
 f.run('partRequest.decide',{id:'sr-5',decision:'approve'});
 const seen=id=>project(f.state,userOf(id),'plant-1',users).notices.map(n=>n.title);
 assert.ok(seen('technician').includes('Solicitud aprobada'));
 assert.ok(!seen('tech2').includes('Solicitud aprobada'));
 assert.ok(seen('admin').includes('Solicitud aprobada'));
 f.run('order.assign',{id:'ot-245',technicianIds:['tech4'],reason:'Asignación'});
 const assigned=f.state.notices.at(-1);assert.deepEqual(assigned.userIds,['tech4']);
 assert.ok(project(f.state,userOf('tech4'),'plant-1',users).notices.some(n=>n.id===assigned.id));
 assert.ok(!project(f.state,userOf('tech5'),'plant-1',users).notices.some(n=>n.id===assigned.id));
});

test('each role sees only its part requests',()=>{
 const s=seed.state,codes=id=>project(s,userOf(id),'plant-1',users).partRequests.map(r=>r.code).sort();
 for(const id of ['admin','supervisor','manager'])assert.equal(codes(id).length,5,id);
 assert.deepEqual(codes('technician'),['SR-0005']);
 assert.deepEqual(codes('tech3'),['SR-0002','SR-0003']);
 assert.deepEqual(codes('warehouse'),['SR-0001','SR-0002','SR-0003']);
 assert.deepEqual(codes('operator'),[]);
});

function journalFixture(actor){
 let server=structuredClone(seed.state),offline=true,sends=0;const accepted=new Map(),user=userOf(actor),down=()=>Object.assign(Error('Disconnected'),{network:true});
 const options={user,site:'plant-1',base:project(server,user,'plant-1',users),save:async()=>{},
  receipts:async actions=>{if(offline)throw down();return {accepted:actions.filter(a=>accepted.has(a.operationId)).map(a=>a.operationId),collisions:[]};},
  snapshot:async()=>{if(offline)throw down();return project(server,user,'plant-1',users);},
  send:async action=>{if(offline)throw down();sends++;if(accepted.has(action.operationId))return accepted.get(action.operationId);const next=execute(structuredClone(server),user,action,users);server=next.state;accepted.set(action.operationId,{result:next.result});return {result:next.result};}};
 return {options,get server(){return server;},set server(v){server=v;},get sends(){return sends;},connect(){offline=false;}};
}

test('a request made offline is applied once after reconnecting',async()=>{
 const f=journalFixture('technician'),journal=new WorkJournal(f.options);
 await journal.enqueue('partRequest.create',{orderId:'ot-248',partId:'grease',quantity:1,note:'Sin red'});
 assert.equal(journal.state.partRequests.at(-1).note,'Sin red','local view shows the request before sync');
 assert.equal(f.server.partRequests.length,5);
 f.connect();await journal.sync();await journal.sync();
 assert.equal(f.server.partRequests.filter(r=>r.note==='Sin red').length,1);assert.equal(f.sends,1);assert.equal(journal.entries.length,0);
});

test('a workspace cached before part requests existed can still request offline',async()=>{
 const f=journalFixture('technician'),base=structuredClone(f.options.base);delete base.partRequests;
 const journal=new WorkJournal({...f.options,base});
 await journal.enqueue('partRequest.create',{orderId:'ot-248',partId:'grease',quantity:1,note:'Copia antigua'});
 assert.equal(journal.state.partRequests.length,1);
 f.connect();await journal.sync();
 assert.equal(f.server.partRequests.filter(r=>r.note==='Copia antigua').length,1);
});

test('an offline decision on a request changed meanwhile is kept as a conflict',async()=>{
 const f=journalFixture('supervisor'),journal=new WorkJournal(f.options);
 const r=journal.state.partRequests.find(x=>x.id==='sr-5');
 await journal.enqueue('partRequest.decide',{id:'sr-5',decision:'approve'},r);
 f.server=execute(structuredClone(f.server),userOf('technician'),{type:'partRequest.cancel',payload:{id:'sr-5'},siteId:'plant-1',expectedVersion:1,operationId:randomUUID()},users).state;
 f.connect();await journal.sync();
 assert.equal(journal.entries[0].status,'conflict');
 assert.equal(f.server.partRequests.find(x=>x.id==='sr-5').status,'Cancelada');
 assert.equal(f.server.reservations.filter(x=>x.partRequestId==='sr-5').length,0);
});
