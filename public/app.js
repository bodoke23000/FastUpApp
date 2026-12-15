import {WorkJournal} from './journal.js';
import {reports as localReports,plantStatus} from './domain.js';
import {vaultProfiles,unlockVault,enableVault,saveVault,vaultUnlocked,lockVault,removeVault} from './offline.js';

const app=document.getElementById('app'),modal=document.getElementById('modal');
let user,csrf,state,site,config={},page='dashboard',query='',statusFilter='',typeFilter='',journal=null,baseState=null,manualOffline=false,lastSnapshotAt=null,menuExpanded=true,profileOpen=false,activeContext='',queue=[],online=navigator.onLine,busy=false,detailTab='overview',selectedOrder=null;
let offlineReady=Promise.resolve(),checkingConnection=false;
const labels={admin:'Administración',supervisor:'Supervisor',technician:'Técnico',operator:'Operador',warehouse:'Bodega',manager:'Jefatura'};
const nav=[['dashboard','Inicio','home',['admin','supervisor','manager']],['plant','Estado de planta','activity',Object.keys(labels)],['orders','Órdenes de trabajo','clipboard',['admin','supervisor','technician','warehouse','manager']],['requests','Avisos de falla','message',['admin','supervisor','operator','manager']],['assets','Activos','factory',Object.keys(labels)],['plans','Preventivos','calendar',['admin','supervisor','technician','manager']],['partrequests','Solicitudes de repuesto','package',['admin','supervisor','technician','warehouse','manager']],['inventory','Inventario','package',['admin','supervisor','warehouse','technician','manager']],['planning','Planificación','calendar',['admin','supervisor','manager']],['condition','Por condición','chart',['admin','supervisor','technician','manager']],['procedures','Procedimientos','list',['admin','supervisor','technician']],['reports','Reportes','chart',['admin','supervisor','manager']],['resources','Recursos','tool',['admin','supervisor','warehouse','technician']],['notices','Alertas','bell',Object.keys(labels)],['sync','Sincronización','cloud',Object.keys(labels)],['admin','Usuarios y permisos','users',['admin']],['settings','Configuración','settings',Object.keys(labels)]];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=fastUpIcon;
const fmt=(s,time=true)=>s?new Intl.DateTimeFormat('es-CL',{dateStyle:'medium',...(time?{timeStyle:'short'}:{}),timeZone:state?.sites?.find(x=>x.id===site)?.timezone||'America/Santiago'}).format(new Date(s)):'—';
const money=(v,currency='CLP')=>new Intl.NumberFormat('es-CL',{style:'currency',currency}).format(v||0);
const n=v=>new Intl.NumberFormat('es-CL',{maximumFractionDigits:2}).format(v||0);
const name=(kind,id,key='name')=>state?.[kind]?.find(x=>x.id===id)?.[key]||'—';
const currentSite=()=>state?.sites?.find(x=>x.id===site);
const can=(...roles)=>user?.role==='admin'||roles.includes(user?.role);
const closed=o=>['Finalizada','Cancelada'].includes(o.status);
const due=o=>!closed(o)&&Date.parse(o.dueAt)<Date.now();
const {badge,priority,statusTone}=fastUpChips;
const logoMark='<img class="logo-mark" src="/logo-mark.svg" alt="" width="28" height="28">';
const button=(title,action,id='',primary=false,ico='')=>`<button type="button" aria-label="${esc(title)}" ${action?`data-do="${action}"`:''} data-id="${esc(id)}" class="btn ${primary?'primary':''}">${ico?icon(ico):''}${esc(title)}</button>`;
const link=(title,action,id)=>`<button type="button" class="link" data-do="${action}" data-id="${esc(id)}">${esc(title)}</button>`;
const empty=(title,subtitle='Los nuevos registros aparecerán aquí.')=>`<div class="empty empty-state">${icon('inbox')}<strong>${esc(title)}</strong>${esc(subtitle)}</div>`;
const heading=(title,subtitle,actions='')=>`<div class="page-heading"><div><h1>${esc(title)}</h1><p class="sub">${esc(subtitle)}</p></div><div class="row">${actions}</div></div>`;
const numericHeaders=new Set(['Medidor','Stock / mínimo','Reservado','Costo unitario','Cantidad','Valor / rango','Lectura','Acumulado','Horas estimadas asignadas','Órdenes abiertas','Horas operativas verificadas','MTBF (h)','Restauración media (h)','Planificadas (h)','No planificadas (h)','Fallas iniciadas','Plantas','Filas / creadas','Intentos','Costo histórico','Registros','Fila']);
const density=()=>['supervisor','manager'].includes(user?.role)?'compact':'field';
function table(headers,rows,renderHeader){
 if(!rows.length)return empty('No hay registros');
 const head=headers.map(renderHeader||(h=>`<th scope="col" class="${numericHeaders.has(h)?'numeric':''}">${esc(h||'Acciones')}</th>`)).join('');
 // Each row template owns its cell content. Reuse its column titles when the
 // narrow layout presents a row as a record with a label beside each value.
 const body=rows.map(row=>{
  let column=0;
  return row.replace(/<td\b/g,()=>`<td data-label="${esc(headers[column++]||'Acciones')}"`);
 }).join('');
 return `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(headers[0])}"><table class="table table--records" data-density="${density()}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
const stat=(label,value,note='')=>`<div class="stat"><div class="stat-label">${esc(label)}</div><div class="stat-value">${esc(value)}</div><div class="small">${esc(note)}</div></div>`;
const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function toast(message){const el=document.getElementById('toast');el.textContent=message;el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),5500);}
async function api(path,options={}){
 const {timeoutMs=12000,...request}=options;let response;
 try{response=await fetch(path,{...request,headers:{...(request.body?{'Content-Type':'application/json','X-CSRF-Token':csrf||''}:{}),...(user&&path!=='/api/login'?{'X-Workspace-User':user.id}:{}),...request.headers},signal:AbortSignal.timeout(timeoutMs)});}
 catch(cause){online=false;updateConnectionStatus();const error=Error('No se puede conectar con el servidor. Tus cambios locales se conservan; vuelve a conectar para sincronizarlos.',{cause});error.network=true;throw error;}
 let data;try{data=await response.json();}catch(cause){loadFailed=true;updateConnectionStatus();const error=Error('El servidor no confirmó la operación. El registro se conserva para reintentarlo.',{cause});error.network=true;throw error;}
 if(!response.ok){const error=Error(data.error||'No se pudo completar la operación');error.status=response.status;error.details=data.details;if(response.status>=500||response.status===429){error.network=true;loadFailed=true;updateConnectionStatus();}throw error;}if(path.startsWith('/api/state?')){loadFailed=false;lastSnapshotAt=new Date().toISOString();}return data;
}
let loadFailed=false;
function syncAge(){
 const elapsed=Date.now()-Date.parse(lastSnapshotAt);
 if(!Number.isFinite(elapsed))return 'Última sincronización no disponible';
 const mins=Math.max(0,Math.floor(elapsed/60000));
 const age=mins<1?'menos de un minuto':mins<60?mins+' min':mins<1440?Math.floor(mins/60)+' h':Math.floor(mins/1440)+' d';
 return 'Última sincronización hace '+age;
}
function connectionBanner(){
 if(online&&!manualOffline&&!loadFailed)return '';
 const title=manualOffline?'Trabajo sin conexión':!online?'Servidor sin conexión':'No se pudo actualizar la información';
 const note=!online||manualOffline?vaultUnlocked()?'Los cambios se guardan en este dispositivo.':'Copia local bloqueada.':'Se muestran los últimos datos disponibles.';
 return `<div role="alert" class="banner sync-error ${manualOffline?'warn':'error'}">
  <div><strong>${title}</strong><p>${note}</p><span class="sync-age">${syncAge()}</span></div>
  ${button('Reintentar','retry-sync','',false,'retry')}</div>`;
}
function updateConnectionStatus(){
 const label=app.querySelector('#connection-label');
 if(label)label.textContent=online&&!manualOffline?'En línea':'Sin conexión';
 app.querySelector('#connection-dot')?.classList.toggle('offline',!online||manualOffline);
 const banner=app.querySelector('#connection-banner');
 if(!banner)return;
 const current=banner.querySelector('.sync-age');
 if(current&&(!online||manualOffline))current.textContent=syncAge();
 else banner.innerHTML=connectionBanner();
}
async function retrySync(){
 const retry=app.querySelector('[data-do="retry-sync"]');
 if(retry)retry.disabled=true;
 try{
  loadFailed=false;
  if(vaultUnlocked()&&journal){await synchronize();return;}
  await checkConnection();
  if(online){await refresh();shell();}
 }catch(error){loadFailed=true;updateConnectionStatus();toast(error.message);}
 finally{if(retry)retry.disabled=false;}
}
const demoPhrase='FastUp-Evaluacion-Local-2026';
const demoPrefix='fast-up:demo:';
const phone=matchMedia('(max-width: 700px)');
const pageFilter=()=>['orders','assets'].includes(page);
const readCache=new Map();
function unreadRequests(){
 const key=JSON.stringify(['fast-up:read',!!config.demo,site,user.id]);
 let seen=readCache.get(key);
 if(!seen){
  try{seen=new Set(JSON.parse(localStorage.getItem(key)||'[]'));}catch{seen=new Set();}
  readCache.set(key,seen);
 }
 const pending=state.requests.filter(r=>r.status==='Por revisar'&&!state.notices.some(n=>n.title==='Nuevo aviso'&&n.body.startsWith(r.code+':')&&n.ackBy.includes(user.id)));
 if(page==='requests'&&!query&&!statusFilter){
  for(const r of pending)seen.add(r.id);
  try{localStorage.setItem(key,JSON.stringify([...seen]));}catch{}
 }
 return pending.filter(r=>!seen.has(r.id)).length;
}
const sidebarObserver=new ResizeObserver(entries=>entries.forEach(({target})=>scrollHints(target)));
function scrollHints(el){
 const bounds=el.getBoundingClientRect();
 for(const item of el.querySelectorAll('.nav-item,.nav-group')){
  const rect=item.getBoundingClientRect();
  const cut=rect.top<bounds.top-1||rect.bottom>bounds.bottom+1;
  item.classList.toggle('outside-nav',cut&&bounds.height>=rect.height);
 }
 el.parentElement?.classList.toggle('more-above',el.scrollTop>1);
 el.parentElement?.classList.toggle('more-below',el.scrollHeight-el.clientHeight-el.scrollTop>1);
}
function bindSidebar(offset){
 const el=app.querySelector('.main-navigation');
 sidebarObserver.disconnect();
 sidebarObserver.observe(el);
 el.addEventListener('scroll',()=>scrollHints(el),{passive:true});
 el.scrollTop=offset;
 scrollHints(el);
}
function commandSearch(){
 openDialog('Buscar en Fast Up','<input id="command-query" aria-label="Buscar en Fast Up" type="search" placeholder="Orden, activo o sección…"><div id="command-results"></div>');
 const input=modal.querySelector('#command-query'),results=modal.querySelector('#command-results');
 const items=[
  ...nav.filter(x=>x[3].includes(user.role)).map(([id,title,ico])=>({id,title,ico,kind:'Sección',action:'section'})),
  ...state.orders.filter(o=>user.role!=='technician'||o.technicianIds.includes(user.id)).map(o=>({id:o.id,title:o.code+' · '+o.title,kind:'Orden',ico:'clipboard',action:'order'})),
  ...state.assets.map(a=>({id:a.id,title:a.code+' · '+a.name,kind:'Activo',ico:'motor',action:'asset'}))
 ];
 function render(){
  const q=normalize(input.value.trim());
  results.innerHTML=items.filter(i=>normalize(i.title).includes(q)).slice(0,30).map(i=>`<button type="button" class="ghost" data-command="${i.action}" data-id="${esc(i.id)}">${icon(i.ico)}${esc(i.title)}<span class="small muted">${i.kind}</span></button>`).join('')||empty('Sin resultados','Prueba con otro nombre o código.');
 }
 results.onclick=e=>{
  const b=e.target.closest('[data-command]');if(!b)return;
  modal.close();
  if(b.dataset.command==='section')navigate(b.dataset.id);
  else if(b.dataset.command==='asset')assetDetail(b.dataset.id);
  else orderDetail(b.dataset.id);
 };
 input.oninput=render;
 input.onkeydown=e=>{if(e.key==='Enter')results.querySelector('button')?.click();};
 render();input.focus();
}
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&user&&state&&!modal.open){
  e.preventDefault();commandSearch();
 }
});
phone.addEventListener('change',()=>{
 if(!user||!state)return;
 if(phone.matches&&pageFilter()){statusFilter='';const filter=app.querySelector('#status-filter');if(filter)filter.value='';updateList();}
 app.querySelector('.topbar')?.classList.remove('search-open');
});
function bindSearch(){
 const input=app.querySelector('#global-search');
 input.oninput=()=>{
  if(!pageFilter())return;
  query=input.value;app.querySelector('#local-search').value=query;updateList();
 };
 input.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();input.value='';input.oninput();toggleSearch();}
  if(e.key==='Enter')input.blur();
 };
}
async function openLocal(id){
 const restore=async passphrase=>{
  const data=await unlockVault(id,passphrase);
  if(id.startsWith(demoPrefix)&&data.config?.demo!==true){lockVault();throw Error('Copia de evaluación no válida');}
  user=data.user;site=data.site;config=data.config||{};online=false;manualOffline=false;
  lastSnapshotAt=data.lastSnapshotAt||null;page=user.role==='operator'?'requests':'dashboard';
  setupJournal(data.state,data.queue||[],data);shell();
 };
 if(id.startsWith(demoPrefix)&&config.demo!==false)return restore(demoPhrase);
 form('Abrir copia sin conexión',[{name:'passphrase',label:'Frase local de acceso',type:'password',required:true}],p=>restore(p.passphrase),'Abrir');
}
function toggleSearch(){
 if(!pageFilter())return commandSearch();
 const bar=app.querySelector('.topbar');
 const opened=bar.classList.toggle('search-open');
 const control=bar.querySelector('.search-toggle');
 control.setAttribute('aria-expanded',String(opened));
 control.setAttribute('aria-label',opened?'Cerrar búsqueda':'Buscar activo u orden');
 control.innerHTML=icon(opened?'close':'search');
 const input=bar.querySelector('#global-search');
 if(opened){input.value=query;input.placeholder=page==='orders'?'Filtrar órdenes':'Filtrar activos';input.focus();}
 else{input.value='';input.oninput();control.focus();}
}
async function checkConnection(){
 if(checkingConnection||manualOffline||!user)return;checkingConnection=true;
 try{await api('/healthz',{timeoutMs:2500});const reconnected=!online;online=true;updateConnectionStatus();if(reconnected&&vaultUnlocked()&&journal)await synchronize();}
 catch{online=false;updateConnectionStatus();}finally{checkingConnection=false;}
}
function journalChanged(j){state=j.state;queue=j.entries;baseState=j.base;if(j.lastError?.network)online=false;}
const persist=async()=>{const data=journal?journal.export():{schemaVersion:2,user,site,state:baseState||state,queue,savedAt:new Date().toISOString()};data.user=user;data.site=site;data.config=config;data.lastSnapshotAt=lastSnapshotAt;data.savedAt=new Date().toISOString();return saveVault(data);};
function setupJournal(base,entries=[],local={}){
 journal=new WorkJournal({user,site,base,entries,drafts:local.drafts||{},files:local.files||{},save:async data=>{const saved=await saveVault({...data,config,lastSnapshotAt});assertLocal(saved,'Desbloquea la copia de trabajo antes de guardar.');},send:action=>api('/api/actions',{method:'POST',body:JSON.stringify(action)}),receipts:actions=>api('/api/action-status',{method:'POST',body:JSON.stringify({actions})}),snapshot:()=>api('/api/state?site='+encodeURIComponent(site)),onChange:journalChanged});
 journalChanged(journal);
}
async function refresh(){if(!online||manualOffline)return;if(journal&&vaultUnlocked()){journal.site=site;journal.user=user;await journal.refresh();}else{baseState=await api('/api/state?site='+encodeURIComponent(site));state=structuredClone(baseState);}lastSnapshotAt=new Date().toISOString();}
async function hydrate(session){
 user=session.user;csrf=session.csrf;journal=null;queue=[];baseState=null;site=user.siteIds.includes(site)?site:user.siteIds[0];
 const linkedSite=new URL(location.href).searchParams.get('site');if(linkedSite&&user.siteIds.includes(linkedSite))site=linkedSite;
 page=user.role==='operator'?'requests':user.role==='warehouse'?'inventory':'dashboard';online=true;manualOffline=false;
 readMachineLink();await refresh();shell();try{await prepareVault();}finally{openMachineLink();}
}
// Links from a machine's QR page: ?asset= opens its detail, ?report= the fault form for it.
// A report waits until the local copy is ready, because saving needs it.
let machineLink=null;
function readMachineLink(){
 const link=new URL(location.href),asset=link.searchParams.get('asset'),report=link.searchParams.get('report');
 if(!asset&&!report)return;machineLink={asset,report};
 link.searchParams.delete('asset');link.searchParams.delete('report');history.replaceState(null,'',link.pathname+link.search+link.hash);
}
function openMachineLink(){
 if(!machineLink||!user)return;const {asset,report}=machineLink,known=id=>id&&state.assets.some(a=>a.id===id&&a.status!=='Retirado');
 if(known(report)&&can('operator','technician','supervisor')){if(!vaultUnlocked())return;machineLink=null;page='requests';shell();requestForm(report);return;}
 machineLink=null;if(known(report||asset))assetDetail(report||asset);
}
async function prepareVault(){
 if(vaultUnlocked())return;
 const demo=config.demo===true,profileId=demo?demoPrefix+user.id:user.id;
 const profiles=await vaultProfiles(),exists=profiles.some(x=>x.id===profileId);
 const prepare=async p=>{
  if(exists){const cached=await unlockVault(profileId,p.passphrase);assertLocal(cached.user.id===user.id,'Usuario incompatible');setupJournal(cached.state,cached.queue||[],cached);}
  else{await enableVault({...user,id:profileId},p.passphrase,{schemaVersion:2,user,site,state:baseState||state,queue:[],config,lastSnapshotAt,savedAt:new Date().toISOString()});setupJournal(baseState||state,[]);}
  if(online&&!manualOffline){try{await journal.refresh();lastSnapshotAt=new Date().toISOString();if(queue.some(e=>e.status==='pending'))await journal.sync();}catch(e){if(e.network)online=false;else if(e.status!==401)throw e;}}
  const ready=await offlineReady;assertLocal(ready!==false,'No se pudo preparar el arranque sin conexión. Recarga con conexión y vuelve a intentarlo.');await persist();await activateSafeUpdate();shell();
 };
 if(demo)return prepare({passphrase:demoPhrase});
 form(exists?'Desbloquear copia de trabajo':'Preparar trabajo sin conexión',[{name:'passphrase',label:exists?'Frase local de acceso':'Frase local de al menos 10 caracteres',type:'password',required:true,minlength:10}],prepare,'Continuar','Protege los datos de este dispositivo y permite guardar trabajo sin conexión. Esta frase es local; no cambia tu contraseña de acceso.',openMachineLink);
}
function assertLocal(condition,message){if(!condition)throw Error(message);}
async function act(type,payload,record=null){
 assertLocal(vaultUnlocked()&&journal,'Prepara o desbloquea tu copia de trabajo desde Configuración.');
 const serverOnly=['plan.generate','import.preview','import.commit','import.reverse','history.preview','history.commit','history.reverse'];
 assertLocal(!serverOnly.includes(type)||(online&&!manualOffline&&!queue.length),'Esta operación necesita conexión y los cambios sincronizados.');
 const queued=await journal.enqueue(type,payload,record);journalChanged(journal);
 if(online&&!manualOffline){try{await journal.sync();journalChanged(journal);if(journal.lastError?.network)online=false;}catch(e){if(e.network)online=false;else if(e.status===401){online=false;toast('Sesión vencida. Tus cambios quedan guardados en el dispositivo.');}else throw e;}}
 const entry=queue.find(e=>e.operationId===queued.entry.operationId);
 if(entry?.status==='conflict'){shell();toast('El cambio está guardado y requiere revisión en Sincronización.');return {queued:true,result:queued.result};}
 if(entry){shell();toast(entry.status==='confirmed'?'Servidor confirmado · copia local pendiente de actualizar':'Guardado en este dispositivo · pendiente de sincronizar');return {queued:true,result:queued.result};}
 return {result:queued.result};
}
async function activateSafeUpdate(){if(!vaultUnlocked()||queue.length||!('serviceWorker' in navigator))return;const registration=await navigator.serviceWorker.getRegistration();registration?.waiting?.postMessage('ACTIVATE_UPDATE');}
async function synchronize(){
 if(busy)return;assertLocal(vaultUnlocked()&&journal,'Desbloquea la copia local primero.');busy=true;manualOffline=false;
 try{const session=await api('/api/me');assertLocal(session.user.id===user.id,'Inicia sesión con el usuario de estos registros.');user=session.user;csrf=session.csrf;journal.user=user;online=true;await journal.sync();journalChanged(journal);online=journal.connected;await activateSafeUpdate();shell();toast(queue.length?'Hay registros que necesitan revisión.':'Todos los cambios están confirmados por el servidor.');}
 catch(error){online=false;shell();toast(error.status===401?'Inicia sesión otra vez. Tus cambios locales se conservan.':error.message);}finally{busy=false;}
}
async function showLogin(){
 user=null;state=null;journal=null;machineLink=null;queue=[];baseState=null;const profiles=(await vaultProfiles().catch(()=>[])).filter(p=>!p.id.startsWith(demoPrefix)||config.demo!==false);
 app.innerHTML=`<main class="login-shell"><section class="login-box"><div class="brand">${logoMark}<span>Fast Up</span></div><h1>Gestión de mantenimiento</h1><p class="sub">Accede a tu espacio de trabajo.</p>${!online?'<div class="banner warn">Servidor sin conexión. Puedes abrir una copia de trabajo ya preparada en este dispositivo.</div>':''}${config.demo?'<div class="banner">Evaluación local con datos de ejemplo. La copia de demostración se abre automáticamente. Usa solo datos ficticios.</div>':''}<form id="login-form"><label>Correo<input name="email" type="email" autocomplete="username" required value="${config.demo?'supervisor@fastup.local':''}"></label><label>Contraseña<input name="password" type="password" autocomplete="current-password" required ${config.demo?'value="FastUp-Demo-2026!"':''}></label><button class="primary" type="submit">Ingresar ${icon('arrow')}</button><div class="form-error" role="alert"></div></form>${config.demo?`<div class="demo-list">${['supervisor','technician','tech2','operator','warehouse','manager','admin'].map(id=>button(id==='tech2'?'Técnico 2':labels[id]||'Técnico','demo-user',id)).join('')}</div><p class="caption">Contraseña de demostración: FastUp-Demo-2026!</p>`:''}${profiles.length?`<hr class="divider"><p class="small muted">Copias cifradas disponibles</p><div class="demo-list">${profiles.map(x=>button(x.name+(x.id.startsWith(demoPrefix)?' · Demo':''),'offline-unlock',x.id)).join('')}</div>`:''}<p class="login-foot">Órdenes, activos y trabajo en terreno · Teléfono, tablet y PC</p></section></main>`;
 app.querySelector('#login-form').addEventListener('submit',async e=>{e.preventDefault();const el=e.currentTarget;const submit=el.querySelector('button');submit.disabled=true;try{const data=Object.fromEntries(new FormData(el));const session=await api('/api/login',{method:'POST',body:JSON.stringify(data)});online=true;await hydrate(session);}catch(error){el.querySelector('.form-error').textContent=error.message;}finally{submit.disabled=false;}});
}
function navigationItem(id,label,ico,extraClass=''){
 const def=nav.find(x=>x[0]===id);if(!def||!def[3].includes(user.role))return '';
 const count=id==='partrequests'&&can('supervisor')?(state.partRequests||[]).filter(r=>r.status==='Pendiente').length:id==='requests'?unreadRequests():id==='sync'?queue.length:id==='notices'?state.notices.filter(x=>!x.ackBy.includes(user.id)).length:0;
 return `<button class="nav-item ${page===id?'active':''} ${extraClass}" type="button" data-nav="${id}" ${page===id?'aria-current="page"':''}>${icon(ico||def[2])}<span class="nav-label">${esc(label||def[1])}</span>${count?`<span class="nav-count">${count}</span>`:''}</button>`;
}
function bottomNavigation(){
 return `<nav class="bottom-nav" aria-label="Accesos rápidos">
  ${navigationItem('orders','Órdenes','clipboard')}
  ${navigationItem('requests','Avisos','message')}
  ${navigationItem('assets','Activos','motor')}
  ${navigationItem('notices','Alertas','bell')}
  <button type="button" class="nav-item" data-do="menu" aria-controls="app-sidebar">${icon('menu')}<span>Más</span></button>
 </nav>`;
}
function shell(){
 if(!user||!state)return;const allowed=nav.filter(x=>x[3].includes(user.role));if(!allowed.some(x=>x[0]===page))page=allowed[0][0];
 const navScroll=app.querySelector('.main-navigation')?.scrollTop||0;
 const plant=currentSite(),unread=state.notices.filter(x=>!x.ackBy.includes(user.id)).length;
 const maintenanceAllowed=['orders','plans','planning','procedures'].some(id=>allowed.some(x=>x[0]===id));
 app.innerHTML=`<div class="app-layout" data-page="${esc(page)}"><aside class="sidebar" id="app-sidebar"><a class="side-brand" href="#" data-nav="dashboard">${logoMark}<span>Fast Up</span></a><nav class="main-navigation" aria-label="Navegación principal">${navigationItem('dashboard','Inicio','home')}${navigationItem('plant','Estado de planta','activity')}${navigationItem('assets','Activos','motor')}${navigationItem('requests','Avisos de falla','message')}${maintenanceAllowed?`<button type="button" class="nav-group" data-do="toggle-maintenance" aria-expanded="${menuExpanded}">${icon('tool')}<span>Mantenimiento</span>${icon(menuExpanded?'chevron-up':'chevron-down')}</button><div class="nav-children" ${menuExpanded?'':'hidden'}>${navigationItem('orders','Órdenes de trabajo','', 'child')+navigationItem('partrequests',user.role==='technician'?'Mis solicitudes':'Solicitudes de repuesto','','child')}${navigationItem('plans','Preventivo','','child')}${can('supervisor','technician','manager')?`<button type="button" class="nav-item child ${page==='orders'&&typeFilter==='Correctiva'?'active':''}" data-do="corrective"><span class="nav-label">Correctivo</span></button>`:''}${navigationItem('condition','Por condición','','child')}${navigationItem('procedures','Procedimientos','','child')}${navigationItem('planning','Planificación','','child')}</div>`:''}<div class="nav-divider"></div>${navigationItem('inventory','Inventario','package')}${navigationItem('reports','Reportes','chart')}${navigationItem('resources','Recursos','tool')}${navigationItem('admin','Usuarios y permisos','users')}${navigationItem('settings','Configuración','settings')}</nav><div class="side-bottom">${navigationItem('sync','Sincronización','cloud')}<div class="plant-label">${icon('factory')}<span>${esc(plant?.name)}</span></div><span class="small">${config.demo?'Entorno de evaluación':'Gestión de mantenimiento'}</span></div></aside><div class="main-column"><header class="topbar"><button class="ghost mobile-menu" type="button" data-do="menu" aria-label="Abrir menú">${icon('menu')}</button><div class="top-spacer">${logoMark}<span>Fast Up</span></div><button type="button" class="ghost search-toggle" aria-label="Buscar activo u orden" aria-controls="global-search" aria-expanded="false" data-do="toggle-search">${icon('search')}</button><button type="button" class="command-trigger ghost" data-do="command" aria-keyshortcuts="Control+k">${icon('search')}Buscar en Fast Up<kbd>Ctrl + K</kbd></button><label class="top-search">${icon('search')}<input type="search" id="global-search" aria-label="Buscar activo u orden" placeholder="Buscar…" value="${esc(query)}"></label><div class="top-separator"></div><button type="button" class="notification-button" data-nav="notices" aria-label="Alertas">${icon('bell')}${unread?'<span class="notification-dot"></span>':''}</button><div class="top-separator"></div><div class="profile-control"><button type="button" class="profile-button" aria-label="Perfil de ${esc(labels[user.role])}" data-do="profile" aria-expanded="${profileOpen}"><span class="avatar">${icon('user')}</span><span>${esc(labels[user.role])}</span>${icon('chevron-down')}</button>${profileOpen?`<div class="profile-menu"><strong>${esc(user.name)}</strong><span class="small muted">${esc(user.email)}</span>${button('Configuración','open-settings')}${button('Cerrar sesión','logout','','', 'logout')}</div>`:''}</div></header><main class="workspace"><div class="plant-context"><div class="breadcrumb">${esc(plant?.name)}<span>/</span>${esc(nav.find(x=>x[0]===page)?.[1])}</div>${user.siteIds.length>1?`<select id="site-picker" aria-label="Cambiar planta">${state.sites.map(s=>`<option value="${esc(s.id)}" ${s.id===site?'selected':''}>${esc(s.name)}</option>`).join('')}</select>`:''}</div><div id="connection-banner">${connectionBanner()}</div>${queue.length?`<div class="banner pending-banner"><span>${queue.filter(e=>e.status!=='confirmed').length} cambios por sincronizar${queue.some(e=>e.status==='conflict')?' · Hay registros por revisar':''}</span>${link('Ver detalles','goto-sync','')}</div>`:''}<div id="page-content"></div></main></div><footer class="app-statusbar" aria-live="polite"><span>${icon('user')}<span>Usuario: <strong>${esc(labels[user.role])}</strong></span></span><span>${icon('database')}<span class="wide-label">Servidor</span><span id="connection-label">${online&&!manualOffline?'En línea':'Sin conexión'}</span><i id="connection-dot" class="status-dot ${online&&!manualOffline?'':'offline'}"></i></span><button type="button" data-nav="sync">${icon('refresh')}<span class="sync-text ${online&&!manualOffline&&vaultUnlocked()&&!queue.length?'synced':''}">${queue.some(e=>e.status==='conflict')?'Requiere revisión':queue.length?`${queue.length} pendientes`:vaultUnlocked()?(online&&!manualOffline?'Sincronización correcta':'Guardado local'):'Copia bloqueada'}</span><i class="status-dot ${queue.length||!vaultUnlocked()?'offline':''}"></i></button><span class="status-version">v1.1.0</span></footer>${bottomNavigation()}<button class="sidebar-overlay" type="button" data-do="menu" aria-label="Cerrar menú"></button></div>`;
 bindSidebar(navScroll);
 renderPage();bindSearch();
 app.querySelector('#site-picker')?.addEventListener('change',async e=>{const previousSite=site;try{assertLocal(online&&!manualOffline,'Cambiar de planta requiere conexión para descargar su información.');site=e.target.value;await refresh();shell();}catch(error){site=previousSite;if(journal)journal.site=site;e.target.value=site;toast(error.message);}});
}
const requiresServer=new Set(['new-user','edit-user','new-site','import','import-detail','commit-import','reverse-import','generate-pm','system-health','export-site']);
function renderPage(){const root=app.querySelector('#page-content');const views={dashboard:dashboardView,plant:plantView,orders:ordersView,requests:requestsView,assets:assetsView,plans:plansView,inventory:inventoryView,partrequests:partRequestsView,planning:planningView,procedures:proceduresView,condition:conditionView,reports:reportsView,resources:resourcesView,notices:noticesView,sync:syncView,admin:adminView,settings:settingsView};root.innerHTML=views[page]();root.querySelector('#local-search')?.addEventListener('input',e=>{query=e.target.value;app.querySelector('#global-search').value=query;updateList();});root.querySelector('#status-filter')?.addEventListener('change',e=>{orderTab='all';statusFilter=e.target.value;updateList();});if(page==='reports')loadReports();if(page==='admin')loadIntegrations();if(!online||manualOffline)root.querySelectorAll('[data-do]').forEach(control=>{if(requiresServer.has(control.dataset.do)){control.disabled=true;control.title='Disponible con conexión al servidor';control.setAttribute('aria-label',control.textContent+' · requiere conexión');}});}
function updateList(){const el=app.querySelector('#list-region');if(el)el.innerHTML=page==='orders'?orderList():page==='assets'?assetList():requestList();}
function filters(placeholder,statuses=[]){return `<div class="toolbar"><input id="local-search" type="search" aria-label="Buscar" placeholder="${esc(placeholder.replace(/^Buscar/,"Filtrar por"))}" value="${esc(query)}">${statuses.length?`<select id="status-filter" aria-label="Estado"><option value="">Todos los estados</option>${statuses.map(s=>`<option ${s===statusFilter?'selected':''}>${s}</option>`).join('')}</select>`:''}</div>`;}
// Presentation preferences are local to this view. Only filtered copies are sorted.
let orderTab='all', orderView='list', orderSort=-1, orderDirection=1;
const orderStatuses=['Registrada','Asignada','En proceso','En espera de repuesto','En prueba','Finalizada','Cancelada'];
const orderTabs=[
 ['all','Todas',()=>true],['open','Abiertas',o=>!closed(o)],['late','Vencidas',due],
 ['waiting','En espera de repuesto',o=>o.status==='En espera de repuesto']
];
const technicians=o=>o.technicianIds.map(id=>name('users',id)).join(', ');
const assignedTo=o=>!o.technicianIds.length&&!closed(o)&&user.role==='supervisor'
 ? link('Asignar','assign',o.id) : esc(technicians(o)||'Sin asignar');
const orderColumns=[
 ['Orden',o=>o.code],
 ['Activo / trabajo',o=>name('assets',o.assetId,'code')+' '+name('assets',o.assetId)+' '+o.title],
 ['Estado',o=>o.status],
 ['Prioridad',o=>['Alta','Media','Baja'].indexOf(o.priority)],
 ['Responsable',o=>technicians(o)||'Sin asignar'],
 ['Vencimiento',o=>Date.parse(o.dueAt)||0]
];
const collator=new Intl.Collator('es',{numeric:true,sensitivity:'base'});
function orderHeader(title,column){
 const selected=orderSort===column, direction=orderDirection===1?'ascending':'descending';
 return `<th scope="col" ${selected?`aria-sort="${direction}"`:''}><button class="ghost sort-header" type="button" data-do="sort-orders" data-id="${column}">${title}${icon(!selected?'sort':orderDirection===1?'chevron-up':'chevron-down')}</button></th>`;
}
function setOrderControl(action,id){
 if(action==='order-scope')orderTab=id;
 if(action==='order-view')orderView=id;
 if(action==='sort-orders'){
  orderDirection=orderSort===Number(id)?-orderDirection:1;
  orderSort=Number(id);
 }
 const left=app.querySelector('.desktop-orders .table-wrap')?.scrollLeft||0;
 updateList();
 const wrap=app.querySelector('.desktop-orders .table-wrap');
 if(wrap)wrap.scrollLeft=left;
 const selected=app.querySelector(`#list-region [data-do="${action}"][data-id="${id}"]`);
 selected?.focus({preventScroll:true});
 if(action==='order-scope')selected?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function ordersView(){
 return heading(user.role==='technician'?'Mis órdenes de trabajo':'Órdenes de trabajo',user.role==='technician'?'Consulta tus tareas y registra el trabajo realizado.':'Prioriza, asigna y da seguimiento al mantenimiento.',can('supervisor')?button('Crear orden','new-order','',true,'plus'):'')
  +filters('Buscar orden, activo o ubicación',orderStatuses)+`<div id="list-region">${orderList()}</div>`;
}
function orderList(){
 const all=state.orders.filter(o=>(user.role!=='technician'||o.technicianIds.includes(user.id))
  &&normalize([o.code,o.title,name('assets',o.assetId,'code'),name('assets',o.assetId),name('assets',o.assetId,'location')].join(' ')).includes(normalize(query))
  &&(!statusFilter||o.status===statusFilter)&&(!typeFilter||o.type===typeFilter));
 const rows=all.filter(orderTabs.find(([key])=>key===orderTab)[2]);
 if(orderSort>=0){
  const value=orderColumns[orderSort][1];
  rows.sort((a,b)=>orderDirection*collator.compare(value(a),value(b)));
 }
 const tabs=orderTabs.map(([key,title,test])=>`<button type="button" class="tab ${key===orderTab?'active':''}" aria-pressed="${key===orderTab}" data-do="order-scope" data-id="${key}">${title} <span>${all.filter(test).length}</span></button>`).join('');
 const views=[['list','Lista','list'],['board','Tablero','columns']].map(([key,title,ico])=>`<button class="btn" type="button" data-do="order-view" data-id="${key}" aria-pressed="${orderView===key}">${icon(ico)}${title}</button>`).join('');
 const controls=`<div class="order-controls"><div class="tabs" role="group" aria-label="Filtrar órdenes">${tabs}</div><div class="view-switch" role="group" aria-label="Vista">${views}</div></div>`;
 if(!rows.length)return controls+empty('No hay órdenes con estos filtros','Prueba con otra búsqueda o selecciona Todas.');
 if(orderView==='board')return controls+orderBoard(rows);
 const desktop=table(orderColumns.map(([label])=>label),rows.map(o=>`<tr>
  <td>${link(o.code,'order',o.id)}</td>
  <td><span class="asset-code">${esc(name('assets',o.assetId,'code'))}</span> · <strong>${esc(name('assets',o.assetId))}</strong><div class="sub">${esc(o.title)}</div></td>
  <td>${badge(o.status)}</td><td>${priority(o.priority)}</td><td>${assignedTo(o)}</td>
  <td>${due(o)?badge('Vencida')+' ':''}<span class="small">${fmt(o.dueAt,false)}</span></td></tr>`),orderHeader);
 return `${controls}<div class="desktop-orders">${desktop}</div><div class="phone-list">${rows.map(o=>compactRecord(state.assets.find(a=>a.id===o.assetId),o)).join('')}</div>`;
}
function compactRecord(asset,order){
 const record=order||asset, tone=statusTone(record.status);
 const title=order?order.title:asset.name;
 const location=[order&&asset?.name,asset?.location,asset?.criticality&&'Criticidad '+asset.criticality].filter(Boolean).join(' · ');
 return `<article class="compact-record card ${order?'phone-order card--order':'phone-asset'}" data-status="${tone}">
  <button type="button" class="record-open ghost" data-do="${order?'order':'asset'}" data-id="${esc(record.id)}">
   <span class="code">${esc(record.code)}</span><strong>${esc(title)}</strong>
  </button>
  <p class="record-sub">${esc(location)}</p>
  <div class="record-meta">${badge(record.status)}${order?priority(order.priority)+(due(order)?badge('Vencida'):`<span class="small muted">${fmt(order.dueAt,false)}</span>`):''}</div>
 </article>`;
}
function orderBoard(rows){
 const statuses=new Set([...orderStatuses,...rows.map(o=>o.status)]);
 const columns=[...statuses].map(status=>{
  const matches=rows.filter(o=>o.status===status);
  if(!matches.length)return '';
  return `<section class="board-column"><h3>${badge(status)}<span>${matches.length}</span></h3>
   ${matches.map(o=>`<article class="card board-order card--order" data-status="${statusTone(o.status)}">
    <div class="row between">${link(o.code,'order',o.id)}${priority(o.priority)}</div>
    <strong>${esc(o.title)}</strong>
    <p class="sub"><span class="asset-code">${esc(name('assets',o.assetId,'code'))}</span> · ${esc(name('assets',o.assetId))}</p>
    <div class="board-meta">${assignedTo(o)}<span class="small">${due(o)?badge('Vencida'):fmt(o.dueAt,false)}</span></div>
   </article>`).join('')}</section>`;
 }).join('');
 return `<div class="order-board" tabindex="0" role="region" aria-label="Tablero por estado">${columns}</div>`;
}
function requestsView(){return heading('Avisos de falla','Registra anomalías y consulta el resultado de su revisión.',can('operator','technician','supervisor')?button('Reportar falla','new-request','',true,'plus'):'')+filters('Buscar aviso o descripción',['Por revisar','Aceptado','Vinculado','Rechazado'])+`<div id="list-region">${requestList()}</div>`;}
function requestList(){return table(['Aviso','Activo / descripción','Condición','Estado','Seguimiento'],state.requests.filter(r=>normalize(r.code+' '+r.description).includes(normalize(query))&&(!statusFilter||statusFilter===r.status)).map(r=>`<tr><td><span class="code">${esc(r.code)}</span><div class="sub">${fmt(r.occurredAt)}</div></td><td><span class="asset-code">${esc(name('assets',r.assetId,'code'))}</span> · <strong>${esc(name('assets',r.assetId))}</strong><div class="sub">${esc(r.description)}</div></td><td>${esc(r.condition)}</td><td>${badge(r.status)}</td><td>${can('supervisor')&&r.status==='Por revisar'?button('Revisar','triage',r.id):r.orderId?can('supervisor')?link(name('orders',r.orderId,'code'),'order',r.orderId):esc(name('orders',r.orderId,'code')):esc(r.resolution||'Pendiente de revisión')}</td></tr>`));}
function assetsView(){return heading('Activos','Equipos, ubicaciones, historial e identificación.',can('supervisor')?button('Registrar activo','new-asset','',true,'plus'):'')+filters('Buscar código, equipo o ubicación')+`<div id="list-region">${assetList()}</div>`;}
function assetList(){
 const rows=state.assets.filter(a=>normalize([a.code,a.name,a.location,a.equipmentType,a.brand,a.serial].join(' ')).includes(normalize(query)));
 if(!rows.length)return empty('No hay activos con estos filtros','Prueba con otro código, equipo o ubicación.');
 const desktop=table(['Activo','Ubicación / jerarquía','Estado','Criticidad','Medidor'],rows.map(a=>`<tr><td>${link(a.code,'asset',a.id)}<div><strong>${esc(a.name)}</strong></div></td><td>${esc(a.location)}<div class="sub">${a.parentId?esc(name('assets',a.parentId)):'Nivel principal'}</div></td><td>${badge(a.status)}</td><td>${esc(a.criticality)}</td><td>${n(a.meter)} ${esc(a.unit)}</td></tr>`));
 return `<div class="desktop-assets">${desktop}</div><div class="phone-list asset-cards">${rows.map(a=>compactRecord(a)).join('')}</div>`;
}
function plansView(){return heading('Mantenimiento preventivo','Reglas por calendario o uso, con historial preservado.',can('supervisor')?button('Generar órdenes','generate-pm')+button('Crear plan','new-plan','',true,'plus'):'')+table(['Plan','Activo','Regla','Próximo vencimiento','Estado',''],state.plans.map(p=>`<tr><td><strong>${esc(p.name)}</strong><div class="sub">${esc(name('templates',p.templateId))}</div></td><td>${esc(name('assets',p.assetId))}</td><td>${p.mode==='fixed'?'Fija':'Desde finalización'}<div class="sub">${p.intervalDays?`${p.intervalDays} días`:''}${p.intervalMeter?` / ${p.intervalMeter} ${esc(name('assets',p.assetId,'unit'))}`:''}</div></td><td>${p.nextDue?fmt(p.nextDue,false):''}${p.nextMeter!==null?`<div class="sub">Medidor: ${n(p.nextMeter)}</div>`:''}</td><td>${badge(p.active?'Activo':'Suspendido')}</td><td>${can('supervisor')?button(p.active?'Suspender':'Activar','toggle-plan',p.id):''}</td></tr>`))+`<p class="caption">La generación es explícita. Cada plan mantiene como máximo una orden abierta; los períodos fijos omitidos se registran a través del vencimiento de la orden generada. Finalizar una orden flotante calcula su siguiente intervalo.</p>`;}
function inventoryView(){return heading('Bodega y repuestos','Stock, reservas, entregas, devoluciones y costos históricos.',can('warehouse','supervisor')?button('Registrar repuesto','new-part','',true,'plus'):'')+table(['Repuesto','Ubicación','Stock / mínimo','Reservado','Costo unitario',''],state.parts.map(p=>`<tr><td><strong class="code">${esc(p.code)}</strong><div class="sub">${esc(p.name)}</div></td><td>${esc(p.bin)}</td><td>${p.stock<p.minStock?fastUpChips.tone(`${n(p.stock)} / ${n(p.minStock)} · bajo mínimo`,'waiting'):`${n(p.stock)} / ${n(p.minStock)}`} ${esc(p.unit)}</td><td>${n(state.reservations.filter(r=>r.partId===p.id&&r.status==='Activa').reduce((n,r)=>n+r.quantity,0))}</td><td>${p.cost===undefined?'Restringido':money(p.cost,p.currency)}</td><td>${can('warehouse')?button('Movimiento','stock',p.id):''}${can('warehouse','supervisor')?button('Reservar','reserve',p.id):''}</td></tr>`))+`<hr class="divider"><h3 class="panel-heading">Movimientos recientes</h3>${table(['Fecha','Repuesto','Movimiento','Cantidad','Orden','Responsable'],[...state.movements].reverse().slice(0,50).map(m=>`<tr><td>${fmt(m.occurredAt)}</td><td>${esc(name('parts',m.partId))}</td><td>${esc(({receipt:'Recepción',issue:'Entrega',return:'Devolución',adjustment:'Ajuste'})[m.type])}</td><td>${n(m.quantity)}</td><td>${esc(name('orders',m.orderId,'code'))}</td><td>${esc(name('users',m.authorId))}</td></tr>`))}<hr class="divider"><h3 class="panel-heading">Reservas activas</h3>${table(['Repuesto','Orden','Cantidad',''],state.reservations.filter(r=>r.status==='Activa').map(r=>`<tr><td>${esc(name('parts',r.partId))}</td><td>${esc(name('orders',r.orderId,'code'))}</td><td>${n(r.quantity)}</td><td>${can('warehouse','supervisor')?button('Liberar','release-reservation',r.id):''}</td></tr>`))}`;}
function conditionView(){
 const inspections=state.orders.filter(o=>o.type==='Inspección'),checks=inspections.flatMap(o=>o.checks.map(c=>({...c,order:o,task:o.tasks.find(t=>t.id===c.taskId)})));
 return heading('Mantenimiento por condición','Inspecciones, mediciones y seguimiento de hallazgos.',can('supervisor')?button('Crear inspección','new-inspection','',true,'plus'):'')+`<div class="stats">${stat('Inspecciones abiertas',inspections.filter(o=>!closed(o)).length)}${stat('Hallazgos registrados',checks.filter(c=>c.result==='Fail').length)}${stat('Lecturas de uso',state.readings.length)}</div><section class="panel"><h3>Órdenes de inspección</h3>${table(['Orden','Activo','Trabajo','Estado'],inspections.map(o=>`<tr><td>${link(o.code,'order',o.id)}</td><td>${esc(name('assets',o.assetId))}</td><td>${esc(o.title)}</td><td>${badge(o.status)}</td></tr>`))}</section><hr class="divider"><h3 class="panel-heading">Mediciones y resultados de inspección</h3>${table(['Fecha','Activo / orden','Punto','Valor / rango','Resultado','Seguimiento'],checks.map(c=>`<tr><td>${fmt(c.at)}</td><td>${esc(name('assets',c.order.assetId))}<div>${link(c.order.code,'order',c.order.id)}</div></td><td>${esc(c.task?.label)}</td><td>${c.task?.type==='reading'?`${esc(c.value)} ${esc(c.task.unit)}<div class="small">${esc(c.task.min??'—')} a ${esc(c.task.max??'—')}</div>`:'Verificación'}</td><td>${badge(c.result)}</td><td>${c.followUpId?link(name('orders',c.followUpId,'code'),'order',c.followUpId):esc(c.note||'—')}</td></tr>`))}<p class="caption">Los límites se toman del procedimiento copiado a cada orden. Un resultado fuera de rango exige registrar una falla y genera una orden correctiva vinculada.</p><hr class="divider"><h3 class="panel-heading">Últimas lecturas de uso</h3>${table(['Activo','Fecha','Lectura','Acumulado'],[...state.readings].sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt)).slice(0,25).map(r=>`<tr><td>${link(name('assets',r.assetId),'asset',r.assetId)}</td><td>${fmt(r.occurredAt)}</td><td>${n(r.value)} ${esc(r.unit)}</td><td>${n(r.effectiveValue)}</td></tr>`))}`;
}
function proceduresView(){return heading('Procedimientos','Instrucciones y listas de inspección copiadas a cada orden.',can('supervisor')?button('Crear procedimiento','new-template','',true,'plus'):'')+`<div class="resource-grid">${state.templates.map(t=>`<article class="resource-item">${badge('Versión '+t.version)}<h3>${esc(t.name)}</h3><p class="sub">${esc(t.instructions)}</p><ol>${t.tasks.map(x=>`<li class="sub">${esc(x.label)} ${x.type==='reading'?`(${esc(x.unit)}; ${x.min??'—'} a ${x.max??'—'})`:''}</li>`).join('')||'<li>Sin tareas registradas</li>'}</ol></article>`).join('')||empty('Sin procedimientos')}</div>`;}
function planningView(){const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+i);return d;});return heading('Planificación','Carga por responsable y próxima semana.',can('supervisor')?button('Crear orden','new-order','',true,'plus'):'')+`<div class="month-grid">${days.map(d=>`<div class="day-column"><div class="day-label">${fmt(d,false)}</div>${state.orders.filter(o=>!closed(o)&&new Date(o.plannedAt).toDateString()===d.toDateString()).map(o=>`<button type="button" class="calendar-order" data-do="order" data-id="${o.id}"><strong>${esc(o.code)}</strong><br>${esc(o.title)}<br>${n(o.estimatedHours)} h · ${esc(o.technicianIds.map(id=>name('users',id)).join(', ')||'Sin asignar')}</button>`).join('')||'<div class="empty empty-state"><strong>Sin órdenes</strong></div>'}</div>`).join('')}</div><hr class="divider"><h3 class="panel-heading">Disponibilidad y carga abierta</h3>${table(['Técnico','Especialidad / turno','Disponibilidad','Horas estimadas asignadas','Órdenes abiertas'],state.users.filter(u=>u.role==='technician').map(u=>{const orders=state.orders.filter(o=>!closed(o)&&o.technicianIds.includes(u.id));return `<tr><td>${esc(u.name)}</td><td>${esc(u.specialty)} · ${esc(u.shift)}</td><td>${badge(u.available?'Disponible':'No disponible')}</td><td>${n(orders.reduce((n,o)=>n+o.estimatedHours,0))} h</td><td>${orders.length}</td></tr>`;}))}<p class="caption">La carga muestra horas por orden asignada a cada técnico; es una referencia de planificación, no un calendario de asistencia o nómina.</p>`;}
function dashboardView(){
 const open=state.orders.filter(o=>!closed(o)),stopped=state.assets.filter(a=>a.status==='Detenido');
 const modules=[['assets','Activos','Registrar y consultar equipos','motor'],['orders','Órdenes de mantenimiento','Gestionar intervenciones','clipboard'],['inventory','Inventario','Control de repuestos','cubes'],['reports','Reportes','Indicadores y análisis','chart']].filter(([id])=>nav.find(n=>n[0]===id)?.[3].includes(user.role));
 return heading('Inicio','Gestión de mantenimiento industrial')+`<section class="home-modules" aria-label="Módulos de mantenimiento">${modules.map(([id,title,description,ico])=>`<button type="button" class="module-card" data-nav="${id}"><span class="module-icon">${icon(ico)}</span><h2>${title}</h2><p>${description}</p><span class="module-arrow">${icon('arrow-right')}</span></button>`).join('')}</section><section class="home-overview" aria-label="Actividad de mantenimiento"><div class="section-heading"><h2>Resumen operativo</h2><span class="small muted">${lastSnapshotAt?'Última actualización: '+fmt(lastSnapshotAt):'Información disponible en este dispositivo'}</span></div><div class="home-metrics">${stat('Órdenes abiertas',open.length)}${stat('Vencidas',open.filter(due).length)}${stat('Prioridad alta',open.filter(o=>o.priority==='Alta').length)}<button type="button" class="stat stat-link" data-nav="plant"><span class="stat-label">Equipos detenidos</span><span class="stat-value">${stopped.length}</span><span class="small">Ver estado de planta</span></button></div><div class="two-col"><section class="panel"><div class="row between"><h3>Trabajo prioritario</h3>${link('Ver órdenes','goto-orders','')}</div>${open.filter(o=>o.priority==='Alta'||due(o)).slice(0,4).map(o=>`<div class="attention-row"><div>${link(o.code,'order',o.id)}<p>${esc(o.title)}</p><span class="small muted">${esc(name('assets',o.assetId))}</span></div><div class="record-meta">${badge(o.status)}${priority(o.priority)}</div></div>`).join('')||empty('No hay trabajo prioritario pendiente')}</section><section class="panel"><div class="row between"><h3>Estado de la operación</h3>${badge(online&&!manualOffline?'Conectado':'Sin conexión')}</div><div class="operation-row"><span>Activos registrados</span><strong>${state.assets.length}</strong></div><div class="operation-row"><span>Avisos por revisar</span><strong>${state.requests.filter(r=>r.status==='Por revisar').length}</strong></div><div class="operation-row"><span>Registros por sincronizar</span><strong>${queue.length}</strong></div><div class="operation-row"><span>Planes preventivos activos</span><strong>${state.plans.filter(p=>p.active).length}</strong></div></section></div></section><div class="factory-watermark" aria-hidden="true">${icon('factory')}</div>`;
}
function settingsView(){return heading('Configuración','Tu espacio de trabajo, conexión y continuidad operativa.')+`<div class="two-col"><section class="panel"><h3>Copia de trabajo</h3><p class="sub">${vaultUnlocked()?'La copia cifrada está desbloqueada en este dispositivo.':'Prepara o desbloquea tu copia para trabajar sin conexión.'}</p><div class="settings-actions">${button(vaultUnlocked()?'Guardar copia actual':'Preparar / desbloquear','vault','',true)}${button('Ver sincronización','goto-sync')}</div><p class="caption">${lastSnapshotAt?'Última actualización: '+fmt(lastSnapshotAt):'La información se descargará al conectar con el servidor.'}</p></section><section class="panel"><h3>Conexión</h3><p class="sub">${online&&!manualOffline?'Servidor disponible. Puedes consultar y registrar trabajo.':'Estás trabajando sobre la copia local.'}</p><div class="settings-actions">${button(manualOffline?'Volver a conectar':'Trabajar sin conexión','toggle-offline','',true)}${button('Comprobar y sincronizar','sync')}</div><p class="caption">Usuarios, permisos, importación de archivos y tareas del servidor requieren conexión. El trabajo guardado queda protegido en este dispositivo.</p></section>${can('supervisor')?`<section class="panel"><h3>Reglas de la planta</h3><p class="sub">Generación preventiva y alertas de revisión y atraso.</p><div class="settings-actions">${user.role==='admin'?button('Configurar automatización','site-policy'):''}${button('Planificación preventiva','open-plans')}</div></section>`:''}<section class="panel"><h3>Sesión</h3><p class="sub">${esc(user.name)} · ${esc(labels[user.role])}</p><p class="caption">${esc(user.email)} · ${esc(currentSite()?.name)}</p><div class="settings-actions">${button('Volver a iniciar sesión','reauth')}${button('Cerrar sesión','logout')}</div></section></div>`;}
function reportsView(){return heading('Reportes de mantenimiento','Indicadores con período, definición y acceso a los registros.',button('Imprimir / PDF','print'))+`<div class="filter-row"><label>Activo<select id="report-asset"><option value="">Todos los activos</option>${optHtml(options(state.assets.map(a=>({...a,name:a.code+' · '+a.name}))),'')}</select></label><label>Tipo de equipo<select id="report-equipment-type"><option value="">Todos los equipos</option>${optHtml([...new Set(state.assets.map(a=>a.equipmentType||'Otro'))].sort(),'')}</select></label><label>Tipo de trabajo<select id="report-type"><option value="">Todos los tipos</option>${optHtml(['Correctiva','Preventiva','Inspección','Mejora'],'')}</select></label><label>Desde (UTC)<input type="date" id="report-from" value="${new Date(Date.now()-30*86400000).toISOString().slice(0,10)}"></label><label>Hasta (UTC)<input type="date" id="report-to" value="${new Date().toISOString().slice(0,10)}"></label>${button('Aplicar','load-reports','',true)}${button('Exportar CSV','export-report')}${can('supervisor')?button('Registrar horas operativas','exposure'):''}</div><div id="report-data" aria-live="polite">Cargando indicadores…</div>`;}
// Estado de planta: machine board by line and ranking of open stops (read only, offline-safe).
let plantFilter='';
const elapsed=hours=>hours<1?`${Math.max(1,Math.round(hours*60))} min`:hours<24?`${Math.floor(hours)} h ${Math.round(hours%1*60)} min`:`${Math.floor(hours/24)} d ${Math.floor(hours%24)} h`;
const plantTone={'Detenida':'stopped','Atención':'attention','Operativa':'running'};
function plantView(){
 const p=plantStatus(state,site,Date.now()),lineName=id=>id?name('assets',id):'Sin línea asignada';
 const counters=[['Detenida','Detenidas','Parada no planificada abierta'],['Atención','En atención','Requiere seguimiento'],['Operativa','Operativas','Sin pendientes críticos']].map(([key,label,note])=>`<button type="button" class="stat plant-counter plant-counter--${plantTone[key]}" data-do="plant-filter" data-id="${key}" aria-pressed="${plantFilter===key}"><span class="stat-label">${esc(label)}</span><span class="stat-value">${p.counts[key]}</span><span class="small">${esc(note)}</span></button>`).join('');
 const ranking=p.ranking.map((r,i)=>`<li class="plant-rank"><span class="plant-rank-position" aria-hidden="true">${i+1}</span><div class="plant-rank-body"><div class="plant-rank-title">${link(r.code,'asset',r.assetId)}<strong>${esc(r.name)}</strong>${r.planned?badge('Planificada'):''}</div><p>${esc(r.reason)}</p><span class="small muted">${esc(lineName(r.lineId))}</span>${r.orders.map(o=>`<div class="plant-rank-order">${link(o.code,'order',o.id)}${badge(o.status)}${o.blocker?`<span class="small">${esc(o.blocker)}</span>`:''}</div>`).join('')}</div><div class="plant-rank-time"><strong data-since="${esc(r.startedAt)}">${elapsed(r.hours)}</strong><span class="small muted">desde ${esc(fmt(r.startedAt))}</span></div></li>`).join('');
 const machines=new Map(p.machines.map(m=>[m.id,m]));
 const board=p.lines.map(l=>{const list=l.machineIds.map(id=>machines.get(id)).filter(m=>!plantFilter||m.status===plantFilter);if(!list.length)return '';
  return `<section class="plant-line" aria-label="${esc(l.name)}"><div class="row between plant-line-heading"><h3>${l.code?`<span class="asset-code">${esc(l.code)}</span> `:''}${esc(l.name)}</h3><span class="small muted">${[['Detenida','detenida','detenidas'],['Atención','en atención','en atención'],['Operativa','operativa','operativas']].filter(([k])=>l.counts[k]).map(([k,one,many])=>`${l.counts[k]} ${l.counts[k]===1?one:many}`).join(' · ')}</span></div><div class="plant-grid">${list.map(m=>`<button type="button" class="plant-tile plant-tile--${plantTone[m.status]}" data-do="asset" data-id="${esc(m.id)}"><span class="asset-code">${esc(m.code)}</span><strong>${esc(m.name)}</strong>${badge(m.status)}<span class="small">${esc(m.reasons[0]?.text||m.location||'')}</span></button>`).join('')}</div></section>`;}).join('');
 return heading('Estado de planta','Condición actual de cada equipo y detenciones abiertas.')
  +`<div class="stats plant-counters">${counters}</div>`
  +`<section class="panel plant-ranking"><div class="row between"><h3>Equipos detenidos por más tiempo</h3><span class="small muted">${p.ranking.length} ${p.ranking.length===1?'detención abierta':'detenciones abiertas'}</span></div>${ranking?`<ol class="plant-rank-list">${ranking}</ol>`:empty('No hay equipos detenidos','Todas las detenciones registradas están cerradas.')}</section>`
  +`<div class="plant-board"><div class="row between section-heading"><h2>Equipos por línea</h2>${plantFilter?button('Ver todos','plant-filter','')+'':''}</div>${board||empty('No hay equipos en este estado')}</div>`;
}
setInterval(()=>{if(page!=='plant')return;app.querySelectorAll('[data-since]').forEach(el=>{el.textContent=elapsed((Date.now()-Date.parse(el.dataset.since))/3600000);});},60000);
let lastReport;
function reliabilityTable(r){return `<hr class="divider"><h3 class="panel-heading">Confiabilidad y restauración</h3>${table(['Activo','Horas operativas verificadas','MTBF (h)','Restauración media (h)'],r.assets.map(a=>`<tr><td class="asset-code">${esc(a.code)}</td><td>${a.runtimeHours===null?'Cobertura incompleta':n(a.runtimeHours)}</td><td>${a.mtbfHours===null?'Datos insuficientes':n(a.mtbfHours)}</td><td>${a.meanRestorationHours===null?'Sin retornos en período':n(a.meanRestorationHours)}</td></tr>`))}`;}
async function loadReports(){const target=app.querySelector('#report-data');if(!target)return;try{const from=app.querySelector('#report-from').value,to=app.querySelector('#report-to').value;const assetId=app.querySelector('#report-asset').value,workType=app.querySelector('#report-type').value,equipmentType=app.querySelector('#report-equipment-type').value;const r=online&&!manualOffline?await api(`/api/reports?site=${encodeURIComponent(site)}&from=${from}&to=${to}&assetId=${encodeURIComponent(assetId)}&workType=${encodeURIComponent(workType)}&equipmentType=${encodeURIComponent(equipmentType)}`):localReports(state,site,from,to,{assetId,workType,equipmentType});lastReport=r;const c=currentSite()?.currency||'CLP';target.innerHTML=`${!online||manualOffline?'<div class="banner warn">Informe de la copia local. Incluye trabajo pendiente de sincronizar; la información puede haber cambiado en el servidor.</div>':''}<div class="stats">${stat('Órdenes abiertas',r.open,'Situación actual')}${stat('Órdenes vencidas',r.overdue,'Situación actual')}${stat('Horas de trabajo',n(r.laborHours),'Entradas de técnicos en período')}${stat('Preventivos a tiempo',r.preventiveDue?Math.round(r.preventiveOnTime/r.preventiveDue*100)+'%':'—',`${r.preventiveOnTime} / ${r.preventiveDue} vencimientos`)}</div><div class="two-col"><section class="panel"><h3 class="panel-heading">Costos registrados</h3><p class="sub">Mano de obra: <strong>${money(r.laborCost,c)}</strong></p>${Object.entries(r.partsByCurrency).map(([currency,v])=>`<p class="sub">Repuestos (${esc(currency)}): <strong>${money(v,currency)}</strong></p>`).join('')}${Object.entries(r.expensesByCurrency).map(([currency,v])=>`<p class="sub">Servicios / otros (${esc(currency)}): <strong>${money(v,currency)}</strong></p>`).join('')}<p class="caption">${esc(r.definitions.costs)}</p>${r.unknownLaborCostEntries?`<p class="caption">${r.unknownLaborCostEntries} intervenciones sin tarifa histórica; costo desconocido.</p>`:''}</section><section class="panel"><h3 class="panel-heading">Órdenes finalizadas en el período</h3><p class="sub">Finalizadas: <strong>${r.closed}</strong> · A tiempo: <strong>${r.onTime}</strong></p><p class="caption">${esc(r.definitions.labor)}</p><p class="caption">${esc(r.definitions.downtime)}</p></section></div><hr class="divider"><h3 class="panel-heading">Detenciones por activo</h3>${table(['Activo','Planificadas (h)','No planificadas (h)','Fallas iniciadas',''],r.assets.map(a=>`<tr><td><span class="asset-code">${esc(a.code)}</span> · ${esc(a.name)}</td><td>${n(a.plannedHours)}</td><td>${n(a.unplannedHours)}</td><td>${a.failures}</td><td>${link('Ver registros','asset',a.id)}</td></tr>`))}${reliabilityTable(r)}<p class="caption">${esc(r.definitions.reliability)}</p><p class="caption">${esc(r.definitions.period)}</p>`;}catch(error){target.innerHTML=`<div class="banner warn">${esc(error.message)}</div>`;}}
function resourcesView(){return heading('Recursos y seguimiento','Herramientas, contratistas, calibraciones y garantías.',can('supervisor')?button('Registrar recurso','new-resource','',true,'plus'):'')+table(['Recurso','Categoría','Referencia / activo','Responsable','Fecha','Estado',''],state.resources.map(r=>`<tr><td><strong>${esc(r.name)}</strong><div class="sub">${esc(r.note)}</div></td><td>${esc(({tool:'Herramienta',contractor:'Contratista',calibration:'Calibración',warranty:'Garantía'})[r.category])}</td><td>${esc(r.reference)}<div class="sub">${esc(name('assets',r.assetId))}</div></td><td>${esc(name('users',r.holderId))}</td><td>${fmt(r.dueAt,false)}</td><td>${badge(r.status)}</td><td>${can('supervisor')?button('Actualizar','resource-update',r.id):''}</td></tr>`));}
function noticesView(){const derived=state.orders.filter(due).map(o=>({title:`Orden vencida: ${o.code}`,body:o.title,orderId:o.id}));return heading('Alertas','Revisa las novedades y confirma su lectura.')+`<div class="stack">${[...state.notices,...derived].map(x=>`<article class="panel"><div class="row between"><h3>${esc(x.title)}</h3>${x.id?x.ackBy.includes(user.id)?badge('Leída'):button('Marcar leída','ack',x.id):badge('Atención')}</div><p class="sub">${esc(x.body)}</p>${x.orderId&&state.orders.some(o=>o.id===x.orderId)?link('Abrir orden','order',x.orderId):''}</article>`).join('')||empty('No hay alertas')}</div>`;}
function syncView(){return heading('Sincronización y copia local','Los registros se eliminan de la cola solo después de la confirmación del servidor.',button('Sincronizar ahora','sync','',true,'cloud'))+`<div class="banner ${online&&!manualOffline?'':'warn'}">${online&&!manualOffline?'Conectado':'Sin conexión'} · ${queue.length} pendientes · ${vaultUnlocked()?'Copia cifrada desbloqueada':'Copia cifrada bloqueada'}</div><div class="row">${button(vaultUnlocked()?'Guardar copia actual':'Preparar / desbloquear copia','vault')}${button('Exportar pendientes cifrados','export-pending')+button('Recuperar archivo cifrado','import-pending')}${button('Volver a iniciar sesión','reauth')}</div><hr class="divider">${table(['Registro','Fecha','Estado','Detalle',''],queue.map(q=>`<tr><td>${esc(q.type)}</td><td>${fmt(q.occurredAt)}</td><td>${badge(q.status==='conflict'?'Requiere revisión':q.status==='confirmed'?'Confirmado · actualizar copia':'Pendiente')}</td><td>${esc(q.lastError||q.operationId)}</td><td>${q.status==='conflict'?button('Revisar','review-local',q.operationId):''}</td></tr>`))}<hr class="divider"><h3 class="panel-heading">Conflictos registrados en el servidor</h3>${table(['Operación','Usuario','Estado',''],state.conflicts.map(c=>`<tr><td>${esc(c.action.type)}<div class="sub">${esc(c.error)}</div></td><td>${esc(name('users',c.userId))}</td><td>${badge(c.status)}</td><td>${button('Revisar','server-conflict',c.id)}</td></tr>`))}<p class="caption">La copia incluye datos visibles para tu usuario y archivos que hayas adjuntado mientras trabajabas sin conexión. No se descargan automáticamente todos los archivos del servidor. La aplicación debe haberse abierto en este dispositivo antes de trabajar sin red.</p>`;}
function adminView(){return heading('Administración','Accesos, plantas, migración, trazabilidad e integración.',button('Nuevo usuario','new-user','',true,'plus'))+table(['Usuario','Rol','Plantas','Estado',''],state.users.map(u=>`<tr><td>${esc(u.name)}<div class="sub">${esc(u.email)}</div></td><td>${esc(labels[u.role])}</td><td>${u.siteIds.length}</td><td>${badge(u.active?'Activo':'Desactivado')}</td><td>${button('Editar','edit-user',u.id)}</td></tr>`))+`<hr class="divider"><div class="row">${button('Nueva planta','new-site')+button('Automatización','site-policy')+button('Estado del sistema','system-health')}${button('Importar Excel / CSV','import')}${button('Exportar datos de planta','export-site')}${button('Ver auditoría','audit')}</div><hr class="divider"><h3 class="panel-heading">Lotes de importación</h3>${table(['Archivo','Destino','Estado','Filas / creadas',''],state.imports.map(i=>`<tr><td>${esc(i.source)}</td><td>${esc(i.kind)}</td><td>${badge(i.status)}</td><td>${i.rows.length} / ${i.createdIds.length}</td><td>${button('Revisar','import-detail',i.id)}</td></tr>`))}<hr class="divider"><h3 class="panel-heading">Integración de eventos</h3><div id="integration-state" class="small muted">Cargando…</div><p class="caption">La API REST y la cola de eventos están disponibles. ERP, BI, correo, SSO y sensores externos requieren conexión y configuración del sistema correspondiente; no se simula una integración activa.</p>`;}
async function loadIntegrations(){const target=app.querySelector('#integration-state');if(!target)return;if(!online||manualOffline){target.innerHTML='<div class="banner">La comprobación de integraciones estará disponible al conectar. Los usuarios y permisos se muestran desde la última copia descargada.</div>';return;}try{const result=await api('/api/integrations?site='+site);target.innerHTML=`${badge(result.configured?'Webhook configurado':'Sin webhook externo')}<p class="sub">${result.events.filter(e=>e.delivered_at).length} entregados · ${result.events.filter(e=>!e.delivered_at).length} en cola</p>${table(['Evento','Intentos','Último error'],result.events.filter(e=>e.last_error).slice(0,5).map(e=>`<tr><td>${esc(e.id)}</td><td>${e.attempts}</td><td>${esc(e.last_error)}</td></tr>`))}`;}catch(error){target.textContent=error.message;}}

