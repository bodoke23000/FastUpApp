import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execute,project,reports,generatePlans} from '../server/domain.js';
import {seedData,DEMO_PASSWORD} from '../server/seed.js';
import {verifyPassword} from '../server/auth.js';

const NOW=new Date('2026-12-14T15:00:00Z'),T=+NOW,DAY=86400000;
const {state,accounts}=seedData(true,NOW);
const users=accounts.map(a=>({...a.profile,id:a.id,email:a.email,active:true}));
const ids=kind=>new Set(state[kind].map(x=>x.id));
const byCode=code=>state.assets.find(a=>a.code===code);
const touchesNewYear=(from,to=from)=>{const a=Date.parse(from),b=Date.parse(to);for(let y=new Date(a).getUTCFullYear();y<=new Date(b).getUTCFullYear();y++){const j=Date.UTC(y,0,1);if(a<j+DAY&&b>=j)return true;}return false;};

test('demo plant is Envases del Maule with about 45 assets and 22 users',()=>{
 assert.match(state.sites[0].name,/Envases del Maule S\.A\./);
 assert.ok(state.assets.length>=40&&state.assets.length<=50,`assets: ${state.assets.length}`);
 assert.equal(accounts.length,22);
 for(const id of ['admin','supervisor','technician','tech2','operator','warehouse','manager'])assert.ok(accounts.some(a=>a.id===id&&a.email===`${id}@fastup.local`),id);
 assert.ok(verifyPassword(DEMO_PASSWORD,accounts[0].passwordHash));
 assert.ok(users.filter(u=>u.role==='technician').length>=8);
 assert.deepEqual(new Set(users.filter(u=>u.role==='technician').map(u=>u.specialty)),new Set(['Mecánica','Eléctrica','Instrumentación','Lubricación','Neumática y refrigeración']));
});

test('showcase machines keep their IDs and codes',()=>{
 for(const [id,code] of [['pump','B-014'],['compressor','C-003'],['belt','CT-002'],['motor','M-008'],['fan','V-006']])assert.equal(state.assets.find(a=>a.id===id)?.code,code);
});

test('C-003 has been down about nine days waiting for REP-002',()=>{
 const c003=byCode('C-003'),stop=state.downtime.find(d=>d.assetId===c003.id&&!d.endedAt),order=state.orders.find(o=>o.id==='ot-247'),seal=state.parts.find(p=>p.code==='REP-002');
 assert.equal(c003.status,'Detenido');
 const days=(T-Date.parse(stop.startedAt))/DAY;assert.ok(days>8.5&&days<9.5,`days: ${days}`);
 assert.deepEqual(stop.orderIds,['ot-247']);assert.equal(stop.planned,false);
 assert.equal(order.status,'En espera de repuesto');assert.match(order.blocker,/REP-002/);
 assert.ok(seal.stock<2&&seal.stock<seal.minStock);
 assert.ok(state.interventions.some(i=>i.orderId==='ot-247'));
});

test('twelve months of closed history feed the reports',()=>{
 const closed=state.orders.filter(o=>o.status==='Finalizada');
 assert.ok(closed.length>=200,`closed: ${closed.length}`);
 assert.ok(Math.min(...closed.map(o=>Date.parse(o.createdAt)))<=T-330*DAY);
 assert.ok(closed.some(o=>o.type==='Correctiva')&&closed.some(o=>o.type==='Preventiva'));
 for(const o of closed){assert.ok(o.completedAt&&o.acceptance?.passed,o.code);assert.ok(state.interventions.some(i=>i.orderId===o.id),o.code);}
 const year=reports(state,'plant-1',new Date(T-365*DAY).toISOString().slice(0,10),NOW.toISOString().slice(0,10));
 assert.ok(year.closed>=200&&year.laborHours>300&&year.laborCost>0&&year.partsByCurrency.CLP>0);
 // Complete months have verified runtime, so MTBF is available by month.
 const month=reports(state,'plant-1','2026-11-01','2026-11-30');
 assert.ok(month.assets.some(a=>a.mtbfHours>0));
 // B-014 is the recurring-bearing "bad actor" for the root-cause story.
 assert.ok(state.orders.filter(o=>o.assetId==='pump'&&o.title==='Vibración anormal').length>=3);
});

test('codes are unique and leave room for the showcase sequence',()=>{
 for(const kind of ['assets','orders','requests','parts'])assert.equal(new Set(state[kind].map(x=>x.code)).size,state[kind].length,kind);
 for(const kind of Object.keys(state))assert.equal(ids(kind).size,state[kind].length,kind);
 const history=state.orders.filter(o=>o.status==='Finalizada').map(o=>Number(o.code.slice(3)));assert.ok(Math.max(...history)<=243);
 const historicRequests=state.requests.filter(r=>r.id.startsWith('req-')).map(r=>Number(r.code.slice(3)));assert.ok(Math.max(...historicRequests)<=100&&Math.min(...historicRequests)>=1);
});

