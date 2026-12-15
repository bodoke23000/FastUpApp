import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../server/store.js';
import {seedData} from '../server/seed.js';
import {createApp} from '../server/index.js';
import {plantStatus} from '../server/domain.js';
import {findMachine,machineSummary,renderMachinePage} from '../server/machine-page.js';

const seed=seedData(true);
let store;
test.before(async()=>{store=await openStore({memory:true});await store.seed(seed.state,seed.accounts);});
test.after(async()=>{await store.close();});

async function serve(demo,run){
 const {server}=await createApp({store,demo});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{await run('http://127.0.0.1:'+server.address().port);}finally{await new Promise(r=>server.close(r));}
}

test('C-003 page shows the stop, its open order and no private details',async()=>{
 await serve(true,async base=>{
  const response=await fetch(base+'/m/C-003'),html=await response.text();
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type'),/text\/html/);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.match(response.headers.get('x-robots-tag'),/noindex/);
  assert.match(response.headers.get('content-security-policy'),/script-src 'self'/);
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
  assert.doesNotMatch(html,/<script|style="/,'no scripts or inline styles under the CSP');
  assert.match(html,/Equipo detenido/);assert.match(html,/Detenida hace <strong>9 d \d+ h<\/strong>/);
  assert.match(html,/OT-0247/);assert.match(html,/En espera de repuesto/);
  assert.match(html,/href="\/\?report=compressor&amp;site=plant-1"/);
  const s=seed.state,people=seed.accounts.flatMap(a=>[a.profile.name,a.email]);
  for(const secret of [...people,'OC-4590','REP-002',s.orders.find(o=>o.id==='ot-247').blocker,'CLP','$'])assert.ok(!html.includes(secret),`page must not reveal ${secret}`);
 });
});

test('lowercase codes resolve; unknown, retired and line pages behave',async()=>{
 await serve(true,async base=>{
  assert.equal((await fetch(base+'/m/b-014')).status,200);
  const missing=await fetch(base+'/m/NOPE-1');assert.equal(missing.status,404);assert.match(await missing.text(),/Equipo no encontrado/);
  assert.equal((await fetch(base+'/m/%E0%A4%A')).status,404,'malformed escapes do not crash');
  assert.equal((await fetch(base+'/m/C-003/extra')).status,404);
  assert.match(await (await fetch(base+'/m/LIN-001')).text(),/Equipo detenido/,'a line shows its worst machine');
 });
 const state=structuredClone(seed.state);state.assets.find(a=>a.code==='V-006').status='Retirado';
 assert.equal(findMachine(state,'V-006'),null);
});

test('page status matches Estado de planta for every showcase machine',()=>{
 const now=Date.now(),board=plantStatus(seed.state,'plant-1',now);
 for(const code of ['B-014','C-003','CT-002','M-008','V-006']){
  const asset=findMachine(seed.state,code),summary=machineSummary(seed.state,asset,now);
  assert.equal(summary.status,board.machines.find(m=>m.id===asset.id).status,code);
 }
});

test('text from records is escaped',()=>{
 const state=structuredClone(seed.state),asset=state.assets.find(a=>a.code==='M-008');asset.name='<img src=x onerror=alert(1)>';
 const html=renderMachinePage(machineSummary(state,asset));
 assert.ok(!html.includes('<img src=x'));assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('outside demo mode the page needs PUBLIC_MACHINE_PAGES=true',async()=>{
 const previous=process.env.PUBLIC_MACHINE_PAGES;
 try{
  delete process.env.PUBLIC_MACHINE_PAGES;
  await serve(false,async base=>{const r=await fetch(base+'/m/C-003');assert.equal(r.status,404);assert.doesNotMatch(await r.text(),/Compresor/);});
  process.env.PUBLIC_MACHINE_PAGES='true';
  await serve(false,async base=>assert.equal((await fetch(base+'/m/C-003')).status,200));
 }finally{if(previous===undefined)delete process.env.PUBLIC_MACHINE_PAGES;else process.env.PUBLIC_MACHINE_PAGES=previous;}
});

test('the authenticated QR label points to the public page',async()=>{
 await serve(true,async base=>{
  const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'supervisor@fastup.local',password:'FastUp-Demo-2026!'})});
  assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
  const QR=(await import('qrcode')).default,expected=await QR.toString(base+'/m/C-003?site=plant-1',{type:'svg',margin:2});
  const svg=await (await fetch(base+'/api/qr?site=plant-1&asset=compressor',{headers:{cookie}})).text();
  assert.equal(svg,expected);
 });
});