function openDialog(title,content,subtitle='',wide=false){const titleText=/^[\w-]+ · /.test(title)?`<span class="code">${esc(title.split(' · ')[0])}</span> · ${esc(title.slice(title.indexOf(' · ')+3))}`:esc(title);modal.className=wide?'dialog wide-dialog':'dialog';modal.innerHTML=`<header class="dialog-head"><div><h2 id="modal-title">${titleText}</h2>${subtitle?`<p class="sub">${esc(subtitle)}</p>`:''}</div><button class="ghost" type="button" data-do="close" aria-label="Cerrar">${icon('close')}</button></header><div class="dialog-body">${content}</div>`;if(!modal.open)modal.showModal();}
const options=(list,label='name')=>list.map(x=>({value:x.id,label:x[label]}));
const optHtml=(list,value)=>list.map(o=>{const v=typeof o==='string'?o:o.value,l=typeof o==='string'?o:o.label;return `<option value="${esc(v)}" ${(Array.isArray(value)?value.map(String).includes(String(v)):String(v)===String(value))?'selected':''}>${esc(l)}</option>`;}).join('');
const assetField=(value)=>({name:'assetId',label:'Activo',type:'select',required:true,value,options:options(state.assets.filter(a=>a.status!=='Retirado').map(a=>({...a,name:`${a.code} · ${a.name}`})))});
const orderField=()=>({name:'orderId',label:'Orden de trabajo',type:'select',required:true,options:options(state.orders.filter(o=>!closed(o)).map(o=>({...o,name:`${o.code} · ${o.title}`})))});
// Team picker: one row per technician with workload, availability and a lead choice.
function teamField(f){
 const ids=f.value||[],lead=ids.includes(f.lead)?f.lead:ids[0];
 return `<fieldset class="field wide team-field"><legend>${esc(f.label)}${f.required?' *':''}</legend><p class="small muted">Marca a los técnicos del equipo y elige al responsable principal.</p><div class="team-list">${f.options.map(o=>{const on=ids.includes(o.id),blocked=!o.available&&!on;
  return `<div class="team-row ${blocked?'is-disabled':''}"><label class="team-member"><input type="checkbox" name="${esc(f.name)}" value="${esc(o.id)}" ${on?'checked':''} ${blocked?'disabled':''}><span class="team-person"><strong>${esc(o.name)}</strong><span class="small muted">${esc([o.specialty,o.shift&&'Turno '+o.shift.toLowerCase()].filter(Boolean).join(' · '))}</span><span class="small muted">${o.count?`${o.count} ${o.count===1?'orden abierta':'órdenes abiertas'} · ${n(o.hours)} h`:'Sin órdenes abiertas'}</span></span></label>${badge(o.available?'Disponible':'No disponible')}<label class="team-lead"><input type="radio" name="leadId" value="${esc(o.id)}" ${on&&o.id===lead?'checked':''} ${on?'':'disabled'}><span>Responsable</span></label></div>`;}).join('')}</div></fieldset>`;
}
const teamValue=(form,fieldName)=>[...form.querySelectorAll(`input[type="checkbox"][name="${fieldName}"]:checked`)].map(i=>i.value);
function wireTeamField(form){
 form.addEventListener('change',e=>{if(e.target.type!=='checkbox'||!e.target.closest('.team-row'))return;
  form.querySelectorAll('.team-row').forEach(row=>{const box=row.querySelector('input[type="checkbox"]'),radio=row.querySelector('input[type="radio"]');radio.disabled=!box.checked;if(!box.checked)radio.checked=false;});
  if(!form.querySelector('.team-row input[type="radio"]:checked'))form.querySelector('.team-row input[type="radio"]:not(:disabled)')?.click();});
}
const assignmentLog=o=>(o.assignmentHistory||[]).length?`<section class="assignment-log"><h3 class="panel-heading">Historial de asignación</h3><ol class="assignment-list">${[...o.assignmentHistory].reverse().map(h=>{const people=list=>list.map(id=>name('users',id)).join(', ');
 return `<li><div class="row between"><strong>${esc(fmt(h.at))}</strong><span class="small muted">${esc(name('users',h.by))}</span></div><p>Equipo: ${esc(h.technicianIds.map(id=>name('users',id)+(id===h.leadId?' (responsable)':'')).join(', '))}</p>${h.added.length?`<p class="small">Se agrega: ${esc(people(h.added))}</p>`:''}${h.removed.length?`<p class="small">Se quita: ${esc(people(h.removed))}</p>`:''}<p class="small muted">Motivo: ${esc(h.reason)}</p></li>`;}).join('')}</ol></section>`:'';