test('every reference points to an existing record',()=>{
 const assets=ids('assets'),orders=ids('orders'),parts=ids('parts'),people=new Set(users.map(u=>u.id)),techs=new Set(users.filter(u=>u.role==='technician').map(u=>u.id)),requests=ids('requests');
 for(const a of state.assets)assert.ok(!a.parentId||assets.has(a.parentId),a.code);
 for(const o of state.orders){assert.ok(assets.has(o.assetId),o.code);o.technicianIds.forEach(t=>assert.ok(techs.has(t),o.code));o.requestIds.forEach(r=>assert.ok(requests.has(r),o.code));assert.ok(!o.planId||ids('plans').has(o.planId),o.code);}
 for(const r of state.requests){assert.ok(assets.has(r.assetId)&&people.has(r.requesterId),r.code);assert.ok(!r.orderId||orders.has(r.orderId),r.code);}
 for(const i of state.interventions)assert.ok(orders.has(i.orderId)&&techs.has(i.authorId),i.id);
 for(const d of state.downtime){assert.ok(assets.has(d.assetId),d.id);d.orderIds.forEach(o=>assert.ok(orders.has(o),d.id));}
 for(const m of state.movements){assert.ok(parts.has(m.partId)&&people.has(m.authorId),m.id);assert.ok(!m.orderId||orders.has(m.orderId),m.id);}
 for(const x of [...state.readings,...state.exposure,...state.plans])assert.ok(assets.has(x.assetId),x.id);
});

test('stock is the exact sum of its movements and never went negative',()=>{
 for(const part of state.parts){
  let level=0;
  for(const m of state.movements.filter(m=>m.partId===part.id).sort((a,b)=>a.occurredAt.localeCompare(b.occurredAt)||(a.type==='issue')-(b.type==='issue'))){level+=m.type==='issue'?-m.quantity:m.type==='adjustment'?m.direction*m.quantity:m.quantity;assert.ok(level>=-1e-9,`${part.code} below zero at ${m.occurredAt}`);}
  assert.equal(Math.round(level*100)/100,part.stock,part.code);
 }
});

test('no technician works two jobs at once and no machine has overlapping stops',()=>{
 const overlap=list=>list.sort((a,b)=>a[0]-b[0]).some((x,i)=>i&&x[0]<list[i-1][1]);
 for(const u of users){const work=state.interventions.filter(i=>i.authorId===u.id).map(i=>[Date.parse(i.startedAt),Date.parse(i.endedAt)]);assert.ok(!overlap(work),u.id);}
 for(const a of state.assets){
  const stops=state.downtime.filter(d=>d.assetId===a.id);
  assert.ok(!overlap(stops.map(d=>[Date.parse(d.startedAt),d.endedAt?Date.parse(d.endedAt):T])),a.code);
  assert.equal(a.status==='Detenido',stops.some(d=>!d.endedAt),a.code);
 }
 assert.equal(state.downtime.filter(d=>d.assetId==='pump').length,0,'B-014 runs with a standby pump');
});

test('no maintenance activity is dated on New Year\'s Day and nothing is in the future',()=>{
 for(const i of state.interventions){assert.ok(!touchesNewYear(i.startedAt,i.endedAt),i.id);assert.ok(Date.parse(i.endedAt)<=T,i.id);}
 for(const d of state.downtime)assert.ok(!touchesNewYear(d.startedAt,d.endedAt||NOW.toISOString()),d.id);
 for(const o of state.orders)assert.ok(!touchesNewYear(o.createdAt)&&(!o.completedAt||!touchesNewYear(o.completedAt)&&Date.parse(o.completedAt)<=T),o.code);
});

test('the seed is deterministic for a given date',()=>{
 assert.deepEqual(seedData(true,NOW).state,state);
});

test('only the showcase preventive plan is due, and the domain accepts work on the seeded plant',()=>{
 let s=structuredClone(state);const supervisor=users.find(u=>u.id==='supervisor');
 assert.deepEqual(generatePlans(structuredClone(s),'plant-1',supervisor,NOW.toISOString()).created.map(o=>o.planId),['pm-1']);
 const run=(type,payload,userId='supervisor')=>{const record=Object.values(s).flat().find(x=>x.id===(payload.id||payload.partId||payload.orderId||payload.assetId));const outcome=execute(structuredClone(s),users.find(u=>u.id===userId),{type,payload,siteId:'plant-1',expectedVersion:record?.version,operationId:randomUUID()},users);s=outcome.state;return outcome.result;};
 const order=run('order.create',{assetId:'motor',type:'Correctiva',title:'Revisión de demostración'});
 run('order.assign',{id:order.id,technicianIds:['tech3','technician'],reason:'Demostración'});
 assert.equal(run('order.transition',{id:order.id,status:'En proceso'},'tech3').status,'En proceso');
 const request=run('request.create',{assetId:'ct-004',description:'Aviso de demostración'},'operator3');assert.equal(request.code,'AV-0105');
 assert.equal(project(s,users.find(u=>u.id==='operator3'),'plant-1',users).orders.length,0);
});
