// Interactive catalogue only. All records are local examples.
(() => {
  const icon = fastUpIcon;
  const canvas = document.getElementById('spec-canvas');
  const modal = document.getElementById('spec-modal');
  const toast = document.getElementById('toast');
  const modes = {default:'Normal', hover:'Al pasar', focus:'Foco', disabled:'Deshabilitado', error:'Error'};
  const orders = [
    {id:'OT-1042', code:'P-104', asset:'Prensa hidráulica', task:'Revisar fuga de presión', zone:'Estampado', due:'Hoy, 14:30', priority:'Alta', state:'En proceso', who:'Carlos Rojas', hours:'2,5'},
    {id:'OT-1043', code:'B-22', asset:'Bomba centrífuga', task:'Inspeccionar el sello mecánico', zone:'Sala de bombas', due:'Hoy, 16:00', priority:'Media', state:'Asignada', who:'Ana Soto', hours:'1,0'},
    {id:'OT-1044', code:'C-07', asset:'Compresor de aire', task:'Cambio de filtro', state:'En espera', who:'Ana Soto', hours:'0,5'},
    {id:'OT-1045', code:'CT-08', asset:'Cinta transportadora', task:'Revisar guías', state:'Finalizada', who:'Daniel Ortiz', hours:'3,0'},
    {id:'OT-1046', code:'M-15', asset:'Motor trifásico', task:'Medir vibración', state:'En proceso', who:'Carlos Rojas', hours:'1,5'},
    {id:'OT-1047', code:'V-18', asset:'Ventilador axial', task:'Inspección visual', state:'Asignada', who:'Patricia Muñoz', hours:'1,0'},
    {id:'OT-1048', code:'B-09', asset:'Bomba de retorno', task:'Revisar caudal', state:'Finalizada', who:'Daniel Ortiz', hours:'2,0'}
  ];
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const {badge,priority:priorityChip,statusTone}=fastUpChips;
  const style = m => m==='default'?'':'is-'+m;
  const off = m => m==='disabled'?'disabled':'';
  const button = (m,action,text,variant='secondary',glyph='') =>
    `<button type="button" class="btn btn--${variant} ${style(m)}" data-action="${action}" ${off(m)}>${glyph?icon(glyph):''}${text}</button>`;
  const head = (title,aside='') => `<div class="module-title"><h2>${title}</h2>${aside}</div>`;
  const empty = m => `<div class="empty-state ${style(m)}">${icon(m==='error'?'alert':'no-results')}
    <strong>${m==='error'?'No se pudieron cargar las órdenes':'Sin órdenes para estos filtros'}</strong>
    <span>${m==='error'?'Revisa la conexión e inténtalo nuevamente.':'Prueba con otro código de activo o cambia el estado.'}</span>
    ${button(m,'clear',m==='error'?'Reintentar':'Limpiar filtros','ghost',m==='error'?'retry':'undo')}</div>`;
  const priority = (o,m) => priorityChip(o.priority,style(m));
  const orderCard = (o,m) => `<article class="card card--order ${m==='error'?'':style(m)}" data-status="${statusTone(o.state)}">
    <div class="card-header"><span class="code">${o.id}</span><div class="row">
    ${badge(o.state)}${priority(o,m==='error'?'default':m)}</div></div>
    <div><h3>${o.task}</h3><p><span class="asset-code">${o.code}</span> · ${o.asset}</p></div>
    <div class="card-meta"><span class="row">${icon('clock')}${o.due}</span>
    ${button(m==='error'?'default':m,'open-'+o.id,statusTone(o.state)==='assigned'?'Iniciar':'Registrar intervención',statusTone(o.state)==='assigned'?'secondary':'primary',statusTone(o.state)==='assigned'?'play':'plus')}</div>
    </article>`;
  function actionPanel(m) {
    return `<section>${head('Acciones')}
      <div class="spec-actions">
        ${button(m,'start','Iniciar','primary','play')}
        ${button(m,'pause','Pausar','secondary','pause')}
        ${button(m,'details','Ficha','ghost','file')}
        ${button(m,'cancel','Cancelar','danger','close')}
      </div>
      <h3>Estado y prioridad</h3>
      <div class="spec-chips">${['Asignada','En proceso','En espera de repuesto','Finalizada','Detenida'].map(s=>badge(s,style(m))).join('')}</div>
      <div class="spec-chips">${priority(orders[0],m)}${priority(orders[1],m)}${priorityChip('Baja',style(m))}</div>
      <h3>Navegación móvil</h3>
      <nav class="bottom-nav sample-nav" aria-label="Navegación de ejemplo">
        ${[['clipboard','Órdenes'],['message','Avisos'],['motor','Activos'],['bell','Alertas'],['menu','Más']].map(([ic,name],i)=>`<button type="button" class="nav-item ${i===0?'active '+style(m):''}" data-action="navigation" aria-pressed="${i===0}" ${off(m)}>${icon(ic)}<span>${name}</span></button>`).join('')}
      </nav>
    </section>`;
  }
  function formPanel(m) {
    return `<section>${head('Intervención')}
      <div class="tabs" role="group" aria-label="Datos de la orden">
        ${['Registro','Repuestos','Historial'].map((t,i)=>`<button type="button" class="tab ${i===0?'active':''} ${i===1?style(m):''}" data-action="tab" data-tab="${i}" aria-pressed="${i===0}" ${off(m)}>${t}</button>`).join('')}
      </div>
      <div data-panel="0" class="spec-fields">
        <div class="form-grid">
          <label class="field">Tipo de falla<select class="${style(m)}" ${off(m)}><option>Fuga hidráulica</option><option>Vibración</option><option>Desgaste</option></select></label>
          <label class="field ${style(m)==='is-error'?'is-error':''}">Horas de trabajo
            <input type="number" class="${style(m)}" inputmode="decimal" step="0.25" min="0.25" value="${m==='error'?'-1':'1.5'}" aria-invalid="${m==='error'}" ${off(m)}>
            ${m==='error'?'<span class="field-error">Ingresa al menos 0,25 horas.</span>':''}
          </label>
        </div>
        <label class="field">Actividad realizada<textarea class="${style(m)}" rows="2" ${off(m)}>Inspección del circuito hidráulico de la prensa.</textarea></label>
        <label class="check field"><input type="checkbox" class="${style(m)}" checked ${off(m)}>Causa confirmada</label>
      </div>
      <div data-panel="1" hidden>${icon('package')} <strong>Sello hidráulico</strong><p class="sub">REP-042 · 1 unidad reservada</p></div>
      <div data-panel="2" hidden><div class="timeline"><div class="timeline-item"><strong>10:15 · Intervención iniciada</strong><p>Carlos Rojas</p></div><div class="timeline-item"><strong>09:00 · Orden asignada</strong><p>María Arias</p></div></div></div>
    </section>`;
  }
  function tablePanel(m) {
    const density=`<div class="spec-density" role="group" aria-label="Densidad de la tabla">
      <button type="button" data-action="density" data-value="field" aria-pressed="false">Estándar</button>
      <button type="button" data-action="density" data-value="compact" aria-pressed="true">Compacta</button></div>`;
    return `<section>${head('Carga de trabajo',density)}
      <div class="table-wrap" tabindex="0" role="region" aria-label="Carga por orden">
        <table class="table" data-density="compact">
          <thead><tr>${['Orden','Activo','Trabajo','Responsable','Estado','Horas'].map((x,i)=>`<th scope="col" class="${i===5?'numeric':''}">${x}</th>`).join('')}</tr></thead>
          <tbody>${orders.map((o,i)=>`<tr class="${i===0?style(m):''}"><td class="code">${o.id}</td><td class="asset-code">${o.code}</td><td>${o.task}</td><td>${o.who}</td><td>${badge(o.state)}</td><td class="numeric">${o.hours}</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </section>`;
  }
  function feedback(m) {
    return `<div class="spec-pair">
      <section>${head('Mensajes y listas vacías')}
        <div class="spec-feedback">
          <div class="toast ${m==='error'?'toast--error':'toast--success'} ${style(m)}">${icon(m==='error'?'alert':'circle-check')}<span>${m==='error'?'No se pudo guardar la intervención.':'Intervención guardada.'}</span></div>
          <div class="toast toast--warning ${style(m)}">${icon('offline')}<span>Sin conexión. Hay 2 cambios guardados en el dispositivo.</span></div>
          ${empty(m)}
        </div>
      </section>
      <section>${head('Diálogo y barra de acciones')}
        <div class="dialog ${style(m)}" role="group" aria-label="Ejemplo de confirmación">
          <div class="dialog-head"><h3>Iniciar trabajo</h3><span class="code">OT-1043</span></div>
          <div class="dialog-body"><p>¿Quieres iniciar la inspección del sello de la bomba <span class="asset-code">B-22</span>?</p>
          ${m==='error'?'<p class="field-error">Falta la autorización de trabajo.</p>':''}
          <div class="action-bar">${button(m,'dismiss','Volver') }${button(m,'start','Iniciar','primary','play')}</div></div>
        </div>
      </section>
    </div>`;
  }
  function group(m,all) {
    return `<article class="spec-set" data-state="${m}" aria-label="Estado ${modes[m]}">
      ${all?`<h2 class="spec-mode">${modes[m]}</h2>`:''}
      <section class="order-panel">
        ${m==='error'?`<div class="banner error sync-error" role="alert"><div><strong>No se pudo actualizar la lista.</strong><p>Última sincronización hace 8 min</p></div>${button('default','retry','Reintentar','secondary','retry')}</div>`:''}
        <div class="module-title"><div><h2>Órdenes de trabajo</h2><p class="sub">Planta Central · Turno de día</p></div>
        <span class="small muted">Datos de ejemplo</span></div>
        <div class="toolbar ${style(m)}">
          <label class="spec-search">${icon('search')}<input aria-label="Buscar orden o activo" type="search" placeholder="Buscar orden o activo" class="${style(m)}" ${off(m)}></label>
          <select aria-label="Filtrar por estado" class="${style(m)}" ${off(m)}><option value="">Todos los estados</option><option>En proceso</option><option>Asignada</option><option>Finalizada</option></select>
        </div>

        <div class="spec-results" aria-live="polite">${orders.slice(0,2).map(o=>orderCard(o,m)).join('')}</div>
      </section>
      <div class="spec-pair">${actionPanel(m)}${formPanel(m)}</div>
      ${tablePanel(m)}${feedback(m)}
    </article>`;
  }
  function showMode(m) {
    for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===m));
    canvas.innerHTML=(m==='all'?Object.keys(modes):[m]).map(x=>group(x,m==='all')).join('');
  }
  function filter(set) {
    const query=normalize(set.querySelector('input[type=search]').value);
    const state=set.querySelector('.toolbar select').value;
    const filtered=orders.slice(0,2).filter(o=>(!state||state===o.state)&&normalize([o.id,o.code,o.task,o.asset].join(' ')).includes(query));
    set.querySelector('.spec-results').innerHTML=filtered.map(o=>orderCard(o,set.dataset.state)).join('')||empty(set.dataset.state);
  }
  function message(text) {
    toast.textContent=text;
    toast.classList.add('visible');
    clearTimeout(message.timer);
    message.timer=setTimeout(()=>toast.classList.remove('visible'),3200);
  }
  function openSample(action) {
    const id=action.startsWith('open-')?action.slice(5):action==='start'?'OT-1043':'OT-1042';
    const order=orders.find(o=>o.id===id);
    const title={start:'Iniciar trabajo',pause:'Pausar trabajo',details:'Ficha del activo',cancel:'Cancelar orden'}[action]||(statusTone(order.state)==='assigned'?'Iniciar trabajo':'Registrar intervención');
    const form=title==='Registrar intervención'?'<label class="field">Trabajo realizado<textarea required>Inspección del circuito hidráulico.</textarea></label>':'';
    modal.innerHTML=`<div class="dialog-head"><h2 id="spec-title">${title}</h2><button type="button" class="btn btn--icon ghost" data-action="dismiss" aria-label="Cerrar">${icon('close')}</button></div>
      <div class="dialog-body"><div><strong class="code">${id}</strong><h3>${order.task}</h3><p class="sub"><span class="asset-code">${order.code}</span> · ${order.asset} · ${order.zone}</p></div>
      ${form}<p class="small muted">Ejemplo de interfaz. Los datos de planta no se modifican.</p>
      <div class="action-bar">${button('default','dismiss','Volver') }${action==='details'?'':button('default','confirm',title,action==='cancel'?'danger':'primary')}</div></div>`;
    modal.showModal();
  }
  document.querySelectorAll('[data-icon]').forEach(s=>s.innerHTML=icon(s.dataset.icon));
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.mode){showMode(b.dataset.mode);return}
    if(b.dataset.size){
      canvas.dataset.width=b.dataset.size;
      document.querySelectorAll('[data-size]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
      document.querySelector('.spec-viewport').scrollLeft=0;
      return;
    }
    const set=b.closest('.spec-set'),action=b.dataset.action;
    if(action==='retry'){
      set.querySelector('.sync-error').remove();message('Lista actualizada en la muestra');
    }else if(action==='density'){
      set.querySelector('table').dataset.density=b.dataset.value;
      set.querySelectorAll('[data-value]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
    }else if(action==='tab'||action==='navigation'){
      for(const el of b.parentElement.querySelectorAll('button')){
        el.classList.toggle('active',el===b);el.setAttribute('aria-pressed',String(el===b));
      }
      if(action==='tab')set.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==b.dataset.tab);
      else message('Vista de ejemplo · '+b.textContent.trim());
    }else if(action==='clear'){
      set.querySelector('input[type=search]').value='';
      set.querySelector('.toolbar select').value='';
      filter(set);set.querySelector('input[type=search]').focus();
    }else if(action==='dismiss'||action==='confirm'){
      if(modal.open)modal.close();
      message(action==='confirm'?'Acción confirmada en la muestra':'Sin cambios');
    }else if(action)openSample(action);
  });
  canvas.addEventListener('input',e=>{
    if(e.target.closest('.toolbar'))filter(e.target.closest('.spec-set'));
  });
  new ResizeObserver(([entry])=>{
    document.querySelector('.spec-width').textContent='Ancho de la vista · '+Math.round(entry.contentRect.width)+' px';
  }).observe(canvas);
  showMode('default');
})();