const responsibles=o=>o.technicianIds.length?[o.leadId,...o.technicianIds.filter(id=>id!==o.leadId)].filter(id=>o.technicianIds.includes(id)).map((id,i)=>name('users',id)+(i?'':' (responsable principal)')).join(', '):'Sin asignar';
// Spare-part requests: technicians ask, supervision decides, the warehouse delivers.
let partRequestFilter=null;
const delivered=r=>Math.max(0,state.movements.filter(m=>m.orderId===r.orderId&&m.partId===r.partId).reduce((t,m)=>t+(m.type==='issue'?m.quantity:m.type==='return'?-m.quantity:0),0));
function partRequestList(list,showOrder=true){
 return list.length?`<div class="request-list">${[...list].reverse().map(r=>{const part=state.parts.find(x=>x.id===r.partId),got=delivered(r),done=r.status==='Aprobada'&&got>=r.quantity;
  return `<article class="request-card"><div class="row between"><span><span class="code">${esc(r.code)}</span>${showOrder?` · ${link(name('orders',r.orderId,'code'),'order',r.orderId)} · <span class="asset-code">${esc(name('assets',r.assetId,'code'))}</span>`:''}</span><span class="row">${badge(done?'Entregada':r.status)}${r.needsPurchase&&r.status==='Aprobada'&&!done?badge('Por comprar'):''}</span></div>
  <p><strong>${esc(n(r.quantity))} ${esc(r.unit||part?.unit||'')} · <span class="code">${esc(part?.code||'')}</span> ${esc(part?.name||'Repuesto')}</strong></p>${r.note?`<p class="small">${esc(r.note)}</p>`:''}
  <p class="small muted">Solicita ${esc(name('users',r.requesterId))} · ${esc(fmt(r.occurredAt||r.createdAt))}${r.status==='Aprobada'?` · Entregado ${n(Math.min(got,r.quantity))} / ${n(r.quantity)}`:''}</p>
  ${r.decision?`<p class="small">${esc(r.status==='Rechazada'?'Rechazada':r.status==='Cancelada'?'Cancelada':'Aprobada')} por ${esc(name('users',r.decision.by))} · ${esc(fmt(r.decision.at))}${r.decision.note?' — '+esc(r.decision.note):''}</p>`:''}
  ${r.status==='Pendiente'?`<div class="row">${can('supervisor')?button('Aprobar','approve-part-request',r.id,true)+button('Rechazar','reject-part-request',r.id):''}${r.requesterId===user.id||can('supervisor')?button('Cancelar solicitud','cancel-part-request',r.id):''}</div>`:''}</article>`;}).join('')}</div>`:'';
}
function partRequestsView(){
 const all=state.partRequests||[];if(partRequestFilter===null)partRequestFilter=can('supervisor')?'Pendiente':'';
 const tabs=[['Pendiente','Pendientes'],['Aprobada','Aprobadas'],['Rechazada','Rechazadas'],['','Todas']].filter(([k])=>user.role!=='warehouse'||k===''||k==='Aprobada');
 const shown=all.filter(r=>!partRequestFilter||r.status===partRequestFilter);
 return heading(user.role==='technician'?'Mis solicitudes de repuesto':'Solicitudes de repuesto',user.role==='warehouse'?'Repuestos aprobados para preparar, entregar o comprar.':user.role==='technician'?'Repuestos pedidos para tus órdenes. Solicita desde la pestaña Repuestos de cada orden.':'Aprueba o rechaza los repuestos que piden los técnicos.')+
 `<div class="tabs" role="group" aria-label="Filtrar solicitudes">${tabs.map(([k,label])=>`<button type="button" class="tab ${k===partRequestFilter?'active':''}" data-do="part-request-filter" data-id="${k}">${label} <span class="small">${all.filter(r=>!k||r.status===k).length}</span></button>`).join('')}</div>`+
 (partRequestList(shown)||empty(partRequestFilter==='Pendiente'?'No hay solicitudes pendientes':'Sin solicitudes'));
}
function partRequestForm(orderId){
 const o=state.orders.find(x=>x.id===orderId);
 const parts=[...state.parts].sort((a,b)=>a.code.localeCompare(b.code)).map(x=>{const reserved=state.reservations.filter(r=>r.partId===x.id&&r.status==='Activa').reduce((t,r)=>t+r.quantity,0);return {value:x.id,label:`${x.code} · ${x.name} — disponible ${n(Math.max(0,x.stock-reserved))} ${x.unit}`};});
 form('Solicitar repuesto · '+o.code,[{name:'partId',label:'Repuesto',type:'select',required:true,wide:true,options:parts},{name:'quantity',label:'Cantidad',type:'number',required:true,min:0.0001,step:'any',value:1},{name:'note',label:'Para qué se necesita',type:'textarea',wide:true}],p=>act('partRequest.create',{...p,quantity:Number(p.quantity),orderId}),'Enviar solicitud','Supervisión revisará la solicitud. Si se aprueba, bodega reserva el repuesto para esta orden.',()=>orderDetail(orderId,'parts'));
}
function partRequestDecision(id,decision){
 const r=state.partRequests.find(x=>x.id===id),part=state.parts.find(x=>x.id===r.partId),reserved=state.reservations.filter(x=>x.partId===part.id&&x.status==='Activa').reduce((t,x)=>t+x.quantity,0),free=part.stock-reserved;
 const back=()=>page==='partrequests'?renderPage():orderDetail(r.orderId,'parts');
 if(decision==='approve')form('Aprobar '+r.code,[{name:'note',label:'Comentario (opcional)',type:'textarea',wide:true}],p=>act('partRequest.decide',{id,decision,note:p.note},r),'Aprobar',free>=r.quantity?`Se reservarán ${n(r.quantity)} ${part.unit} de ${part.code} para ${name('orders',r.orderId,'code')} (disponible: ${n(free)}).`:`Stock insuficiente (disponible: ${n(Math.max(0,free))} ${part.unit}). Se aprobará como por comprar y se avisará a bodega.`,back);
 else form('Rechazar '+r.code,[{name:'note',label:'Motivo del rechazo',type:'textarea',required:true,wide:true}],p=>act('partRequest.decide',{id,decision,note:p.note},r),'Rechazar','',back);
}
function form(title,fields,onSubmit,submit='Guardar',note='',after=null){
 const draftKey=site+'|'+title+'|'+activeContext;const canDraft=vaultUnlocked()&&journal&&!fields.some(f=>f.type==='password');
 if(canDraft&&journal.drafts[draftKey])fields=fields.map(f=>({...f,value:journal.drafts[draftKey][f.name]??f.value,...(f.type==='team'?{lead:journal.drafts[draftKey].leadId??f.lead}:{})}));
 const markup=fields.map(f=>{const attrs=`name="${f.name}" ${f.required?'required':''} ${f.min!==undefined?`min="${f.min}"`:''} ${f.step?`step="${f.step}"`:''} ${f.minlength?`minlength="${f.minlength}"`:''}`;const label=`<span>${esc(f.label)}${f.required?' *':''}</span>`;if(f.type==='team')return teamField(f);if(f.type==='checkbox')return `<label class="check field ${f.wide?'wide':''}"><input type="checkbox" ${attrs} ${f.value?'checked':''}>${label}</label>`;return `<label class="field ${f.wide?'wide':''}">${label}${f.type==='select'?`<select ${attrs} ${f.multiple?'multiple':''}>${!f.required?'<option value="">—</option>':''}${optHtml(f.options||[],f.value)}</select>`:f.type==='textarea'?`<textarea ${attrs} placeholder="${esc(f.placeholder||'')}">${esc(f.value||'')}</textarea>`:`<input ${attrs} type="${f.type||'text'}" value="${esc(f.value??'')}" placeholder="${esc(f.placeholder||'')}">`}${f.help?`<span class="small muted">${esc(f.help)}</span>`:''}</label>`;}).join('');
 openDialog(title,`${note?`<p class="banner">${esc(note)}</p>`:''}<form id="entity-form"><div class="form-grid">${markup}</div><div class="form-error" role="alert"></div>${canDraft?'<p class="draft-state caption" role="status">Borrador protegido en este dispositivo</p>':''}<div class="form-actions">${button('Cancelar','close')}<button type="submit" class="primary">${esc(submit)}</button></div></form>`);
 if(fields.some(f=>f.type==='team'))wireTeamField(modal.querySelector('#entity-form'));
 if(canDraft)modal.querySelector('#entity-form').addEventListener('input',async event=>{
  const el=event.currentTarget,values=Object.fromEntries(new FormData(el));fields.forEach(f=>{if(f.type==='team')values[f.name]=teamValue(el,f.name);if(f.type==='checkbox')values[f.name]=el.elements[f.name].checked;if(f.multiple)values[f.name]=[...el.elements[f.name].selectedOptions].map(o=>o.value);});
  journal.drafts[draftKey]=values;try{await journal.persist();const status=el.querySelector('.draft-state');if(status)status.textContent='Borrador guardado en este dispositivo';}catch(error){el.querySelector('.form-error').textContent='No se pudo proteger el borrador: '+error.message;}
 });
 modal.querySelector('#entity-form').addEventListener('submit',async e=>{e.preventDefault();const el=e.currentTarget,submitButton=el.querySelector('[type=submit]');submitButton.disabled=true;const data=Object.fromEntries(new FormData(el));fields.forEach(f=>{if(f.type==='team')data[f.name]=teamValue(el,f.name);if(f.type==='checkbox')data[f.name]=el.elements[f.name].checked;if(f.multiple)data[f.name]=[...el.elements[f.name].selectedOptions].map(o=>o.value);if(f.type==='datetime-local'&&data[f.name])data[f.name]=new Date(data[f.name]).toISOString();});try{await onSubmit(data);if(canDraft){delete journal.drafts[draftKey];await journal.persist();}modal.close();shell();toast(queue.length?'Guardado en este dispositivo · revisa la sincronización':'Registro guardado');after?.();}catch(error){el.querySelector('.form-error').textContent=error.message;if(error.status===409)await refresh().catch(()=>{});}finally{submitButton.disabled=false;}});
}
const dt=value=>{const d=value?new Date(value):new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
function orderForm(defaultType='Correctiva'){form('Crear orden de trabajo',[assetField(),{name:'title',label:'Trabajo requerido',required:true,wide:true},{name:'type',label:'Tipo',type:'select',options:['Correctiva','Preventiva','Inspección','Mejora'],value:defaultType,required:true},{name:'impact',label:'Impacto observado',type:'select',options:['Sin detención','Producción reducida','Producción detenida','Seguridad']},{name:'urgency',label:'Urgencia',type:'select',options:['Normal','Hoy','Inmediata','Planificada']},{name:'priority',label:'Prioridad',type:'select',options:[{value:'auto',label:'Automática según impacto'},'Media','Alta','Baja'],value:'auto'},{name:'priorityReason',label:'Motivo si reemplazas la prioridad sugerida'},{name:'dueAt',label:'Vencimiento',type:'datetime-local',required:true,value:dt(Date.now()+86400000)},{name:'plannedAt',label:'Inicio previsto',type:'datetime-local',value:dt()},{name:'estimatedHours',label:'Horas estimadas',type:'number',value:1,min:0,step:'0.25',required:true},{name:'templateId',label:'Procedimiento',type:'select',options:options(state.templates)},{name:'clearanceRequired',label:'Requiere autorización de trabajo',type:'checkbox'},{name:'hazard',label:'Riesgos / condiciones previas',type:'textarea',wide:true}],p=>act('order.create',p));}
function requestForm(assetId){form('Reportar falla',[assetField(typeof assetId==='string'?assetId:undefined),{name:'condition',label:'Condición observada',type:'select',options:['Operando con anomalía','Equipo detenido','Riesgo que requiere atención'],required:true},{name:'description',label:'¿Qué ocurre?',type:'textarea',wide:true,required:true}],p=>act('request.create',p),'Enviar aviso','El usuario y la fecha se registran automáticamente.');}
function assetForm(a){const fields=[{name:'code',label:'Código único',required:true,value:a?.code},{name:'name',label:'Nombre',required:true,value:a?.name},{name:'location',label:'Ubicación',required:true,value:a?.location},{name:'equipmentType',label:'Tipo de equipo',required:true,value:a?.equipmentType||'Otro',help:'Por ejemplo: bomba, motor, transportador o compresor.'},{name:'parentId',label:'Equipo / línea superior',type:'select',options:options(state.assets.filter(x=>x.id!==a?.id)),value:a?.parentId},{name:'criticality',label:'Criticidad',type:'select',options:['Media','Alta','Baja'],value:a?.criticality},{name:'brand',label:'Marca',value:a?.brand},{name:'model',label:'Modelo',value:a?.model},{name:'serial',label:'Número de serie',value:a?.serial},{name:'operatingSchedule',label:'Calendario de operación',value:a?.operatingSchedule},{name:'unit',label:'Unidad de medidor',value:a?.unit||'h'}];form(a?'Editar activo':'Registrar activo',a?fields.filter(f=>!['code','unit'].includes(f.name)):fields,p=>act(a?'asset.update':'asset.create',{...p,...(a?{id:a.id}:{})},a));}
function triage(id){const r=state.requests.find(x=>x.id===id);form('Revisar '+r.code,[{name:'decision',label:'Decisión',type:'select',required:true,options:[{value:'accept',label:'Aceptar y crear orden'},{value:'link',label:'Vincular a orden existente'},{value:'reject',label:'Rechazar con motivo'}]},{name:'orderId',label:'Orden existente del mismo activo',type:'select',options:options(state.orders.filter(o=>o.assetId===r.assetId&&!closed(o)).map(o=>({...o,name:o.code+' · '+o.title})))},{name:'title',label:'Título de nueva orden',value:r.description},{name:'priority',label:'Prioridad',type:'select',options:[{value:'auto',label:'Automática según impacto'},'Media','Alta','Baja'],value:'auto'},{name:'reason',label:'Motivo / observaciones',type:'textarea',wide:true}],p=>act('request.triage',{...p,id},r),'Confirmar',r.description);}
function orderDetail(id,tab='overview'){
 selectedOrder=id;detailTab=tab;const o=state.orders.find(x=>x.id===id);if(!o){toast('Orden no disponible para este usuario');return;}const asset=state.assets.find(a=>a.id===o.assetId);const writable=can('supervisor')||user.role==='technician'&&o.technicianIds.includes(user.id);const tabs=[['overview','Resumen'],['tasks','Tareas'],['work','Intervenciones'],['parts','Repuestos'],['handover','Turnos'],['files','Evidencias'],['history','Historial']];
 let content='';
 if(tab==='overview')content=`<div class="row">${badge(o.status)}${priority(o.priority)}${due(o)?badge('Vencida'):''}</div><div class="detail-grid">${[['Activo',asset?`${asset.code} · ${asset.name}`:'—'],['Ubicación',asset?.location],['Tipo / origen',`${o.type} · ${o.source}`],['Responsables',responsibles(o)],['Inicio previsto',fmt(o.plannedAt)],['Vencimiento',fmt(o.dueAt)]].map(([label,value])=>`<div><span class="small muted">${esc(label)}</span><div class="detail-value">${label==='Activo'&&asset?`<span class="asset-code">${esc(asset.code)}</span> · ${esc(asset.name)}`:esc(value)}</div></div>`).join('')}</div><hr class="divider"><div class="row">${can('supervisor')&&!closed(o)?button('Asignar / reasignar','assign',id)+button('Planificar / priorizar','edit-order',id):''}${writable&&!(user.role==='technician'&&o.status==='Asignada')?button('Cambiar estado','transition',id):''}${can('supervisor')&&!closed(o)?button('Autorizar trabajo','clearance',id):''}${writable&&o.status==='En prueba'?button('Registrar prueba','test',id):''}${can('supervisor')?button('Agregar costo','expense',id):''}</div>${o.clearanceRequired?`<div class="banner ${o.clearance?'':'warn'}">Autorización requerida · ${o.clearance?`Referencia ${esc(o.clearance.reference)} · ${esc(o.clearance.note)}`:'Pendiente antes de iniciar'}</div>`:''}${o.acceptance?`<p class="sub">Prueba: ${badge(o.acceptance.passed?'Pass':'Fail')} ${esc(o.acceptance.note)} · ${fmt(o.acceptance.at)}</p>`:''}<p class="caption">Finalizar la orden conserva el historial. El retorno del equipo a servicio se registra por separado en la ficha del activo.</p>`;
 if(tab==='overview'&&user.role==='technician'&&writable){
  if(o.status==='Asignada')content+=`<div class="action-bar">${button('Iniciar','transition',id,true,'play')}</div>`;
  if(o.status==='En proceso')content+=`<div class="action-bar">${button('Registrar intervención','intervention',id,true,'plus')}</div>`;
 }
 if(tab==='tasks')content=`<p class="sub">${esc(name('templates',o.templateId))} ${o.templateVersion?'· versión '+o.templateVersion:''}</p><hr class="divider">${o.tasks.map(t=>{const c=o.checks.find(c=>c.taskId===t.id);return `<section class="panel"><div class="row between"><h3>${esc(t.label)}</h3>${c?badge(c.result):badge('Pendiente')}</div>${t.type==='reading'?`<p class="sub">${esc(t.unit)} · Rango ${t.min??'—'} a ${t.max??'—'}</p>`:''}${c?`<p class="sub">${esc(c.value??'')} ${esc(c.note)} · ${fmt(c.at)}</p>`:''}${writable&&!closed(o)?button('Registrar resultado','check',t.id):''}${c?.followUpId?`<p class="sub">Seguimiento: ${esc(name('orders',c.followUpId,'code'))}</p>`:''}</section>`;}).join('<br>')||empty('Esta orden no tiene lista de tareas','Selecciona un procedimiento al crear la orden.')}`;
 if(tab==='work')content=`${state.interventions.filter(i=>i.orderId===id).map(i=>`<article class="timeline-item"><h3>${esc(i.diagnosis)}</h3><p>${esc(i.activity)}</p><p class="sub">${esc(i.failureCode)} · ${esc(i.cause||'Causa sin determinar')} ${i.causeConfirmed?'(confirmada)':'(probable)'}</p><p class="small muted">${esc(name('users',i.authorId))} · ${n(i.hours)} h · ${fmt(i.endedAt)}</p>${can('supervisor')?button('Corregir horas','correct-time',i.id):''}</article>`).join('')||empty('Sin intervenciones registradas')}${writable&&!closed(o)?`<div class="action-bar">${button('Registrar intervención','intervention',id,true,'plus')}</div>`:''}`;
 if(tab==='parts')content=`<div class="row between"><h3 class="panel-heading">Solicitudes de repuesto</h3>${!closed(o)&&(can('supervisor')||user.role==='technician'&&o.technicianIds.includes(user.id))?button('Solicitar repuesto','part-request',id,true,'plus'):''}</div>${partRequestList((state.partRequests||[]).filter(r=>r.orderId===id),false)||empty('Sin solicitudes de repuesto')}<hr class="divider"><h3 class="panel-heading">Movimientos de bodega</h3>`+table(['Repuesto','Movimiento','Cantidad','Costo histórico'],state.movements.filter(m=>m.orderId===id).map(m=>`<tr><td>${esc(name('parts',m.partId))}</td><td>${esc(m.type)}</td><td>${n(m.quantity)}</td><td>${m.costSnapshot===undefined?'Restringido':money(m.quantity*m.costSnapshot,m.currency)}</td></tr>`))+`<p class="caption">Las entregas y devoluciones se registran desde Bodega y repuestos.</p>`;
 if(tab==='handover')content=`${writable&&!closed(o)?button('Entregar turno','handover',id,true):''}<hr class="divider">${[...o.handover].reverse().map(h=>`<article class="panel"><h3>${esc(name('users',h.by))} → ${esc(name('users',h.nextUserId))}</h3><p class="sub">${fmt(h.at)}</p><p class="sub">Estado: ${esc(h.condition)}</p><p class="sub">Pendiente: ${esc(h.pending)}</p><p class="sub">Precauciones: ${esc(h.precautions||'Sin observaciones')}</p>${h.ackAt?badge('Recibida'):h.nextUserId===user.id?button('Confirmar recepción','handover-ack',h.id):badge('Pendiente de recepción')}</article>`).join('<br>')||empty('Sin entregas de turno')}`;
 if(tab==='files')content=`${writable&&!closed(o)?button('Adjuntar foto / documento','attach',id,true):''}<hr class="divider">${table(['Archivo','Usuario','Fecha',''],state.documents.filter(d=>d.orderId===id).map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(name('users',d.authorId))}</td><td>${fmt(d.occurredAt)}</td><td>${documentActions(d)}</td></tr>`))}`;
 if(tab==='history')content=`${assignmentLog(o)}<div id="order-audit" class="small muted">Cargando eventos…</div>`;
 openDialog(`${o.code} · ${o.title}`,`<div class="tabs">${tabs.map(([key,label])=>`<button type="button" class="tab ${key===tab?'active':''}" data-do="order-tab" data-id="${key}">${label}</button>`).join('')}</div>${content}`,asset?.name,true);
 if(tab==='history')loadOrderAudit(id);
}
async function loadOrderAudit(id){const el=modal.querySelector('#order-audit');try{if(!can('supervisor','manager')){el.textContent='El historial de intervenciones y entregas de turno está disponible en las pestañas correspondientes. La auditoría administrativa requiere permiso.';return;}const events=online&&!manualOffline?await api('/api/audit?site='+site):(state.audit||[]);el.innerHTML=`<div class="timeline">${events.filter(e=>e.subject_id===id||e.details?.payload?.orderId===id).map(e=>`<article class="timeline-item"><h3>${esc(e.operation)}</h3><p>${esc(name('users',e.actor_id))} · ${fmt(e.occurred_at)}</p><p class="small muted">Recepción: ${fmt(e.received_at)}</p></article>`).join('')||'Sin eventos registrados'}</div>`;}catch(e){el.textContent=e.message;}}
function documentActions(doc){
 const cached=doc.base64||journal?.files[doc.id]?.base64;
 return `${cached||online&&!manualOffline?button('Descargar','download-document',doc.id):'<span class="caption">Archivo no preparado para uso sin conexión</span>'}${cached?badge('Disponible sin conexión'):online&&!manualOffline?button('Guardar sin conexión','cache-document',doc.id):''}`;
}
async function fetchDocument(id){
 const doc=state.documents.find(d=>d.id===id);assertLocal(doc,'Archivo no disponible para este usuario');
 if(doc.base64)return doc;if(journal?.files[id])return journal.files[id];
 assertLocal(online&&!manualOffline,'Este archivo aún no está guardado en el dispositivo.');
 let response;try{response=await fetch('/api/document?site='+encodeURIComponent(site)+'&id='+encodeURIComponent(id),{headers:{'X-Workspace-User':user.id},signal:AbortSignal.timeout(12000)});}catch{throw Error('No se pudo descargar. Reintenta al recuperar la conexión.');}
 if(!response.ok)throw Error('El servidor no permitió descargar este archivo.');const blob=await response.blob();assertLocal(blob.size<=5*1024*1024,'El archivo supera 5 MB');return {...doc,base64:await fileBase64(blob)};
}
function assetDetail(id){const a=state.assets.find(x=>x.id===id);if(!a)return;const history=state.orders.filter(o=>o.assetId===id),stops=state.downtime.filter(d=>d.assetId===id),open=stops.find(d=>!d.endedAt);openDialog(`${a.code} · ${a.name}`,`<div class="row between">${badge(a.status)}${online&&!manualOffline?`<a href="/api/qr?site=${encodeURIComponent(site)}&asset=${encodeURIComponent(id)}" target="_blank" rel="noopener">Abrir etiqueta QR</a>`:'<span class="caption">La etiqueta QR requiere conexión</span>'}</div><div class="detail-grid">${[['Tipo de equipo',a.equipmentType||'Otro'],['Ubicación',a.location],['Equipo superior',name('assets',a.parentId)],['Criticidad',a.criticality],['Marca / modelo',`${a.brand||'—'} / ${a.model||'—'}`],['Serie',a.serial||'—'],['Medidor',`${n(a.meter)} ${a.unit||'h'}`]].map(([k,v])=>`<div><span class="small muted">${k}</span><p class="detail-value">${esc(v)}</p></div>`).join('')}</div><div class="row">${can('supervisor')?button('Editar ficha','edit-asset',id):''}${can('technician','supervisor')&&a.status!=='Retirado'?button('Registrar lectura','reading',id):''}${can('operator','technician','supervisor')&&a.status!=='Retirado'&&!open?button('Registrar detención','stop',id):''}${can('supervisor')&&open?button('Retorno a servicio','return-service',open.id):''}${can('supervisor')&&a.status!=='Retirado'?button('Retirar activo','retire',id):''}</div><hr class="divider"><h3 class="panel-heading">Documentación del activo</h3>${can('technician','supervisor','warehouse')?button('Adjuntar documento','attach-asset',id):''}${table(['Archivo','Fecha',''],state.documents.filter(d=>d.assetId===id).map(d=>`<tr><td>${esc(d.name)}</td><td>${fmt(d.occurredAt)}</td><td>${documentActions(d)}</td></tr>`))}<hr class="divider"><h3 class="panel-heading">Historial de órdenes</h3>${table(['Orden','Trabajo','Estado'],history.map(o=>`<tr><td>${link(o.code,'order',o.id)}</td><td>${esc(o.title)}</td><td>${badge(o.status)}</td></tr>`))}<hr class="divider"><h3 class="panel-heading">Detenciones</h3>${table(['Inicio','Retorno','Motivo','Tipo'],stops.map(d=>`<tr><td>${fmt(d.startedAt)}</td><td>${fmt(d.endedAt)}</td><td>${esc(d.reason)}</td><td>${d.planned?'Planificada':'No planificada'}</td></tr>`))}<hr class="divider"><h3 class="panel-heading">Lecturas</h3>${table(['Fecha','Lectura','Acumulado','Usuario'],state.readings.filter(r=>r.assetId===id).map(r=>`<tr><td>${fmt(r.occurredAt)}</td><td>${n(r.value)} ${esc(r.unit)}</td><td>${n(r.effectiveValue)}</td><td>${esc(name('users',r.by))}</td></tr>`))}`,a.location,true);}

const handlers={
 'profile':()=>{profileOpen=!profileOpen;shell();},
 'sort-orders':id=>setOrderControl('sort-orders',id),
 'order-scope':id=>setOrderControl('order-scope',id),
 'order-view':id=>setOrderControl('order-view',id),
 command:commandSearch,'toggle-search':toggleSearch,'retry-sync':retrySync,
 'toggle-maintenance':()=>{menuExpanded=!menuExpanded;shell();},
 'corrective':()=>{page='orders';typeFilter='Correctiva';orderTab='all';query='';statusFilter='';shell();},
 'open-settings':()=>navigate('settings'),
 'open-plans':()=>navigate('plans'),
 'toggle-offline':async()=>{assertLocal(vaultUnlocked()&&journal,'Prepara tu copia de trabajo antes de desconectarte.');manualOffline=!manualOffline;if(manualOffline){await persist();shell();toast('Modo sin conexión activado. Tus cambios se guardarán en este dispositivo.');}else await synchronize();},
 'download-document':async id=>{const doc=await fetchDocument(id),bytes=Uint8Array.from(atob(doc.base64),c=>c.charCodeAt(0));download(doc.name,bytes,doc.mime);},
 'cache-document':async id=>{assertLocal(journal&&vaultUnlocked(),'Desbloquea tu copia de trabajo primero.');const doc=await fetchDocument(id),previous=journal.files[id];journal.files[id]=doc;try{await journal.persist();}catch(error){if(previous)journal.files[id]=previous;else delete journal.files[id];throw error;}if(doc.orderId)orderDetail(doc.orderId,'files');else assetDetail(doc.assetId);toast('Archivo protegido y disponible sin conexión');},
 'attach-asset':id=>fileForm('Adjuntar documento del activo',async file=>act('document.add',{assetId:id,name:file.name,mime:file.type,base64:await fileBase64(file)}),'image/jpeg,image/png,image/webp,application/pdf,text/plain'),
 'import-pending':()=>fileForm('Recuperar pendientes cifrados',async file=>{assertLocal(vaultUnlocked(),'Primero desbloquea la copia local');const exported=JSON.parse(await file.text());assertLocal(exported.format==='fast-up-encrypted-v1'&&exported.iterations===310000&&exported.salt?.length===16&&exported.iv?.length===12,'Formato de recuperación inválido');const passphrase=prompt('Frase del archivo cifrado:');assertLocal(passphrase,'La frase es obligatoria');const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(passphrase),'PBKDF2',false,['deriveKey']),key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(exported.salt),iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(exported.iv)},key,new Uint8Array(exported.data));const recovered=JSON.parse(new TextDecoder().decode(bytes));assertLocal(recovered.userId===user.id&&user.siteIds.includes(recovered.siteId)&&Array.isArray(recovered.queue),'El archivo pertenece a otro usuario o planta');assertLocal(recovered.queue.every(q=>q.operationId&&q.payload&&user.siteIds.includes(q.siteId)),'Cola inválida');const existing=new Set(journal.entries.map(q=>q.operationId)),before=structuredClone(journal.entries);journal.entries.push(...recovered.queue.filter(q=>!existing.has(q.operationId)));try{await journal.persist();}catch(error){journal.entries=before;throw error;}journal.rebuild();},'.json'),
 'site-policy':()=>{const s=currentSite();form('Automatización de planta',[{name:'autoGeneratePM',label:'Generar preventivos automáticamente cada minuto',type:'checkbox',value:s.autoGeneratePM},{name:'reviewHours',label:'Alertar avisos sin revisar después de (h)',type:'number',value:s.reviewHours||4,min:0.1,step:'0.5',required:true},{name:'escalationHours',label:'Escalar órdenes vencidas a jefatura después de (h)',type:'number',value:s.escalationHours||24,min:0.1,step:'0.5',required:true}],p=>act('site.policy',p,s));},
 'system-health':async()=>{const h=await api('/api/health?site='+site);openDialog('Estado del sistema',`<p class="sub">Base de datos: ${esc(h.database)} · Tiempo activo: ${h.uptimeSeconds} s · Eventos externos pendientes: ${h.pendingEvents}</p>${table(['Entidad','Registros'],h.records.map(r=>`<tr><td>${esc(r.kind)}</td><td>${esc(r.count)}</td></tr>`))}`);},
 'new-inspection':()=>orderForm('Inspección'),'new-order':()=>orderForm(),'new-request':requestForm,'new-asset':()=>assetForm(),order:orderDetail,asset:assetDetail,triage,
 close:()=>modal.close(),menu:()=>document.body.classList.toggle('navigation-open'),'goto-orders':()=>navigate('orders'),'part-request':partRequestForm,'approve-part-request':id=>partRequestDecision(id,'approve'),'reject-part-request':id=>partRequestDecision(id,'reject'),'cancel-part-request':id=>{const r=state.partRequests.find(x=>x.id===id);form('Cancelar '+r.code,[{name:'reason',label:'Motivo (opcional)',type:'textarea',wide:true}],p=>act('partRequest.cancel',{id,reason:p.reason},r),'Cancelar solicitud','',()=>page==='partrequests'?renderPage():orderDetail(r.orderId,'parts'));},'part-request-filter':id=>{partRequestFilter=id;renderPage();},'plant-filter':id=>{plantFilter=plantFilter===id?'':id;renderPage();},'goto-sync':()=>navigate('sync'),print:()=>window.print(),sync:synchronize,
 'demo-user':id=>{app.querySelector('[name=email]').value=id+'@fastup.local';app.querySelector('[name=password]').value='FastUp-Demo-2026!';},
 logout:async()=>{assertLocal(!queue.length,'Hay registros pendientes. Sincronízalos o conserva la copia y usa “Volver a iniciar sesión” desde Sincronización.');await api('/api/logout',{method:'POST',body:'{}'}).catch(()=>{});lockVault();csrf=null;modal.close();await showLogin();},
 reauth:async()=>{lockVault();modal.close();await showLogin();},
 vault:async()=>{if(vaultUnlocked()){await persist();toast('Copia cifrada actualizada');}else await prepareVault();},
 'offline-unlock':openLocal,
 assign:id=>{const o=state.orders.find(x=>x.id===id),team=o.technicianIds||[];const techs=state.users.filter(u=>u.role==='technician'&&u.active).map(u=>{const open=state.orders.filter(x=>!closed(x)&&x.id!==o.id&&x.technicianIds.includes(u.id));return {id:u.id,name:u.name,specialty:u.specialty,shift:u.shift,available:u.available!==false,count:open.length,hours:open.reduce((h,x)=>h+(x.estimatedHours||0),0)};}).sort((a,b)=>team.includes(b.id)-team.includes(a.id)||b.available-a.available||a.hours-b.hours||a.name.localeCompare(b.name));form((team.length?'Reasignar ':'Asignar ')+o.code,[{name:'technicianIds',label:'Equipo de técnicos',type:'team',required:true,options:techs,value:team,lead:o.leadId},{name:'reason',label:'Motivo',required:true,wide:true,value:team.length?'Reasignación':'Asignación inicial'}],p=>act('order.assign',{...p,id},o),team.length?'Guardar equipo':'Asignar');},
 'edit-order':id=>{const o=state.orders.find(x=>x.id===id);form('Planificar / priorizar '+o.code,[{name:'priority',label:'Prioridad',type:'select',options:['Alta','Media','Baja'],value:o.priority},{name:'reason',label:'Motivo',required:true},{name:'plannedAt',label:'Inicio previsto',type:'datetime-local',value:dt(o.plannedAt)},{name:'dueAt',label:'Vencimiento',type:'datetime-local',value:dt(o.dueAt)},{name:'estimatedHours',label:'Horas estimadas',type:'number',value:o.estimatedHours,min:0,step:'0.25'}],p=>act('order.update',{...p,id},o));},
 transition:id=>{const o=state.orders.find(x=>x.id===id);const flow={Registrada:['Asignada','Cancelada'],Asignada:['En proceso','Cancelada'],'En proceso':['En espera de repuesto','En prueba','Cancelada'],'En espera de repuesto':['En proceso','Cancelada'],'En prueba':['En proceso','Finalizada','Cancelada'],Finalizada:['En proceso'],Cancelada:['Registrada']};form('Cambiar estado '+o.code,[{name:'status',label:'Nuevo estado',type:'select',required:true,options:(flow[o.status]||[]).filter(s=>can('supervisor')||!['Cancelada','Registrada'].includes(s)&&!closed(o))},{name:'reason',label:'Motivo / bloqueo',type:'textarea',wide:true}],p=>act('order.transition',{...p,id},o));},
 clearance:id=>{const o=state.orders.find(x=>x.id===id);form('Autorización de trabajo',[{name:'reference',label:'Referencia del permiso / autorización',required:true},{name:'note',label:'Condiciones verificadas y responsable',type:'textarea',required:true,wide:true}],p=>act('order.clearance',{...p,id},o),'Registrar','Usa el proceso y los permisos autorizados de tu planta. Este registro deja constancia de la referencia y su aprobación.');},
 test:id=>{const o=state.orders.find(x=>x.id===id);form('Resultado de prueba',[{name:'passed',label:'Prueba satisfactoria',type:'checkbox'},{name:'note',label:'Resultado y condiciones de prueba',type:'textarea',required:true,wide:true}],p=>act('order.test',{...p,id},o));},
 intervention:id=>{const o=state.orders.find(x=>x.id===id);form('Registrar intervención',[{name:'diagnosis',label:'Diagnóstico',required:true,wide:true},{name:'activity',label:'Actividad realizada',type:'textarea',required:true,wide:true},{name:'cause',label:'Causa probable / confirmada'},{name:'failureCode',label:'Código de falla',type:'select',options:['MEC-RODAMIENTO','MEC-SELLO','MEC-ALINEACION','ELE-MOTOR','ELE-CONEXION','OTRA','SIN-DETERMINAR']},{name:'causeConfirmed',label:'Causa confirmada',type:'checkbox'},{name:'hours',label:'Horas efectivas de este técnico',type:'number',required:true,value:1,min:0.01,step:'0.01'},{name:'startedAt',label:'Inicio',type:'datetime-local',required:true,value:dt(Date.now()-3600000)},{name:'endedAt',label:'Término',type:'datetime-local',required:true,value:dt()}],p=>act('intervention.add',{...p,orderId:id},o));},
 'correct-time':id=>{const i=state.interventions.find(x=>x.id===id);form('Corrección de horas',[{name:'hours',label:'Horas corregidas',type:'number',required:true,value:i.hours,min:0.01,step:'0.01'},{name:'reason',label:'Motivo de la corrección',required:true}],p=>act('intervention.correct',{...p,id},i));},
 check:taskId=>{const o=state.orders.find(x=>x.id===selectedOrder),t=o.tasks.find(x=>x.id===taskId);form(t.label,[{name:'result',label:'Resultado',type:'select',required:true,options:[{value:'Pass',label:'Conforme'},{value:'Fail',label:'Falla / fuera de rango'},{value:'NA',label:'No aplica'}]},...(t.type==='reading'?[{name:'value',label:`Valor (${t.unit})`,type:'number',step:'any'}]:[]),{name:'note',label:'Observación',type:'textarea',wide:true}],p=>act('order.check',{...p,id:o.id,taskId},o));},
 'order-tab':tab=>orderDetail(selectedOrder,tab),
 handover:id=>{const o=state.orders.find(x=>x.id===id);form('Entrega de turno',[{name:'nextUserId',label:'Técnico receptor',type:'select',required:true,options:options(state.users.filter(u=>u.role==='technician'&&u.active))},{name:'condition',label:'Condición actual del equipo',required:true},{name:'pending',label:'Trabajo pendiente / siguiente paso',type:'textarea',required:true,wide:true},{name:'precautions',label:'Bloqueos y precauciones',type:'textarea',wide:true}],p=>act('order.handover',{...p,id},o));},
 'handover-ack':async id=>{const o=state.orders.find(x=>x.id===selectedOrder);await act('handover.ack',{id:o.id,handoverId:id},o);orderDetail(o.id,'handover');},
 'edit-asset':id=>assetForm(state.assets.find(a=>a.id===id)),
 reading:id=>{const a=state.assets.find(x=>x.id===id);form('Registrar lectura',[{name:'value',label:`Lectura (${a.unit})`,type:'number',required:true,min:0,step:'any',value:a.meter},{name:'reset',label:'Reemplazo / reinicio de medidor',type:'checkbox'},{name:'reason',label:'Motivo de reinicio'}],p=>act('reading.add',{...p,assetId:id},a));},
 stop:id=>{const a=state.assets.find(x=>x.id===id);form('Registrar detención',[{name:'startedAt',label:'Inicio de la detención',type:'datetime-local',required:true,value:dt()},{name:'reason',label:'Motivo',required:true},{name:'planned',label:'Detención planificada',type:'checkbox'},{name:'orderIds',label:'Órdenes relacionadas',type:'select',multiple:true,options:options(state.orders.filter(o=>o.assetId===id).map(o=>({...o,name:o.code})))}],p=>act('downtime.open',{...p,assetId:id},a));},
 'return-service':id=>{const d=state.downtime.find(x=>x.id===id);form('Retorno a servicio',[{name:'endedAt',label:'Fecha y hora de retorno',type:'datetime-local',required:true,value:dt()},{name:'note',label:'Verificación y responsable de liberación',type:'textarea',required:true,wide:true}],p=>act('downtime.close',{...p,id},d));},
 retire:id=>{const a=state.assets.find(x=>x.id===id);form('Retirar activo',[{name:'reason',label:'Motivo del retiro',required:true}],p=>act('asset.retire',{...p,id},a),'Retirar','El historial permanece disponible y sus planes preventivos se suspenden.');},
 'new-part':()=>form('Registrar repuesto',[{name:'code',label:'Código',required:true},{name:'name',label:'Nombre',required:true},{name:'unit',label:'Unidad',value:'un',required:true},{name:'bin',label:'Ubicación',value:'Principal',required:true},{name:'minStock',label:'Stock mínimo',type:'number',value:0,min:0,step:'any'},{name:'cost',label:'Costo unitario',type:'number',value:0,min:0,step:'any'},{name:'currency',label:'Moneda',type:'select',options:['CLP','USD','EUR'],value:currentSite()?.currency}],p=>act('part.create',p)),
 stock:id=>{const part=state.parts.find(x=>x.id===id);form('Movimiento · '+part.code,[{name:'type',label:'Movimiento',type:'select',required:true,options:[{value:'receipt',label:'Recepción'},{value:'issue',label:'Entrega a orden'},{value:'return',label:'Devolución desde orden'},{value:'adjustment',label:'Ajuste / conteo'}]},{...orderField(),required:false},{name:'quantity',label:'Cantidad',type:'number',required:true,min:0.0001,step:'any'},{name:'direction',label:'Dirección de ajuste',type:'select',options:[{value:1,label:'Aumentar stock'},{value:-1,label:'Disminuir stock'}]},{name:'reason',label:'Referencia / motivo',required:true,wide:true}],p=>act('stock.move',{...p,partId:id,direction:Number(p.direction)},part));},
 reserve:id=>{const part=state.parts.find(x=>x.id===id);form('Reservar · '+part.code,[orderField(),{name:'quantity',label:'Cantidad',type:'number',required:true,min:0.0001,step:'any'}],p=>act('part.reserve',{...p,partId:id},part));},
 'release-reservation':async id=>{const r=state.reservations.find(x=>x.id===id);await act('reservation.release',{id},r);shell();},
 expense:id=>form('Costo adicional',[{name:'description',label:'Servicio / concepto',required:true},{name:'amount',label:'Monto',type:'number',required:true,min:0,step:'any'},{name:'currency',label:'Moneda',type:'select',options:['CLP','USD','EUR']}],p=>act('expense.add',{...p,orderId:id})),
 'new-template':()=>form('Crear procedimiento',[{name:'name',label:'Nombre',required:true},{name:'instructions',label:'Instrucciones',type:'textarea',wide:true},{name:'tasks',label:'Tareas: una por línea',type:'textarea',wide:true,required:true,placeholder:'Inspeccionar condición general\nTemperatura|°C|0|80',help:'Para medición: descripción|unidad|mínimo|máximo. Una línea simple crea una verificación.'}],p=>act('template.create',{...p,tasks:p.tasks.split('\n').filter(Boolean).map(line=>{const [label,unit,min,max]=line.split('|');return {label,type:unit?'reading':'check',unit,min,max};})})),
 'new-plan':()=>form('Crear plan preventivo',[{name:'name',label:'Nombre',required:true},assetField(),{name:'templateId',label:'Procedimiento',type:'select',options:options(state.templates)},{name:'mode',label:'Regla',type:'select',required:true,options:[{value:'fixed',label:'Intervalos fijos'},{value:'floating',label:'Desde la finalización'}]},{name:'intervalDays',label:'Cada cuántos días (0 = sin calendario)',type:'number',min:0,value:30},{name:'nextDue',label:'Próxima fecha',type:'datetime-local',value:dt(Date.now()+86400000)},{name:'intervalMeter',label:'Cada cuántas unidades de uso',type:'number',min:0,value:0},{name:'nextMeter',label:'Próximo valor acumulado',type:'number',min:0,value:0},{name:'horizonDays',label:'Generar con anticipación (días)',type:'number',min:0,value:7}],p=>act('plan.create',p)),
 'generate-pm':async()=>{const r=await act('plan.generate',{});shell();toast(`${r.result.created.length} órdenes generadas`);},
 'toggle-plan':id=>{const p=state.plans.find(x=>x.id===id);form(p.active?'Suspender plan':'Activar plan',[{name:'reason',label:'Motivo',required:true}],data=>act('plan.update',{...data,id,active:!p.active},p));},
 exposure:()=>form('Horas operativas verificadas',[assetField(),{name:'from',label:'Desde',type:'datetime-local',required:true},{name:'to',label:'Hasta',type:'datetime-local',required:true},{name:'runtimeHours',label:'Horas reales en operación',type:'number',min:0,step:'any',required:true},{name:'scheduledHours',label:'Horas programadas',type:'number',min:0.01,step:'any',required:true},{name:'source',label:'Fuente / validación de las horas',required:true,wide:true}],p=>act('exposure.add',p)),
 'load-reports':loadReports,
 'export-report':()=>{assertLocal(lastReport,'Primero genera un reporte');download('fast-up-indicadores.csv','\ufeff'+[['Activo','Equipo','Detención planificada h','Detención no planificada h','Fallas'],...lastReport.assets.map(a=>[a.code,a.name,a.plannedHours,a.unplannedHours,a.failures])].map(row=>row.map(csv).join(';')).join('\r\n'),'text/csv');},
 'new-resource':()=>form('Registrar recurso',[{name:'category',label:'Categoría',type:'select',options:[{value:'tool',label:'Herramienta'},{value:'contractor',label:'Contratista'},{value:'calibration',label:'Calibración'},{value:'warranty',label:'Garantía'}],required:true},{name:'name',label:'Nombre',required:true},{name:'reference',label:'Referencia / certificado'},{name:'assetId',label:'Activo relacionado',type:'select',options:options(state.assets)},{name:'dueAt',label:'Vencimiento',type:'datetime-local'},{name:'note',label:'Información / seguimiento',type:'textarea',wide:true}],p=>act('resource.create',p)),
 'resource-update':id=>{const r=state.resources.find(x=>x.id===id);form('Actualizar recurso',[{name:'status',label:'Estado',type:'select',options:['Activo','En uso','En revisión','Completado','Vencido','Retirado'],value:r.status},{name:'holderId',label:'Responsable / custodio',type:'select',options:options(state.users),value:r.holderId},{name:'dueAt',label:'Próximo vencimiento',type:'datetime-local',value:r.dueAt?dt(r.dueAt):''},{name:'note',label:'Seguimiento / referencia de certificado',type:'textarea',value:r.note,wide:true}],p=>act('resource.update',{...p,id,category:r.category},r));},
 ack:async id=>{await act('notice.ack',{id});shell();},
 'new-user':()=>userForm(),'edit-user':id=>userForm(state.users.find(x=>x.id===id)),
 'new-site':()=>form('Nueva planta',[{name:'name',label:'Nombre',required:true},{name:'currency',label:'Moneda base',type:'select',options:['CLP','USD','EUR'],required:true},{name:'timezone',label:'Zona horaria IANA',value:'America/Santiago',required:true}],async p=>{await api('/api/sites',{method:'POST',body:JSON.stringify(p)});const session=await api('/api/me');user=session.user;await refresh();}),
 'export-site':async()=>{const data=await api('/api/export?site='+site);download('fast-up-exportacion.json',JSON.stringify(data,null,2),'application/json');},
 audit:async()=>{const rows=online&&!manualOffline?await api('/api/audit?site='+site):state.audit||[];openDialog('Auditoría',`${!online||manualOffline?'<p class="banner warn">Últimos eventos descargados. Los cambios locales tendrán auditoría de servidor después de sincronizar.</p>':''}`+table(['Fecha','Usuario','Operación','Registro'],rows.map(r=>`<tr><td>${fmt(r.received_at)}</td><td>${esc(name('users',r.actor_id))}</td><td>${esc(r.operation)}</td><td>${esc(r.subject_id)}</td></tr>`)),'Últimos 1000 eventos',true);},
 import:importForm,'import-detail':importDetail,
 attach:id=>fileForm('Adjuntar evidencia',async file=>act('document.add',{orderId:id,name:file.name,mime:file.type,base64:await fileBase64(file)}),'image/jpeg,image/png,image/webp,application/pdf,text/plain'),
 'server-conflict':id=>{const c=state.conflicts.find(x=>x.id===id);openDialog('Conflicto de sincronización',`<p class="banner warn">${esc(c.error)}</p><h3>Registro conservado</h3><pre class="json-view">${esc(JSON.stringify(c.action.payload,null,2))}</pre><h3>Versión del servidor al detectar el conflicto</h3><pre class="json-view">${esc(JSON.stringify(c.current,null,2))}</pre>${c.status==='Pendiente'?button('Registrar resolución','resolve-conflict',id):`<p class="sub">${esc(c.resolution)}</p>`}`);},
 'resolve-conflict':id=>{const c=state.conflicts.find(x=>x.id===id);form('Registrar resolución',[{name:'note',label:'Decisión y referencia a corrección / nuevo registro',type:'textarea',required:true,wide:true}],p=>act('conflict.resolve',{...p,id},c));},
 'review-local':id=>{const q=queue.find(x=>x.operationId===id);openDialog('Registro local que requiere revisión',`<p class="banner warn">${esc(q.lastError)}</p><pre class="json-view">${esc(JSON.stringify(q.payload,null,2))}</pre><p class="sub">Revisa la versión actual antes de registrar una corrección. El registro original se conserva como conflicto en el servidor cuando corresponde.</p><div class="row">${button('Reintentar con versión actual','retry-local',id)}${button('Archivar de la cola','archive-local',id)}</div>`);},
 'retry-local':id=>{const q=queue.find(x=>x.operationId===id);form('Revisar y reenviar',[...(q.type==='asset.create'?[{name:'code',label:'Código único corregido',required:true,value:q.payload.code}]:[]),{name:'note',label:'Motivo y decisión de revisión',type:'textarea',required:true,wide:true}],async p=>{
  assertLocal(online&&!manualOffline,'La revisión requiere conexión para consultar la versión actual.');await journal.refresh();
  if(p.code)q.payload.code=p.code;const previous=q.operationId;await journal.retry(previous,p.note);await synchronize();
 });},
 'archive-local':id=>form('Conservar conflicto y retirar de la cola',[{name:'note',label:'Motivo / referencia de corrección',required:true}],async p=>{
  assertLocal(online&&!manualOffline,'Conecta para conservar la resolución en el servidor.');const q=queue.find(x=>x.operationId===id);const c=state.conflicts.find(c=>c.action.operationId===q.operationId&&c.status==='Pendiente');assertLocal(c,'Primero sincroniza para registrar el conflicto en el servidor.');
  await api('/api/actions',{method:'POST',body:JSON.stringify({type:'conflict.resolve',payload:{id:c.id,note:p.note},siteId:site,expectedVersion:c.version,operationId:crypto.randomUUID()})});
  journal.entries=journal.entries.filter(x=>x.operationId!==id);journal.rebuild();await journal.persist();await refresh();
 }),
 'export-pending':async()=>{assertLocal(vaultUnlocked(),'Desbloquea la copia primero');const passphrase=prompt('Frase para cifrar el archivo exportado (mínimo 10 caracteres):');assertLocal(passphrase?.length>=10,'Usa una frase de al menos 10 caracteres');const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),base=await crypto.subtle.importKey('raw',new TextEncoder().encode(passphrase),'PBKDF2',false,['deriveKey']);const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt']);const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify({userId:user.id,siteId:site,queue})));download('fast-up-pendientes-cifrados.json',JSON.stringify({format:'fast-up-encrypted-v1',iterations:310000,salt:[...salt],iv:[...iv],data:[...new Uint8Array(data)]}),'application/json');}
};
function userForm(u){form(u?'Editar usuario':'Nuevo usuario',[{name:'name',label:'Nombre',required:true,value:u?.name},{name:'email',label:'Correo',type:'email',required:true,value:u?.email},{name:'role',label:'Rol',type:'select',options:Object.entries(labels).map(([value,label])=>({value,label})),value:u?.role,required:true},{name:'password',label:u?'Nueva contraseña (opcional)':'Contraseña (mínimo 14 caracteres)',type:'password',required:!u,minlength:14},{name:'hourlyRate',label:'Tarifa de costeo por hora',type:'number',min:0,value:u?.hourlyRate||0},{name:'specialty',label:'Especialidad',value:u?.specialty},{name:'shift',label:'Turno',value:u?.shift||'Día'},{name:'siteIds',label:'Plantas (selección múltiple)',type:'select',multiple:true,required:true,options:options(state.sites),value:u?.siteIds||[site]},{name:'active',label:'Cuenta activa',type:'checkbox',value:u?.active??true},{name:'available',label:'Disponible para asignación',type:'checkbox',value:u?.available??true}],async p=>{await api('/api/users',{method:'POST',body:JSON.stringify({...p,...(u?{id:u.id}:{})})});await refresh();});}
function fileForm(title,callback,accept){openDialog(title,`<form id="file-form"><label>Archivo (máximo 5 MB)<input type="file" accept="${accept}" required></label><div class="form-error" role="alert"></div><div class="form-actions"><button class="primary" type="submit">Continuar</button></div></form>`);modal.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const el=e.currentTarget,submit=el.querySelector('button');submit.disabled=true;try{const file=el.querySelector('input').files[0];assertLocal(file&&file.size<=5*1024*1024,'Archivo demasiado grande');await callback(file);modal.close();shell();toast('Archivo procesado');}catch(error){el.querySelector('.form-error').textContent=error.message;}finally{submit.disabled=false;}});}
const fileBase64=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(r.error);r.readAsDataURL(file);});
function importForm(){fileForm('Cargar Excel / CSV',async file=>{let rows;if(file.name.toLowerCase().endsWith('.csv'))rows=parseCSV(await file.text());else rows=(await api('/api/import-file',{method:'POST',body:JSON.stringify({base64:await fileBase64(file)})})).rows;const kind=prompt('Destino: assets (activos), parts (repuestos) o history (intervenciones históricas)','assets');assertLocal(['assets','parts','history'].includes(kind),'Destino inválido');await act(kind==='history'?'history.preview':'import.preview',{rows,kind,source:file.name});},'.xlsx,.csv');}
function parseCSV(text){const rows=[];let row=[],cell='',quoted=false;const delimiter=text.split('\n')[0].includes(';')?';':',';for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===delimiter&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';}else cell+=c;}row.push(cell);if(row.some(Boolean))rows.push(row);assertLocal(!quoted,'CSV con comillas sin cerrar');const keys=(rows.shift()||[]).map(k=>k.replace(/^\ufeff/,'').trim());return rows.map(values=>Object.fromEntries(keys.map((key,i)=>[key,values[i]||''])));}
function importDetail(id){const i=state.imports.find(x=>x.id===id);openDialog('Importación · '+i.source,`${badge(i.status)}<p class="sub">${i.rows.length} filas · ${i.rows.filter(r=>r.errors.length).length} con errores. Las filas inválidas se omiten explícitamente al confirmar.</p><hr class="divider">${table(['Fila','Código','Nombre','Validación'],i.rows.slice(0,100).map(r=>`<tr><td>${r.line}</td><td>${esc(r.data.code)}</td><td>${esc(r.data.name)}</td><td>${r.errors.length?esc(r.errors.join('; ')):badge('Válida')}</td></tr>`))}<div class="form-actions">${i.status==='Validado'?button('Importar válidas / omitir inválidas','commit-import',id,true):i.status==='Importado'?button('Revertir lote sin dependencias','reverse-import',id):''}</div>`,`${i.kind} · vista de primeras 100 filas`,true);}
handlers['commit-import']=async id=>{const i=state.imports.find(x=>x.id===id);await act(i.kind==='history'?'history.commit':'import.commit',{id,skipLines:i.rows.filter(r=>r.errors.length).map(r=>r.line)},i);modal.close();shell();toast('Lote importado');};
handlers['reverse-import']=id=>{const i=state.imports.find(x=>x.id===id);form('Revertir importación',[{name:'reason',label:'Motivo',required:true}],p=>act(i.kind==='history'?'history.reverse':'import.reverse',{...p,id},i));};
handlers['export-report']=()=>{
 assertLocal(lastReport,'Primero genera un reporte');const r=lastReport;
 const rows=[['Fast Up','Indicadores de mantenimiento'],['Planta',currentSite()?.name],['Desde incluido (UTC)',r.from],['Hasta excluido (UTC)',r.to],['Activo',r.filters?.assetId?name('assets',r.filters.assetId):'Todos'],['Tipo',r.filters?.workType||'Todos'],[],['Indicador','Valor','Unidad','Moneda'],['Órdenes abiertas actuales',r.open,'órdenes',''],['Órdenes vencidas actuales',r.overdue,'órdenes',''],['Órdenes finalizadas',r.closed,'órdenes',''],['Horas de trabajo',r.laborHours,'h',''],['Mano de obra con tarifa conocida',r.laborCost,'costo',currentSite()?.currency],['Intervenciones sin tarifa',r.unknownLaborCostEntries,'registros',''],['Preventivos en plazo',r.preventiveOnTime,'órdenes',''],['Preventivos con vencimiento en período',r.preventiveDue,'órdenes',''],...Object.entries(r.partsByCurrency).map(([currency,v])=>['Repuestos',v,'costo',currency]),...Object.entries(r.expensesByCurrency).map(([currency,v])=>['Servicios / otros',v,'costo',currency]),[],['Código','Equipo','Detención planificada h','Detención no planificada h','Fallas iniciadas','Horas operativas verificadas','MTBF h','Restauración media h'],...r.assets.map(a=>[a.code,a.name,a.plannedHours,a.unplannedHours,a.failures,a.runtimeHours??'Datos incompletos',a.mtbfHours??'Datos insuficientes',a.meanRestorationHours??'Sin retornos']),[],...Object.entries(r.definitions).map(([key,value])=>['Definición: '+key,value])];
 download('fast-up-indicadores.csv','\ufeff'+rows.map(row=>row.map(csv).join(';')).join('\r\n'),'text/csv');
};
const csv=value=>'"'+String(value??'').replace(/^[\t\r\n ]*[=+@-]/,"'"+'$&').replace(/"/g,'""')+'"';
function download(filename,text,mime){const url=URL.createObjectURL(new Blob([text],{type:mime})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function navigate(id){page=id;orderTab='all';query='';statusFilter='';typeFilter='';profileOpen=false;document.body.classList.remove('navigation-open');shell();}
async function click(event){const target=event.target.closest('[data-do],[data-nav]');if(!target)return;try{if(target.dataset.nav){event.preventDefault();return navigate(target.dataset.nav)};if((!online||manualOffline)&&requiresServer.has(target.dataset.do)){toast('Esta operación estará disponible al conectar con el servidor.');return;}activeContext=target.dataset.id||'';const handler=handlers[target.dataset.do];if(handler)await handler(target.dataset.id);}catch(error){toast(error.message);}}
app.addEventListener('click',click);modal.addEventListener('click',click);
window.addEventListener('offline',()=>{online=false;if(user)shell();});
window.addEventListener('online',()=>{if(manualOffline)return;online=true;if(user){shell();if(vaultUnlocked()&&journal)synchronize();}});
window.addEventListener('beforeunload',event=>{if(queue.length&&!vaultUnlocked()){event.preventDefault();event.returnValue='';}});
async function start(){
 try{config=await api('/api/config');const session=await api('/api/me');online=true;await hydrate(session);}
 catch(error){if(error.network)online=false;await showLogin();}
 if('serviceWorker'in navigator){offlineReady=navigator.serviceWorker.register('/sw.js').then(async reg=>{await navigator.serviceWorker.ready;if(reg.waiting&&vaultUnlocked()&&!queue.length)reg.waiting.postMessage('ACTIVATE_UPDATE');return true;}).catch(()=>{toast('No fue posible preparar el acceso sin conexión. Revisa el navegador.');return false;});}
}
setInterval(checkConnection,12000);
start();
