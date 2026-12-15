import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execute,project} from '../server/domain.js';
import {WorkJournal} from '../public/journal.js';
import {seedData} from './fixture.js';

const seed=seedData(true);
const baseUsers=[...seed.accounts.map(a=>({...a.profile,id:a.id,email:a.email,active:true})),
 {id:'tech3',name:'Luis Muñoz',role:'technician',siteIds:['plant-1'],hourlyRate:20000,available:true,specialty:'Eléctrica',shift:'Día',email:'tech3@fastup.local',active:true},
 {id:'tech-off',name:'Constanza Pérez',role:'technician',siteIds:['plant-1'],hourlyRate:20000,available:false,specialty:'Eléctrica',shift:'Día',email:'tech-off@fastup.local',active:true},
 {id:'tech-gone',name:'Ex técnico',role:'technician',siteIds:['plant-1'],hourlyRate:0,available:true,specialty:'',shift:'Día',email:'gone@fastup.local',active:false}];
function fixture(){
 let state=structuredClone(seed.state);const users=structuredClone(baseUsers);
 return {users,get state(){return state;},order:id=>state.orders.find(o=>o.id===id),
  run(type,payload,role='supervisor'){const record=Object.values(state).flat().find(x=>x.id===(payload.id||payload.orderId));const outcome=execute(structuredClone(state),users.find(u=>u.id===role),{type,payload,siteId:'plant-1',expectedVersion:record?.version,operationId:randomUUID()},users);state=outcome.state;return outcome.result;}};
}

test('a supervisor assigns a team with a chosen lead and the order becomes Asignada',()=>{
 const f=fixture();
 f.run('order.assign',{id:'ot-245',technicianIds:['technician','tech2','tech3'],leadId:'tech3',reason:'Ruido con posible origen eléctrico'});
 const o=f.order('ot-245');
 assert.deepEqual(o.technicianIds,['technician','tech2','tech3']);assert.equal(o.leadId,'tech3');assert.equal(o.status,'Asignada');
 assert.equal(o.assignmentHistory.length,1);assert.deepEqual(o.assignmentHistory[0].added,['technician','tech2','tech3']);assert.equal(o.assignmentHistory[0].by,'supervisor');
 assert.match(f.state.notices.at(-1).body,/^OT-0245: Luis Muñoz \(responsable\), Carlos Rojas, Ana Soto$/);
});

test('without a lead the first technician leads; a lead outside the team is rejected',()=>{
 const f=fixture();
 f.run('order.assign',{id:'ot-245',technicianIds:['tech2','technician'],reason:'Asignación'});
 assert.equal(f.order('ot-245').leadId,'tech2');
 assert.throws(()=>f.run('order.assign',{id:'ot-245',technicianIds:['tech2'],leadId:'technician',reason:'Cambio'}),/responsable principal debe estar en el equipo/);
 assert.equal(f.order('ot-245').technicianIds.length,2);
});

test('only active technicians of the plant can join, and only available ones can be added',()=>{
 const f=fixture();
 for(const id of ['tech-off','tech-gone','operator','warehouse'])assert.throws(()=>f.run('order.assign',{id:'ot-245',technicianIds:[id],reason:'Prueba'}),/no disponible|Técnico no disponible/,id);
 assert.throws(()=>f.run('order.assign',{id:'ot-245',technicianIds:[],reason:'Prueba'}),/al menos un técnico/);
 assert.throws(()=>f.run('order.assign',{id:'ot-245',technicianIds:['technician']},'technician'),e=>e.status===403);
 // Someone already on the team who becomes unavailable may stay while others change.
 f.run('order.assign',{id:'ot-245',technicianIds:['technician'],reason:'Asignación'});
 f.users.find(u=>u.id==='technician').available=false;
 f.run('order.assign',{id:'ot-245',technicianIds:['technician','tech2'],leadId:'tech2',reason:'Refuerzo'});
 assert.deepEqual(f.order('ot-245').technicianIds,['technician','tech2']);
});

