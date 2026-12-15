// Shared by the application and the development catalogue.
const fastUpChips = (() => {
  const statuses = new Map();
  function group(tone, icon, labels) {
    for (const label of labels) statuses.set(label, {tone, icon});
  }
  group('assigned','clipboard',['Asignada']);
  group('active','clock',['En proceso','En prueba','Aceptado','Vinculado','En uso']);
  group('done','check',['Finalizada','Operativo','Pass','Revisado','Importado','Conectado','Activo','Operativa','Disponible','Aprobada','Entregada','Completado','Válida','Disponible sin conexión']);
  group('waiting','pause',['En espera de repuesto','En espera','Por revisar','Pendiente','Validado','Atención','En revisión']);
  group('waiting','clock',['Vencida','Vencido']);
  group('waiting','calendar',['Planificada']);
  group('waiting','pause',['No disponible']);
  group('waiting','package',['Por comprar']);
  group('waiting','offline',['Sin conexión']);
  group('error','alert',['Rechazado','Fail','Rechazada','Cancelada','Detenido','Detenida','Requiere revisión']);
  const priorityTones = new Map([['Alta','high'],['Media','medium'],['Baja','low']]);
  const legacy = {active:'blue',done:'green',waiting:'amber',error:'red',high:'priority-high',medium:'priority-normal',low:'priority-normal'};
  const toneOf = label => statuses.get(label)?.tone || 'pending';
  function chip(label,tone,icon,extra) {
    const text = String(label ?? '—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const classes = ['badge','chip','chip--'+tone,legacy[tone],extra].filter(Boolean).join(' ');
    return `<span class="${classes}">${fastUpIcon(icon)}${text}</span>`;
  }
  function badge(value,extra='') {
    const label = value==='Pass'?'Conforme':value==='Fail'?'Falla':value==='NA'?'No aplica':value;
    return chip(label,toneOf(value),statuses.get(value)?.icon || 'clipboard',extra);
  }
  function priority(value,extra='') {
    return chip(value,priorityTones.get(value)||'low',value==='Alta'?'chevrons':'flag',extra);
  }
  // A chip with an explicit tone, for values that are not statuses (for example stock below minimum).
  const tone=(label,name,icon='alert')=>chip(label,name,icon);
  return Object.freeze({badge,priority,tone,statusTone:toneOf});
})();
