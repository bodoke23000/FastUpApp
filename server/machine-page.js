// Public machine page (/m/:code), opened from the QR label on a machine.
// Rendered on the server without scripts. It deliberately shows only what anyone
// standing at the machine may know: status, open work codes and maintenance dates.
// No people, costs, notes, blockers, stock or other machines.
import { plantStatus } from './domain.js';

const CLOSED=['Finalizada','Cancelada'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const slug=v=>String(v).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

export function elapsedText(ms){
 const minutes=Math.max(0,Math.floor(ms/60000)),days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60);
 return days?`${days} d ${hours} h`:hours?`${hours} h ${minutes%60} min`:`${minutes} min`;
}

// Resolves a code to one active asset. With several plants, ?site= picks one.
export function findMachine(state,code,site){
 const wanted=String(code||'').trim().toLowerCase();
 const matches=state.assets.filter(a=>a.code?.toLowerCase()===wanted&&a.status!=='Retirado'&&(!site||a.siteId===site));
 return matches.length===1?matches[0]:null;
}

// A line takes the worst status among its machines.
const lineStatus=(board,id)=>{const line=board.lines.find(l=>l.id===id);return ['Detenida','Atención'].find(s=>line?.counts[s])||'Operativa';};

export function machineSummary(state,asset,now=Date.now()){
 const at=typeof now==='number'?now:Date.parse(now),site=asset.siteId;
 const board=plantStatus(state,site,at),machine=board.machines.find(m=>m.id===asset.id);
 const line=state.assets.find(a=>a.id===asset.parentId&&state.assets.some(c=>c.parentId===a.id));
 const stop=state.downtime.find(d=>d.assetId===asset.id&&!d.endedAt)||null;
 const orders=state.orders.filter(o=>o.assetId===asset.id&&!CLOSED.includes(o.status)).sort((a,b)=>a.code.localeCompare(b.code))
  .map(o=>({code:o.code,status:o.status,priority:o.priority,type:o.type,overdue:Date.parse(o.dueAt)<at}));
 const done=state.orders.filter(o=>o.assetId===asset.id&&o.status==='Finalizada'&&o.completedAt).sort((a,b)=>b.completedAt.localeCompare(a.completedAt))[0]||null;
 const plan=state.plans.filter(p=>p.assetId===asset.id&&p.active&&p.nextDue).sort((a,b)=>a.nextDue.localeCompare(b.nextDue))[0]||null;
 const requests=state.requests.filter(r=>r.assetId===asset.id&&r.status==='Por revisar').length;
 return {code:asset.code,name:asset.name,location:asset.location,line:line?`${line.code} · ${line.name}`:'',
  site:state.sites.find(s=>s.id===site)?.name||'',timezone:state.sites.find(s=>s.id===site)?.timezone||'America/Santiago',
  status:machine?.status||lineStatus(board,asset.id),
  stop:stop?{planned:!!stop.planned,reason:stop.reason,since:stop.startedAt,elapsed:elapsedText(at-Date.parse(stop.startedAt))}:null,
  orders,requests,
  lastMaintenance:done?{at:done.completedAt,type:done.type}:null,
  nextPreventive:plan?{at:plan.nextDue,name:plan.name}:null,
  assetId:asset.id,siteId:site,updatedAt:new Date(at).toISOString()};
}

export function renderMachinePage(m){
 const date=(iso,time=false)=>new Intl.DateTimeFormat('es-CL',{timeZone:m.timezone,day:'2-digit',month:'2-digit',year:'numeric',...(time?{hour:'2-digit',minute:'2-digit'}:{})}).format(new Date(iso));
 const headline={Detenida:'Equipo detenido',Atención:'Operativa con atención',Operativa:'Operativa'}[m.status];
 const query=`asset=${encodeURIComponent(m.assetId)}&site=${encodeURIComponent(m.siteId)}`;
 const stop=m.stop?`<p class="machine-stop">${m.stop.planned?'Detención planificada':'Detenida'} hace <strong>${esc(m.stop.elapsed)}</strong><br><span>${esc(m.stop.reason)}</span><br><span class="muted">Desde ${esc(date(m.stop.since,true))}</span></p>`:'';
 const orders=m.orders.length?`<ul class="machine-orders">${m.orders.map(o=>`<li><span class="code">${esc(o.code)}</span><span class="muted">${esc(o.type)}</span><span class="tags"><span class="tag tag--${slug(o.status)}">${esc(o.status)}</span>${o.priority==='Alta'?'<span class="tag tag--alta">Alta</span>':''}${o.overdue?'<span class="tag tag--vencida">Vencida</span>':''}</span></li>`).join('')}</ul>`:'<p class="muted">Sin órdenes de trabajo abiertas.</p>';
 return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#F5F5F2">
<title>${esc(m.code)} · ${esc(m.name)} · Fast Up</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/machine.css">
</head>
<body class="machine-page">
<main>
<p class="machine-brand">Fast Up · ${esc(m.site)}</p>
<header class="machine-head">
<span class="code machine-code">${esc(m.code)}</span>
<h1>${esc(m.name)}</h1>
<p class="muted">${esc([m.line,m.location].filter(Boolean).join(' · '))}</p>
</header>
<section class="machine-status machine-status--${slug(m.status)}" aria-label="Estado del equipo">
<p class="machine-status-label">${esc(headline)}</p>
${stop}${m.status==='Atención'&&!m.stop?`<p class="machine-stop">${m.requests?`${m.requests===1?'1 aviso de falla':m.requests+' avisos de falla'} por revisar. `:''}Mantenimiento tiene trabajo pendiente en este equipo.</p>`:''}
</section>
<section class="machine-card">
<h2>Órdenes de trabajo abiertas</h2>
${orders}
</section>
<section class="machine-card">
<h2>Mantenimiento</h2>
<dl class="machine-facts">
<div><dt>Último trabajo finalizado</dt><dd>${m.lastMaintenance?`${esc(date(m.lastMaintenance.at))} · ${esc(m.lastMaintenance.type)}`:'Sin registro'}</dd></div>
<div><dt>Próximo preventivo</dt><dd>${m.nextPreventive?`${esc(date(m.nextPreventive.at))} · ${esc(m.nextPreventive.name)}`:'Sin preventivo programado'}</dd></div>
</dl>
</section>
<nav class="machine-actions" aria-label="Acciones">
<a class="machine-button machine-button--primary" href="/?report=${encodeURIComponent(m.assetId)}&amp;site=${encodeURIComponent(m.siteId)}">Reportar una falla</a>
<a class="machine-button" href="/?${query.replace('&','&amp;')}">Ingresar para ver el detalle</a>
</nav>
<p class="machine-foot muted">Actualizado: ${esc(date(m.updatedAt,true))}<br>Para reportar una falla debes ingresar con tu cuenta.</p>
</main>
</body>
</html>`;
}

export function renderMissingPage(code){
 return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Equipo no encontrado · Fast Up</title><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/machine.css"></head>
<body class="machine-page"><main><p class="machine-brand">Fast Up</p><header class="machine-head"><h1>Equipo no encontrado</h1><p class="muted">No hay un equipo activo con el código <span class="code">${esc(code)}</span>. Revisa la etiqueta o avisa a mantenimiento.</p></header><nav class="machine-actions"><a class="machine-button" href="/">Ir a Fast Up</a></nav></main></body></html>`;
}