test('reassignment records who joined and who left, and moves write access with the team',()=>{
 const f=fixture(),start=new Date(Date.now()-3*3600000).toISOString(),end=new Date(Date.now()-2*3600000).toISOString();
 f.run('order.assign',{id:'ot-245',technicianIds:['technician','tech2'],reason:'Asignación inicial'});
 f.run('order.transition',{id:'ot-245',status:'En proceso'},'technician');
 f.run('intervention.add',{orderId:'ot-245',diagnosis:'Rodamiento con ruido',activity:'Medición de vibraciones',hours:1,startedAt:start,endedAt:end},'technician');
 f.run('order.assign',{id:'ot-245',technicianIds:['tech2','tech3'],leadId:'tech3',reason:'Carlos pasa a otra urgencia'});
 const o=f.order('ot-245'),last=o.assignmentHistory.at(-1);
 assert.deepEqual(last.added,['tech3']);assert.deepEqual(last.removed,['technician']);assert.equal(last.previousLeadId,'technician');assert.equal(last.leadId,'tech3');
 assert.equal(o.assignmentHistory.length,2);assert.equal(o.status,'En proceso');
 assert.equal(f.state.interventions.filter(i=>i.orderId==='ot-245'&&i.authorId==='technician').length,1,'removed technician keeps recorded work');
 assert.throws(()=>f.run('intervention.add',{orderId:'ot-245',diagnosis:'x',activity:'y',hours:0.5,startedAt:end,endedAt:new Date(Date.now()-3600000).toISOString()},'technician'),e=>e.status===403);
 f.run('intervention.add',{orderId:'ot-245',diagnosis:'Contactor con desgaste',activity:'Revisión de tablero',hours:0.5,startedAt:end,endedAt:new Date(Date.now()-3600000).toISOString()},'tech3');
 assert.equal(f.state.interventions.filter(i=>i.orderId==='ot-245').length,2);
});

test('closed orders cannot be reassigned',()=>{
 const f=fixture();
 f.run('order.transition',{id:'ot-244',status:'Cancelada',reason:'Duplicada'});
 assert.throws(()=>f.run('order.assign',{id:'ot-244',technicianIds:['tech2'],reason:'Cambio'}),/Orden cerrada/);
});

test('a reassignment made offline is applied once after reconnecting',async()=>{
 let server=structuredClone(seed.state),offline=true,sends=0,persisted;const accepted=new Map();
 const users=baseUsers,user=users.find(u=>u.id==='supervisor'),down=()=>Object.assign(Error('Disconnected'),{network:true});
 const journal=new WorkJournal({user,site:'plant-1',base:project(server,user,'plant-1',users),save:async v=>{persisted=structuredClone(v);},
  receipts:async actions=>{if(offline)throw down();return {accepted:actions.filter(a=>accepted.has(a.operationId)).map(a=>a.operationId),collisions:[]};},
  snapshot:async()=>{if(offline)throw down();return project(server,user,'plant-1',users);},
  send:async action=>{if(offline)throw down();sends++;if(accepted.has(action.operationId))return accepted.get(action.operationId);const next=execute(structuredClone(server),user,action,users);server=next.state;accepted.set(action.operationId,{result:next.result});return {result:next.result};}});
 const order=journal.state.orders.find(o=>o.id==='ot-246');
 await journal.enqueue('order.assign',{id:order.id,technicianIds:['technician','tech3'],leadId:'tech3',reason:'Reasignación sin red'},order);
 assert.equal(journal.state.orders.find(o=>o.id==='ot-246').leadId,'tech3','local view updates before sync');
 assert.equal(server.orders.find(o=>o.id==='ot-246').leadId,'technician');assert.equal(persisted.queue.length,1);
 offline=false;await journal.sync();await journal.sync();
 const synced=server.orders.find(o=>o.id==='ot-246');
 assert.deepEqual(synced.technicianIds,['technician','tech3']);assert.equal(synced.leadId,'tech3');assert.equal(synced.assignmentHistory.length,1);
 assert.equal(sends,1);assert.equal(journal.entries.length,0);
});
