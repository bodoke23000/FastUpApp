import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execute,project,plantStatus} from '../server/domain.js';
import {seedData as fixtureData} from './fixture.js';
import {seedData} from '../server/seed.js';

const HOUR=3600000;
function fixture(){
 const seed=fixtureData(true),users=seed.accounts.map(a=>({...a.profile,id:a.id,email:a.email,active:true}));let state=structuredClone(seed.state);
 return {users,get state(){return state;},run(type,payload,role='supervisor'){const record=Object.values(state).flat().find(x=>x.id===(payload.id||payload.assetId));const outcome=execute(structuredClone(state),users.find(u=>u.id===role),{type,payload,siteId:'plant-1',expectedVersion:record?.version,operationId:randomUUID()},users);state=outcome.state;return outcome.result;}};
}
const machine=(p,id)=>p.machines.find(m=>m.id===id);

test('an open unplanned stop makes a machine Detenida and lines are group headers',()=>{
 const p=plantStatus(fixture().state,'plant-1');
 assert.equal(machine(p,'compressor').status,'Detenida');
 assert.equal(machine(p,'compressor').reasons[0].kind,'stop');
 assert.equal(machine(p,'line-1'),undefined);
 assert.deepEqual(p.lines.map(l=>l.id),['line-1']);
 assert.equal(p.lines[0].machineIds.length,5);
 assert.equal(p.counts.Detenida+p.counts['Atención']+p.counts.Operativa,5);
});

test('attention covers high-priority work and fault reports awaiting review',()=>{
 const p=plantStatus(fixture().state,'plant-1'),pump=machine(p,'pump');
 assert.equal(pump.status,'Atención');
 assert.deepEqual(pump.reasons.map(r=>r.kind),['high','request']);
 assert.equal(pump.reasons[1].text,'2 avisos por revisar');
 assert.equal(machine(p,'fan').status,'Operativa');
 assert.equal(machine(p,'belt').status,'Operativa');
});

test('an overdue open order puts a running machine in attention',()=>{
 const f=fixture(),later=Date.now()+31*HOUR;
 assert.equal(machine(plantStatus(f.state,'plant-1',later),'motor').status,'Atención');
 assert.equal(machine(plantStatus(f.state,'plant-1',later),'motor').reasons[0].kind,'overdue');
 assert.equal(machine(plantStatus(f.state,'plant-1'),'motor').status,'Operativa');
});

test('a planned stop is attention, not Detenida, and closing it returns the machine to green',()=>{
 const f=fixture();
 f.run('downtime.open',{assetId:'fan',planned:true,reason:'Cambio de formato',startedAt:new Date(Date.now()-2*HOUR).toISOString()},'operator');
 let p=plantStatus(f.state,'plant-1');
 assert.equal(machine(p,'fan').status,'Atención');assert.equal(machine(p,'fan').reasons[0].kind,'planned-stop');
 assert.ok(p.ranking.find(r=>r.assetId==='fan').planned);
 f.run('downtime.close',{id:f.state.downtime.find(d=>d.assetId==='fan').id,note:'Formato listo'});
 p=plantStatus(f.state,'plant-1');
 assert.equal(machine(p,'fan').status,'Operativa');assert.equal(p.ranking.some(r=>r.assetId==='fan'),false);
});

test('closing the compressor stop returns it to service while its open order stays visible as attention',()=>{
 const f=fixture();
 f.run('downtime.close',{id:'stop-1',note:'Operando con sello provisorio'});
 const p=plantStatus(f.state,'plant-1');
 assert.equal(p.ranking.length,0);
 assert.equal(machine(p,'compressor').status,'Atención');
});

test('the ranking lists open stops longest first with duration and linked work',()=>{
 const f=fixture(),now=Date.now();
 f.run('downtime.open',{assetId:'motor',reason:'Disparo térmico',startedAt:new Date(now-30*HOUR).toISOString(),orderIds:['ot-245']},'operator');
 const p=plantStatus(f.state,'plant-1',now);
 assert.deepEqual(p.ranking.map(r=>r.code),['M-008','C-003']);
 assert.ok(Math.abs(p.ranking[0].hours-30)<0.01);
 assert.deepEqual(p.ranking[1].orders.map(o=>[o.code,o.status]),[['OT-0247','En espera de repuesto']]);
 assert.equal(machine(p,'motor').status,'Detenida');
});

test('retired machines leave the board',()=>{
 const f=fixture();
 f.run('order.transition',{id:'ot-244',status:'Cancelada',reason:'Equipo reemplazado'});
 f.run('asset.retire',{id:'fan',reason:'Reemplazado por V-007'});
 const p=plantStatus(f.state,'plant-1');
 assert.equal(machine(p,'fan'),undefined);assert.equal(p.lines[0].machineIds.length,4);
});

test('operators see stops on the board without order data',()=>{
 const f=fixture(),view=project(f.state,f.users.find(u=>u.id==='operator'),'plant-1',f.users);
 const p=plantStatus(view,'plant-1');
 assert.equal(machine(p,'compressor').status,'Detenida');
 assert.deepEqual(p.ranking[0].orders,[]);
});

test('the demo plant shows C-003 as the longest stop',()=>{
 const now=new Date('2026-12-14T15:00:00Z'),p=plantStatus(seedData(true,now).state,'plant-1',+now);
 assert.deepEqual(p.counts,{Detenida:3,'Atención':4,Operativa:33});
 assert.deepEqual(p.ranking.map(r=>r.code),['C-003','INY-002','SOP-002','ETQ-001']);
 assert.match(p.ranking[0].orders[0].blocker,/REP-002/);
 assert.ok(p.ranking[0].hours>200);
 assert.deepEqual(p.lines.map(l=>l.code),['LIN-001','LIN-002','LIN-003','LIN-004','LIN-005']);
});
