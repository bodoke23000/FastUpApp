import { emptyState } from './domain.js';
import { passwordHash } from './auth.js';

// Demo dataset: "Envases del Maule S.A." (fictional PET packaging plant, Talca).
// Deterministic for a given `now`: a fixed-seed PRNG drives every choice and all
// dates are relative to `now`, so the demo always shows the last 12 months.
//
// Story rules (checked by test/seed.test.js):
// - IDs used by the database, journal and HTTP tests are unchanged (ot-244..248,
//   av-1/2, pump, compressor, bearing, seal, grease, pm-1, pm-2...), as are the
//   stock levels of REP-001..003. Domain scenario tests use test/fixture.js instead.
// - C-003 has been down about 9 days: OT-0247 needs 2 x REP-002 and there is 1.
// - B-014 runs with a standby pump (1+1): its failures never stopped the process,
//   so it has no downtime records. Its repeated bearing failures are the root-cause story.
// - The plant is closed on New Year's Day: no work, stops or orders on 1 January.
// - Only pm-1 is due now; every other plan falls due after its horizon.
// - Historical orders end at OT-0243 and historical requests at AV-0100, so the
//   showcase codes (OT-0244.., AV-0101..) continue the sequence. Historical order IDs
//   (ot-h0012...) sort after today's orders, so the list opens on current work.
// - Stock equals the sum of its movements (opening load, purchases, issues, one cycle count).

export const DEMO_PASSWORD='FastUp-Demo-2026!';
const HOUR=3600000,DAY=24*HOUR,SITE='plant-1';

function prng(seed){return ()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}

// [id, name, role, specialty, shift, hourly rate, available]
const PEOPLE=[
 ['admin','Administración','admin','','Día',0],
 ['supervisor','María Arias','supervisor','','Día',0],
 ['supervisor2','Javier Contreras','supervisor','','Noche',0],
 ['technician','Carlos Rojas','technician','Mecánica','Día',18000],
 ['tech2','Ana Soto','technician','Mecánica','Día',18000],
 ['tech3','Luis Muñoz','technician','Eléctrica','Día',20000],
 ['tech4','Felipe Navarro','technician','Eléctrica','Noche',20000],
 ['tech5','Camila Reyes','technician','Instrumentación','Día',21000],
 ['tech6','Diego Morales','technician','Mecánica','Noche',18000],
 ['tech7','Paula Vergara','technician','Lubricación','Día',16000],
 ['tech8','Matías Herrera','technician','Mecánica','Día',17000],
 ['tech9','Sebastián Tapia','technician','Neumática y refrigeración','Día',21000],
 ['tech10','Constanza Pérez','technician','Eléctrica','Día',20000,false],
 ['tech11','Tomás Riquelme','technician','Mecánica','Noche',17000],
 ['operator','Pedro Díaz','operator','','Día',0],
 ['operator2','Rosa Gutiérrez','operator','','Día',0],
 ['operator3','Héctor Silva','operator','','Día',0],
 ['operator4','Daniela Castro','operator','','Noche',0],
 ['operator5','Ignacio Lagos','operator','','Día',0],
 ['warehouse','Bodega Central','warehouse','','Día',0],
 ['warehouse2','Marcelo Ibáñez','warehouse','','Noche',0],
 ['manager','Jefatura','manager','','Día',0]
];
// Technicians by specialty, first choice first. tech10 is on leave today but worked during the year.
const CREWS={'Mecánica':['technician','tech2','tech8','tech6','tech11'],'Eléctrica':['tech3','tech4','tech10'],'Instrumentación':['tech5','tech3'],'Lubricación':['tech7','tech8'],'Neumática':['tech9','tech2'],'Refrigeración':['tech9','tech8']};
const LINE_OPERATOR={'line-1':'operator','line-2':'operator2','line-3':'operator3','line-4':'operator5','line-5':'operator'};

const LINES=[
 ['line-1','LIN-001','Línea 1 · Inyección de preformas','Nave A','Alta'],
 ['line-2','LIN-002','Línea 2 · Soplado PET','Nave B','Alta'],
 ['line-3','LIN-003','Línea 3 · Llenado y etiquetado','Nave B','Alta'],
 ['line-4','LIN-004','Línea 4 · Paletizado y despacho','Bodega de despacho','Media'],
 ['line-5','LIN-005','Servicios de planta','Sala de servicios','Alta']
];
// [id, code, name, equipment type, line, location, criticality, brand, model, meter (h), hours per month]
const SHOWCASE=[
 ['pump','B-014','Bomba centrífuga','Bomba','line-1','Sala de bombas','Alta','KSB','Etanorm 65-200',460,38],
 ['compressor','C-003','Compresor','Compresor','line-1','Sala de compresores','Alta','Atlas Copco','GA 55',480,40],
 ['belt','CT-002','Cinta transportadora','Transportador','line-1','Nave A · salida de preformas','Media','Interroll','Serie 1700',500,0],
 ['motor','M-008','Motor eléctrico','Motor','line-1','Nave A · Línea 1','Media','WEG','W22 15 kW',520,0],
 ['fan','V-006','Ventilador','Ventilador','line-1','Nave A · Extracción','Baja','Soler & Palau','HCT-71',540,0]
];
const EQUIPMENT=[
 ['iny-001','INY-001','Inyectora de preformas 1','Inyectora','line-1','Nave A','Alta','Husky','HyPET 300',31200,560],
 ['iny-002','INY-002','Inyectora de preformas 2','Inyectora','line-1','Nave A','Alta','Husky','HyPET 300',28750,560],
 ['mol-001','MOL-001','Molde de preformas 72 cavidades','Molde','line-1','Nave A','Alta','Husky','PCO 28 mm',0,0],
 ['ch-001','CH-001','Chiller de agua helada','Chiller','line-1','Patio técnico Nave A','Alta','Carrier','30RB 160',40100,600],
 ['des-001','DES-001','Secador de resina PET','Secador','line-1','Nave A','Media','Piovan','DPA 600',0,0],
 ['ali-001','ALI-001','Alimentador de resina','Alimentador','line-1','Nave A','Baja','Piovan','S50',0,0],
 ['sop-001','SOP-001','Sopladora rotativa','Sopladora','line-2','Nave B','Alta','Sidel','SBO 10',22400,540],
 ['sop-002','SOP-002','Sopladora lineal','Sopladora','line-2','Nave B','Media','Krones','Contiform S8',15800,420],
 ['c-004','C-004','Compresor de alta presión 40 bar','Compresor','line-2','Sala de compresores','Alta','Atlas Copco','ZD 2',25360,600],
 ['mol-002','MOL-002','Molde de soplado 1,5 L','Molde','line-2','Nave B','Media','Sidel','1,5 L petaloide',0,0],
 ['ct-003','CT-003','Transportador aéreo de botellas','Transportador','line-2','Nave B','Media','Interroll','Air conveyor',0,0],
 ['v-008','V-008','Ventilador de enfriamiento de moldes','Ventilador','line-2','Nave B','Baja','Soler & Palau','CMB-1240',0,0],
 ['lln-001','LLN-001','Llenadora rotativa 40 válvulas','Llenadora','line-3','Nave B · sala limpia','Alta','Krones','Modulfill',0,0],
 ['tap-001','TAP-001','Tapadora','Tapadora','line-3','Nave B · sala limpia','Alta','Arol','Euro PK',0,0],
 ['etq-001','ETQ-001','Etiquetadora sleeve','Etiquetadora','line-3','Nave B','Media','Krones','Contiroll',0,0],
 ['ins-001','INS-001','Inspector de nivel y tapa','Inspección','line-3','Nave B','Media','Heuft','Spectrum',0,0],
 ['cdf-001','CDF-001','Codificador inkjet','Codificador','line-3','Nave B','Baja','Videojet','1580',0,0],
 ['ct-004','CT-004','Cinta de botellas llenas','Transportador','line-3','Nave B','Media','Interroll','Serie 1700',0,0],
 ['b-015','B-015','Bomba de producto','Bomba','line-3','Nave B · sala de jarabes','Alta','Alfa Laval','LKH-20',0,0],
 ['m-011','M-011','Motor principal llenadora','Motor','line-3','Nave B · sala limpia','Alta','WEG','W22 22 kW',0,0],
 ['pal-001','PAL-001','Paletizadora robotizada','Paletizadora','line-4','Bodega de despacho','Alta','KUKA','KR 180 PA',0,0],
 ['env-001','ENV-001','Envolvedora stretch','Envolvedora','line-4','Bodega de despacho','Media','Robopac','Rotoplat 708',0,0],
 ['ct-005','CT-005','Transportador de cajas','Transportador','line-4','Bodega de despacho','Media','Interroll','RollerDrive',0,0],
 ['m-009','M-009','Motorreductor transportador','Motor','line-4','Bodega de despacho','Baja','SEW','R47 DRN',0,0],
 ['gra-001','GRA-001','Grúa horquilla eléctrica','Grúa horquilla','line-4','Bodega de despacho','Media','Toyota','8FBE20',6400,150],
 ['c-005','C-005','Compresor de respaldo','Compresor','line-5','Sala de compresores','Media','Atlas Copco','GA 37',21000,120],
 ['sec-001','SEC-001','Secador de aire refrigerativo','Secador','line-5','Sala de compresores','Media','Atlas Copco','FD 120',0,0],
 ['cal-001','CAL-001','Caldera de vapor','Caldera','line-5','Sala de calderas','Alta','Thermal','Pirotubular 1,5 t/h',12000,400],
 ['gen-001','GEN-001','Grupo electrógeno 500 kVA','Generador','line-5','Patio de servicios','Alta','Cummins','C500 D5',820,6],
 ['te-001','TE-001','Torre de enfriamiento','Torre de enfriamiento','line-5','Patio de servicios','Alta','BAC','Serie 3000',0,0],
 ['b-016','B-016','Bomba de torre de enfriamiento','Bomba','line-5','Patio de servicios','Alta','KSB','Etanorm 80-250',0,0],
 ['b-017','B-017','Bomba red de incendio','Bomba','line-5','Sala de bombas','Alta','KSB','Omega 100-250',0,0],
 ['v-007','V-007','Extractor de techo Nave B','Ventilador','line-5','Nave B · techo','Baja','Soler & Palau','HCT-90',0,0],
 ['m-010','M-010','Motor ventilador de torre','Motor','line-5','Patio de servicios','Media','WEG','W22 30 kW',0,0],
 ['trf-001','TRF-001','Transformador 1000 kVA','Transformador','line-5','Subestación','Alta','Rhona','1000 kVA 13,2 kV',0,0]
];

// Spare parts: [id, code, name, unit, bin, final stock, minimum, unit cost CLP]
const PARTS=[
 ['bearing','REP-001','Rodamiento 6205','un','A-02',12,5,18500],
 ['seal','REP-002','Sello mecánico','un','B-04',1,3,42000],
 ['grease','REP-003','Grasa multipropósito','kg','C-01',8,2,9500],
 ['belt-v','REP-004','Correa en V B-52','un','A-05',10,4,6500],
 ['contactor','REP-005','Contactor tripolar 40 A','un','E-01',3,2,38000],
 ['sensor','REP-006','Sensor inductivo M18 PNP','un','E-03',3,4,24500],
 ['heater','REP-007','Resistencia calefactora 1,5 kW','un','E-04',2,3,56000],
 ['thermocouple','REP-008','Termocupla tipo J','un','E-04',6,4,12000],
 ['hyd-filter','REP-009','Filtro hidráulico 10 µm','un','B-02',4,2,31000],
 ['hyd-oil','REP-010','Aceite hidráulico ISO 68','l','C-02',120,60,3200],
 ['solenoid','REP-011','Válvula solenoide 5/2 24 VDC','un','D-01',2,2,45000],
 ['air-filter','REP-012','Kit de filtros de compresor','un','B-06',1,1,128000],
 ['comp-oil','REP-013','Aceite sintético de compresor','l','C-03',40,20,9800],
 ['nozzle','REP-014','Boquilla de inyección','un','F-01',1,1,210000],
 ['vfd','REP-015','Variador de frecuencia 7,5 kW','un','E-06',1,1,690000],
 ['chain','REP-016','Cadena de rodillos ASA 60 (3 m)','un','A-07',3,2,47000],
 ['gear-oil','REP-017','Aceite de engranajes ISO 220','l','C-04',36,20,5400]
];
const PART_ASSETS={bearing:['pump','motor','b-015','b-016','m-010'],seal:['compressor','pump','b-015','b-016'],heater:['iny-001','iny-002','sop-001','sop-002'],nozzle:['iny-001','iny-002'],'air-filter':['compressor','c-004','c-005'],'comp-oil':['compressor','c-004','c-005']};

// Failure modes: title, diagnosis, activity, cause, failure code, specialty, work hours, parts
const MODES={
 bearing:['Vibración anormal','Rodamiento con desgaste avanzado','Reemplazo de rodamientos y alineación láser','Desgaste por fin de vida útil','MEC-RODAMIENTO','Mecánica',[2,5],[['bearing',2],['grease',0.5]]],
 seal:['Fuga por sello mecánico','Sello mecánico dañado','Cambio de sello mecánico y prueba de estanqueidad','Operación en seco','MEC-SELLO','Mecánica',[2,4],[['seal',1]]],
 belt:['Correa patinando','Correas en V cristalizadas','Reemplazo de juego de correas y tensado','Tensión inadecuada','MEC-CORREA','Mecánica',[1,2],[['belt-v',2]]],
 contactor:['Equipo no arranca','Contactor con contactos soldados','Reemplazo de contactor y revisión de tablero','Sobrecorriente','ELE-CONTACTOR','Eléctrica',[1,3],[['contactor',1]]],
 overheat:['Sobretemperatura en motor','Ventilación obstruida y aislamiento degradado','Limpieza, medición de aislamiento y reapriete de bornes','Suciedad acumulada','ELE-TEMPERATURA','Eléctrica',[2,4],[]],
 sensor:['Detención por falla de sensor','Sensor inductivo sin señal','Reemplazo de sensor y ajuste de distancia de detección','Golpe mecánico','INS-SENSOR','Instrumentación',[0.5,1.5],[['sensor',1]]],
 heater:['Zona de calefacción fuera de temperatura','Resistencia calefactora abierta','Reemplazo de resistencia y termocupla','Fin de vida útil','ELE-RESISTENCIA','Eléctrica',[2,4],[['heater',1],['thermocouple',1]]],
 hydraulic:['Pérdida de presión hidráulica','Filtro hidráulico colmatado y fuga en manguera','Cambio de filtro y manguera, relleno de aceite','Contaminación del aceite','MEC-HIDRAULICO','Mecánica',[2,5],[['hyd-filter',1],['hyd-oil',20]]],
 valve:['Falla de actuador neumático','Válvula solenoide con bobina quemada','Reemplazo de válvula solenoide','Humedad en aire comprimido','NEU-VALVULA','Neumática',[1,2],[['solenoid',1]]],
 airfilter:['Alta temperatura de descarga','Filtro de aire y separador saturados','Cambio de filtros y aceite','Mantención atrasada','MEC-FILTRO','Mecánica',[2,3],[['air-filter',1],['comp-oil',10]]],
 nozzle:['Preformas con defectos de llenado','Boquilla de inyección parcialmente obstruida','Desmontaje y cambio de boquilla','Degradación de resina','PRO-BOQUILLA','Mecánica',[2,4],[['nozzle',1]]],
 mold:['Preformas con rebaba','Insertos de cavidad con desgaste','Pulido de cavidades y cambio de anillos de cierre','Desgaste por ciclos','PRO-MOLDE','Mecánica',[3,6],[]],
 vfd:['Variador en falla','Variador con alarma de sobretensión en bus DC','Reemplazo de variador y parametrización','Transiente de red','ELE-VARIADOR','Eléctrica',[3,6],[['vfd',1]]],
 chain:['Transportador detenido por cadena','Cadena de rodillos elongada','Reemplazo de cadena y piñones, lubricación','Lubricación deficiente','MEC-CADENA','Mecánica',[2,4],[['chain',1],['grease',0.5]]],
 refrig:['Agua helada sobre setpoint','Baja carga de refrigerante por fuga en soldadura','Reparación de fuga y recarga de refrigerante','Vibración en línea de cobre','REF-FUGA','Refrigeración',[3,6],[]],
 lube:['Ruido en reductor','Nivel de aceite bajo en reductor','Relleno de aceite y cambio de retén','Retén desgastado','MEC-LUBRICACION','Lubricación',[1,2],[['gear-oil',4]]],
 label:['Etiquetas desalineadas','Rodillo de arrastre desgastado y fotocelda descalibrada','Cambio de rodillo y calibración de fotocelda','Desgaste','PRO-ETIQUETA','Instrumentación',[1,3],[['sensor',1]]],
 vision:['Rechazos falsos en inspección','Lente sucio e iluminación degradada','Limpieza, cambio de iluminador y recalibración','Ambiente con polvo','INS-VISION','Instrumentación',[1,2],[]],
 inkjet:['Código ilegible en botella','Cabezal inkjet obstruido','Limpieza de cabezal y cambio de filtro de tinta','Tinta fuera de viscosidad','INS-CODIFICADOR','Instrumentación',[1,2],[]],
 burner:['Caldera bloqueada por falla de llama','Electrodo de ignición sucio','Limpieza de quemador y ajuste de combustión','Combustión incompleta','TER-QUEMADOR','Mecánica',[2,4],[]],
 battery:['Equipo no arranca','Batería sulfatada','Reemplazo de batería y prueba de carga','Fin de vida útil','ELE-BATERIA','Eléctrica',[0.5,1.5],[]]
};
const MODES_BY_TYPE={'Bomba':['bearing','seal','overheat','contactor'],'Compresor':['airfilter','bearing','valve','contactor'],'Transportador':['chain','bearing','sensor','lube'],'Motor':['bearing','overheat','contactor','vfd'],'Ventilador':['bearing','belt','overheat'],'Inyectora':['heater','hydraulic','nozzle','sensor','vfd'],'Molde':['mold'],'Chiller':['refrig','contactor','bearing'],'Secador':['heater','sensor','valve'],'Alimentador':['sensor','valve'],'Sopladora':['heater','valve','sensor','lube'],'Llenadora':['valve','sensor','lube','bearing'],'Tapadora':['sensor','lube','valve'],'Etiquetadora':['label','sensor','vfd'],'Inspección':['vision','sensor'],'Codificador':['inkjet'],'Paletizadora':['sensor','chain','vfd','valve'],'Envolvedora':['sensor','chain','contactor'],'Grúa horquilla':['battery','hydraulic'],'Caldera':['burner','sensor','valve'],'Generador':['battery','contactor'],'Torre de enfriamiento':['bearing','belt','lube'],'Transformador':['overheat','contactor']};
// Showcase histories, in days ago: B-014 has a recurring bearing problem, C-003 already lost a seal.
const SCRIPTED={pump:[[330,'bearing'],[240,'seal'],[150,'bearing'],[95,'overheat'],[45,'bearing']],compressor:[[300,'airfilter'],[210,'valve'],[120,'seal']],'iny-002':[[310,'heater'],[205,'hydraulic'],[130,'heater'],[60,'nozzle']]};
const FAILURES={Alta:[3,4],Media:[2,3],Baja:[1,2]};
const REJECTED=[['Ruido en cinta al partir','Ruido normal de arranque; sin hallazgos en inspección'],['Olor a quemado cerca del tablero','Revisión termográfica sin puntos calientes'],['Botellas caídas en transportador','Ajuste de guías por operador; no requiere mantenimiento'],['Luz de alarma encendida','Alarma de cambio de formato, operación normal'],['Goteo bajo la máquina','Condensación normal; sin fuga'],['Vibración en baranda','Estructura no pertenece al equipo; derivado a obras civiles'],['Pantalla HMI lenta','Problema de red informado a TI'],['Equipo hace ruido','Duplicado de aviso ya atendido']];

// Preventive plans: id, asset, name, interval days (0 = by meter), specialty, hours, parts, planned stop hours, days until next due, priority
const PLANS=[
 ['pm-iny-001','iny-001','Mantención preventiva mensual inyectora 1',30,'Mecánica',4,[['hyd-filter',1]],6,12,'Alta'],
 ['pm-iny-002','iny-002','Mantención preventiva mensual inyectora 2',30,'Mecánica',4,[['hyd-filter',1]],6,16,'Alta'],
 ['pm-sop-001','sop-001','Inspección y lubricación sopladora rotativa',30,'Mecánica',3,[['grease',1]],4,9,'Alta'],
 ['pm-ch-001','ch-001','Limpieza de condensador y revisión de carga del chiller',90,'Refrigeración',4,[],4,40,'Media'],
 ['pm-lln-001','lln-001','Lubricación general llenadora',30,'Lubricación',2,[['grease',1],['gear-oil',2]],2,15,'Alta'],
 ['pm-cal-001','cal-001','Inspección mensual de caldera',30,'Mecánica',3,[],3,14,'Alta'],
 ['pm-gen-001','gen-001','Prueba de grupo electrógeno con carga',30,'Eléctrica',1.5,[],0,11,'Media'],
 ['pm-pal-001','pal-001','Revisión de paletizadora robotizada',60,'Mecánica',3,[],3,30,'Media'],
 ['pm-ct-002','belt','Lubricación de cinta CT-002',30,'Lubricación',1,[['grease',0.5]],0,17,'Media'],
 ['pm-trf-001','trf-001','Termografía de transformador y tableros',180,'Eléctrica',3,[],0,90,'Media'],
 ['pm-te-001','te-001','Limpieza y tratamiento de torre de enfriamiento',30,'Mecánica',3,[],0,8,'Media'],
 ['pm-c-004','c-004','Cambio de filtros y aceite compresor de alta presión',0,'Mecánica',4,[['air-filter',1],['comp-oil',10]],4,0,'Alta']
];

export function seedData(demo=true,now=new Date()){
 const s=emptyState(),T=+now,iso=ms=>new Date(ms).toISOString(),ago=h=>iso(T-h*HOUR),future=h=>iso(T+h*HOUR);
 const r=(kind,id,data)=>{const x={id,siteId:SITE,version:1,createdAt:ago(72),...data};s[kind].push(x);return x;};
 r('sites',SITE,{name:demo?'Envases del Maule S.A. · Planta Talca':'Planta principal',currency:'CLP',timezone:'America/Santiago'});
 if(!demo)return {state:s,accounts:[{id:'admin',email:process.env.BOOTSTRAP_EMAIL?.toLowerCase(),passwordHash:passwordHash(process.env.BOOTSTRAP_PASSWORD),profile:{name:'Administrador',role:'admin',siteIds:[SITE],hourlyRate:0,available:true,specialty:'',shift:'Día'}}]};

 const random=prng(20261214),between=(a,b)=>a+random()*(b-a),pick=list=>list[Math.floor(random()*list.length)];
 const quarter=h=>Math.max(0.25,Math.round(h*4)/4),minute5=ms=>Math.round(ms/300000)*300000;
 const hash=passwordHash(DEMO_PASSWORD);
 const accounts=PEOPLE.map(([id,name,role,specialty,shift,hourlyRate,available=true])=>({id,email:`${id}@fastup.local`,passwordHash:hash,profile:{name,role,siteIds:[SITE],hourlyRate,available,specialty,shift}}));
 const rate=Object.fromEntries(PEOPLE.map(p=>[p[0],p[5]]));

 // Assets
 LINES.forEach(([id,code,name,location,criticality])=>r('assets',id,{code,name,location,equipmentType:'Línea',criticality,status:'Operativo',parentId:null,brand:'',model:'',serial:'',meter:0,unit:'h',operatingHours:0,operatingSchedule:'Turnos día / noche',createdAt:iso(T-400*DAY)}));
 const stopped=new Set(['compressor','iny-002','etq-001','sop-002']);
 [...SHOWCASE,...EQUIPMENT].forEach(([id,code,name,equipmentType,parentId,location,criticality,brand,model,meter],i)=>r('assets',id,{code,name,location,equipmentType,criticality,status:stopped.has(id)?'Detenido':'Operativo',parentId,brand,model,serial:`SN-${100+i}`,meter,effectiveMeter:meter,unit:'h',operatingHours:0,operatingSchedule:id==='pump'?'Continuo, con bomba de respaldo 1+1':parentId==='line-5'?'Continuo 24/7':'Dos turnos, lunes a sábado',manual:'',warrantyUntil:null,commissionedAt:iso(T-(900+i*37)*DAY).slice(0,10),createdAt:iso(T-400*DAY)}));
 const asset=Object.fromEntries(s.assets.map(a=>[a.id,a]));

 // Bookkeeping for overlaps: technician hours and asset downtime never overlap.
 const busy=new Map(),stops=new Map();
 const overlaps=(list,a,b)=>(list||[]).some(([x,y])=>x<b&&y>a);
 const book=(map,key,a,b)=>{if(!map.has(key))map.set(key,[]);map.get(key).push([a,b]);};
 const holiday=(a,b)=>{for(let y=new Date(a).getUTCFullYear();y<=new Date(b).getUTCFullYear();y++){const j=Date.UTC(y,0,1);if(a<j+DAY&&b>j)return true;}return false;};
 const crew=(specialty,a,b,n)=>{const chosen=[];for(const id of [...CREWS[specialty]].sort(()=>random()-0.5))if(chosen.length<n&&!overlaps(busy.get(id),a,b))chosen.push(id);return chosen;};
 // Finds the first slot from `start` where the crew is free and New Year's Day is untouched.
 const slot=(specialty,start,hours,n,span=hours)=>{let a=start;for(let i=0;i<200;i++,a+=2*HOUR){const b=a+hours*HOUR;if(holiday(a-HOUR,a+span*HOUR+2*HOUR))continue;const who=crew(specialty,a,b,n);if(who.length)return {a,b,who};}throw Error('No technician slot available');};

 // Today's open work (created further down) is booked first so the history never collides with it.
 const c003Since=9*24+5;
 [['tech2',c003Since-1,c003Since-3.5],['tech3',30,28],['tech8',28,25],['tech6',5,1.5],['tech9',21,19]].forEach(([id,a,b])=>book(busy,id,T-a*HOUR,T-b*HOUR));
 [['compressor',c003Since],['iny-002',31],['sop-002',5],['etq-001',3]].forEach(([id,h])=>book(stops,id,T-h*HOUR,T+DAY));
 // Build the year as events, then number orders and requests chronologically.
 const events=[];
 for(const [id,,,type,parentId,,criticality] of [...SHOWCASE,...EQUIPMENT]){
  const scripted=SCRIPTED[id];
  if(scripted){scripted.forEach(([days,mode])=>events.push({kind:'failure',assetId:id,parentId,mode,at:T-days*DAY+between(-6,6)*HOUR}));continue;}
  const [lo,hi]=FAILURES[criticality],count=id==='b-017'?1:lo+Math.floor(random()*(hi-lo+1)),span=(355-13)/count;
  for(let k=0;k<count;k++)events.push({kind:'failure',assetId:id,parentId,mode:pick(MODES_BY_TYPE[type]),at:T-(13+span*k+between(0.15,0.85)*span)*DAY});
 }
 for(const plan of [['pm-1','pump','Inspección mensual de bomba',30,'Mecánica',2,[['grease',0.25]],0,2,'Media'],...PLANS]){
  const [id,assetId,,interval,,,,,daysAhead]=plan;
  if(interval)for(let due=T+daysAhead*DAY-interval*DAY;due>=T-360*DAY;due-=interval*DAY)if(due<=T-13*DAY)events.push({kind:'preventive',plan,assetId,at:due});
 }
 // Meter-based plan for C-004: work when the hour meter crossed each 2000 h milestone.
 {const a=asset['c-004'],perDay=600/30,start=a.meter-345*perDay;for(let m=Math.ceil(start/2000)*2000;m<=a.meter-14*perDay;m+=2000)events.push({kind:'preventive',plan:PLANS.at(-1),assetId:'c-004',at:T-(a.meter-m)/perDay*DAY-10*DAY,token:`null|${m}`});}
 for(let i=0;i<REJECTED.length;i++){const a=pick(EQUIPMENT);events.push({kind:'rejected',assetId:a[0],parentId:a[4],at:T-between(20,350)*DAY,text:REJECTED[i]});}
 for(const e of events){while(holiday(e.at-DAY,e.at+5*DAY))e.at+=DAY;if(e.kind!=='preventive')e.request=e.kind==='rejected'||random()<0.7;}
 events.sort((x,y)=>x.at-y.at);
 const orderCount=events.filter(e=>e.kind!=='rejected').length,requestCount=events.filter(e=>e.request).length;
 let nextOrder=244-orderCount,nextRequest=100-requestCount,intervention=0,stop=0;
 const issues=[];
 const work=(order,who,a,b,hours,fields)=>who.forEach(id=>{book(busy,id,a,b);r('interventions',`iv-${++intervention}`,{orderId:order.id,authorId:id,symptom:'',causeConfirmed:!!fields.cause,startedAt:iso(a),endedAt:iso(b),hours,rateSnapshot:rate[id],occurredAt:iso(b),createdAt:iso(b),...fields});});
 const downtime=(assetId,a,b,planned,reason,orderId,by)=>{book(stops,assetId,a,b);r('downtime',`dt-${++stop}`,{assetId,startedAt:iso(a),endedAt:iso(b),planned,reason,orderIds:[orderId],by,closedBy:by==='supervisor2'?'supervisor2':'supervisor',returnNote:planned?'Intervención programada terminada; equipo entregado a producción':'Equipo probado y entregado a producción',createdAt:iso(a)});};
 const night=ms=>{const h=(new Date(ms).getUTCHours()+21)%24;return h<7||h>=23;};// Chile (UTC-3)
 const nextCode=(prefix,n)=>`${prefix}-${String(n).padStart(4,'0')}`;

 for(const e of events){
  const a=asset[e.assetId],t0=minute5(e.at),operator=night(t0)?'operator4':LINE_OPERATOR[a.parentId];
  let request=null;
  if(e.request){const n=nextRequest++;request=r('requests',`req-${String(n).padStart(4,'0')}`,{code:nextCode('AV',n),assetId:a.id,description:e.kind==='rejected'?e.text[0]:`${MODES[e.mode][0]} en ${a.code}`,condition:e.kind==='rejected'?'Operando con anomalía':a.id==='pump'?'Operando con anomalía':'Equipo detenido',requesterId:operator,status:e.kind==='rejected'?'Rechazado':'Aceptado',orderId:null,resolution:e.kind==='rejected'?e.text[1]:null,reviewedBy:night(t0)?'supervisor2':'supervisor',reviewedAt:iso(t0+2*HOUR),occurredAt:iso(t0),createdAt:iso(t0)});}
  if(e.kind==='rejected')continue;
  const n=nextOrder++,lead=night(t0)?'supervisor2':'supervisor';
  const order=r('orders',`ot-h${String(n).padStart(4,'0')}`,{code:nextCode('OT',n),assetId:a.id,status:'Finalizada',requestIds:request?[request.id]:[],parentOrderId:null,urgency:'Normal',templateId:null,templateVersion:null,tasks:[],checks:[],handover:[],clearanceRequired:false,hazard:'',clearance:null,assignmentReason:'Asignación por especialidad',createdBy:lead,occurredAt:iso(t0),createdAt:iso(t0+15*60000)});
  if(request)request.orderId=order.id;
  let end;
  if(e.kind==='failure'){
   const [title,diagnosis,activity,cause,failureCode,specialty,[h0,h1],parts]=MODES[e.mode];
   const hours=quarter(between(h0,h1)),waitsForParts=['vfd','heater','nozzle'].includes(e.mode)&&random()<0.35,wait=waitsForParts?between(20,60):0;
   const team=hours>=3&&random()<0.5?2:1,start=t0+between(0.4,1.5)*HOUR,first=slot(specialty,start,waitsForParts?1:hours,team,hours+wait+2);
   const backup=a.id==='pump'?' Operó bomba de respaldo durante la intervención.':'';
   if(waitsForParts){work(order,[first.who[0]],first.a,first.a+HOUR,1,{diagnosis,activity:`Diagnóstico; equipo en espera de repuesto.${backup}`,cause,failureCode});const repair=slot(specialty,first.a+(1+wait)*HOUR,hours,team);work(order,repair.who,repair.a,repair.b,hours,{diagnosis,activity:activity+'.'+backup,cause,failureCode});end=repair.b;order.technicianIds=[...new Set([first.who[0],...repair.who])];}
   else{work(order,first.who,first.a,first.b,hours,{diagnosis,activity:activity+'.'+backup,cause,failureCode});end=first.b;order.technicianIds=first.who;}
   for(const [part,qty] of parts)issues.push({part,qty:part==='seal'&&a.id==='compressor'?2:qty,at:first.a+15*60000,orderId:order.id});
   const priority=a.criticality==='Baja'?'Baja':a.id==='pump'?'Media':a.criticality;
   Object.assign(order,{title,type:'Correctiva',source:request?'Aviso':'Directa',priority,suggestedPriority:priority,priorityReason:'',impact:a.id==='pump'?'Sin detención':'Producción detenida',planId:null,dueAt:iso(t0+({Alta:8,Media:24,Baja:72}[a.criticality])*HOUR),plannedAt:iso(start),estimatedHours:hours});
   if(a.id!=='pump'&&!overlaps(stops.get(a.id),t0,end+15*60000))downtime(a.id,t0,end+15*60000,false,title,order.id,operator);
  }else{
   const [planId,,name,,specialty,hours,parts,stopHours,,priority]=e.plan;
   const start=Math.min(e.at+(random()<0.8?-(hours+between(2,26)):between(24,60))*HOUR,T-(hours+4)*HOUR),s0=slot(specialty,minute5(start),hours,1,hours+1);
   const finding=random()<0.12;
   work(order,s0.who,s0.a,s0.b,hours,{diagnosis:finding?'Desgaste leve detectado; se deja en observación':'Equipo en condición normal',activity:`${name} según pauta.`,cause:'',failureCode:''});
   for(const [part,qty] of parts)issues.push({part,qty,at:s0.a+10*60000,orderId:order.id});
   end=s0.b;order.technicianIds=s0.who;
   Object.assign(order,{title:name,type:'Preventiva',source:'Plan',priority,suggestedPriority:priority,priorityReason:'',impact:'Sin detención',planId,scheduleToken:e.token||`${iso(minute5(e.at))}|null`,dueAt:iso(minute5(e.at)),plannedAt:iso(minute5(e.at)),estimatedHours:hours});
   if(stopHours&&!overlaps(stops.get(a.id),s0.a-15*60000,end+15*60000))downtime(a.id,s0.a-15*60000,end+15*60000,true,`Mantención preventiva: ${name}`,order.id,'supervisor');
  }
  order.leadId=order.technicianIds[0];
  order.acceptance={passed:true,note:'Prueba en operación normal satisfactoria',by:order.leadId,at:iso(end+20*60000)};
  order.testHistory=[structuredClone(order.acceptance)];order.completedAt=iso(end+30*60000);
 }

 // Current work (the showcase scenario). The first five orders keep their IDs for the tests.
 const order=(id,code,assetId,title,status,priority,techs,due,extra={})=>r('orders',id,{code,assetId,title,status,priority,type:'Correctiva',source:'Aviso',requestIds:[],planId:null,parentOrderId:null,technicianIds:techs,leadId:techs[0]||null,dueAt:due,plannedAt:ago(2),estimatedHours:2,templateId:null,templateVersion:null,tasks:[],checks:[],handover:[],clearanceRequired:false,hazard:'',clearance:null,acceptance:null,createdBy:'supervisor',occurredAt:ago(24),...extra});
 order('ot-244','OT-0244','fan','Limpieza y revisión','Asignada','Baja',['tech2'],future(40),{createdAt:ago(12*24)});
 order('ot-245','OT-0245','motor','Ruido intermitente','Registrada','Media',[],future(30),{createdAt:ago(11*24)});
 order('ot-246','OT-0246','belt','Ajuste de tensión','Asignada','Media',['technician'],future(20),{createdAt:ago(10*24)});
 order('ot-247','OT-0247','compressor','Reemplazo de sello','En espera de repuesto','Alta',['tech2'],ago(6*24),{requestIds:['req-0100'],impact:'Producción detenida',blocker:'REP-002 Sello mecánico: se requieren 2 un (lado acople y lado opuesto) y hay 1 en bodega. OC-4590 en tránsito.',plannedAt:ago(c003Since-1),occurredAt:ago(c003Since),createdAt:ago(c003Since-0.5)});
 order('ot-248','OT-0248','pump','Vibración en rodamiento','En proceso','Alta',['technician'],future(5));
 order('ot-249','OT-0249','iny-002','Zona 4 del husillo sin calefacción','En proceso','Alta',['tech3','tech8'],ago(23),{impact:'Producción detenida',source:'Directa',plannedAt:ago(30),occurredAt:ago(31),createdAt:ago(30.5),assignmentReason:'Falla eléctrica con desmontaje mecánico'});
 order('ot-250','OT-0250','etq-001','Etiquetas desalineadas, línea detenida','Registrada','Alta',[],future(5),{requestIds:['av-3'],impact:'Producción detenida',plannedAt:ago(2.5),occurredAt:ago(3),createdAt:ago(2.5)});
 order('ot-251','OT-0251','sop-002','Cambio de formato 500 ml a 1,5 L y ajuste de moldes','En proceso','Media',['tech6'],future(3),{type:'Mejora',source:'Directa',plannedAt:ago(5),occurredAt:ago(5),createdAt:ago(26)});
 order('ot-252','OT-0252','ch-001','Inspección termográfica del tablero del chiller','Asignada','Media',['tech5'],future(48),{type:'Inspección',source:'Directa',plannedAt:future(20),createdAt:ago(40)});
 order('ot-253','OT-0253','lln-001','Fuga en válvula de llenado N° 12','En prueba','Media',['tech9'],future(10),{plannedAt:ago(21),occurredAt:ago(22),createdAt:ago(21.5)});
 order('ot-254','OT-0254','pal-001','Sensor de presencia de pallet intermitente','Registrada','Baja',[],future(96),{source:'Directa',createdAt:ago(18)});
 order('ot-255','OT-0255','cal-001','Revisión de quemador por hollín en chimenea','Asignada','Media',['tech11'],ago(6),{source:'Directa',plannedAt:ago(30),createdAt:ago(52)});
 order('ot-256','OT-0256','c-005','Revisión de compresor de respaldo por mayor carga (C-003 detenido)','Asignada','Media',['tech2'],future(24),{type:'Inspección',source:'Directa',plannedAt:future(6),createdAt:ago(8*24)});
 // Spare-part requests: C-003 waits for a purchase, INY-002 got its parts, one rejected, one pending for the demo.
 const partRequest=(id,code,orderId,assetId,partId,quantity,unit,note,requesterId,occurredAt,status,decision=null,extra={})=>r('partRequests',id,{code,orderId,assetId,partId,quantity,unit,note,requesterId,status,decision,reservationId:null,needsPurchase:false,occurredAt,createdAt:occurredAt,...extra});
 partRequest('sr-1','SR-0001','ot-247','compressor','seal',2,'un','Sellos lado acople y lado opuesto; el compresor queda detenido hasta cambiarlos.','tech2',ago(c003Since-1),'Aprobada',{by:'supervisor',at:ago(c003Since-2),note:'Hay 1 en bodega; se compran 2 con OC-4590.'},{needsPurchase:true});
 for(const [id,code,partId,note] of [['sr-2','SR-0002','heater','Resistencia zona 4 abierta.'],['sr-3','SR-0003','thermocouple','Termocupla zona 4 con lectura errática.']]){
  const res=r('reservations','res-'+id,{partId,orderId:'ot-249',quantity:0,status:'Consumida',by:'supervisor2',partRequestId:id,createdAt:ago(29)});
  partRequest(id,code,'ot-249','iny-002',partId,1,'un',note,'tech3',ago(29.25),'Aprobada',{by:'supervisor2',at:ago(29)},{reservationId:res.id});
 }
 partRequest('sr-4','SR-0004','ot-253','lln-001','solenoid',2,'un','Dos de respaldo para dejar en la línea.','tech9',ago(20.25),'Rechazada',{by:'supervisor',at:ago(20),note:'Ya se entregó 1 para la válvula 12; el respaldo queda en bodega.'});
 partRequest('sr-5','SR-0005','ot-248','pump','bearing',2,'un','Rodamientos lado bomba y lado motor; vibración sobre el límite.','technician',ago(1.5),'Pendiente');
 r('notices','notice-5',{title:'Solicitud de repuesto',body:'SR-0005 · OT-0248: 2 un REP-001 Rodamiento 6205',targetRole:'supervisor',orderId:'ot-248',ackBy:[]});
 // Assignment history for current work. OT-0249 shows a reassignment: a mechanic joins the electrician.
 for(const o of s.orders.filter(o=>!o.completedAt&&o.technicianIds.length)){
  const at=Date.parse(o.createdAt)+20*60000,by=night(at)?'supervisor2':'supervisor';
  o.assignmentHistory=o.id==='ot-249'
   ?[{at:ago(30.25),by:'supervisor2',technicianIds:['tech3'],leadId:'tech3',previousLeadId:null,added:['tech3'],removed:[],reason:'Falla eléctrica en calefacción del husillo'},
     {at:ago(28.25),by:'supervisor2',technicianIds:['tech3','tech8'],leadId:'tech3',previousLeadId:'tech3',added:['tech8'],removed:[],reason:'Se suma mecánico para desmontar la cubierta del husillo'}]
   :[{at:iso(Math.min(at,T)),by,technicianIds:o.technicianIds,leadId:o.leadId,previousLeadId:null,added:o.technicianIds,removed:[],reason:o.assignmentReason||'Asignación inicial'}];
  o.assignmentReason=o.assignmentHistory.at(-1).reason;
 }
 const open=(orderId,authorId,startH,endH,diagnosis,activity,extra={})=>r('interventions',`iv-${++intervention}`,{orderId,authorId,diagnosis,activity,symptom:'',cause:extra.cause||'',causeConfirmed:!!extra.cause,failureCode:extra.failureCode||'',startedAt:ago(startH),endedAt:ago(endH),hours:startH-endH,rateSnapshot:rate[authorId],occurredAt:ago(endH),createdAt:ago(endH)});
 open('ot-247','tech2',c003Since-1,c003Since-3.5,'Fuga de aceite por ambos sellos mecánicos del eje principal','Desmontaje, diagnóstico y solicitud de 2 sellos REP-002',{cause:'Desgaste por fin de vida útil',failureCode:'MEC-SELLO'});
 open('ot-249','tech3',30,28,'Resistencia de zona 4 abierta y termocupla con lectura errática','Medición de resistencias y reemplazo de resistencia y termocupla',{cause:'Fin de vida útil',failureCode:'ELE-RESISTENCIA'});
 open('ot-249','tech8',28,25,'Cubierta del husillo con pernos agripados','Desmontaje y montaje de cubiertas para acceso eléctrico');
 open('ot-251','tech6',5,1.5,'Cambio de formato en curso','Montaje de moldes 1,5 L y ajuste de guías');
 open('ot-253','tech9',21,19,'Junta de válvula de llenado 12 deteriorada','Cambio de válvula y junta; en prueba con producción',{cause:'Desgaste',failureCode:'NEU-VALVULA'});
 issues.push({part:'heater',qty:1,at:T-28.5*HOUR,orderId:'ot-249'},{part:'thermocouple',qty:1,at:T-28.5*HOUR,orderId:'ot-249'},{part:'solenoid',qty:1,at:T-20.5*HOUR,orderId:'ot-253'});

 r('requests','req-0100',{code:'AV-0100',assetId:'compressor',description:'Fuga de aceite y alarma de temperatura en compresor C-003',condition:'Equipo detenido',requesterId:'operator',status:'Aceptado',orderId:'ot-247',resolution:null,reviewedBy:'supervisor',reviewedAt:ago(c003Since-0.5),occurredAt:ago(c003Since),createdAt:ago(c003Since)});
 r('requests','av-1',{code:'AV-0101',assetId:'pump',description:'Vibración y ruido en bomba durante operación',condition:'Operando con anomalía',requesterId:'operator',status:'Por revisar',orderId:null,occurredAt:ago(1)});
 r('requests','av-2',{code:'AV-0102',assetId:'pump',description:'Segundo aviso de vibración en la misma bomba',condition:'Operando con anomalía',requesterId:'operator',status:'Por revisar',orderId:null,occurredAt:ago(0.5)});
 r('requests','av-3',{code:'AV-0103',assetId:'etq-001',description:'Etiquetas salen desalineadas y la línea se detiene',condition:'Equipo detenido',requesterId:'operator3',status:'Aceptado',orderId:'ot-250',resolution:null,reviewedBy:'supervisor',reviewedAt:ago(2.5),occurredAt:ago(3),createdAt:ago(3)});
 r('requests','av-4',{code:'AV-0104',assetId:'ct-004',description:'Ruido metálico en cinta de botellas llenas',condition:'Operando con anomalía',requesterId:'operator3',status:'Por revisar',orderId:null,occurredAt:ago(2),createdAt:ago(2)});

 // Open stops: C-003 about 9 days, INY-002 since yesterday, SOP-002 planned changeover, ETQ-001 just now.
 r('downtime','stop-1',{assetId:'compressor',startedAt:ago(c003Since),endedAt:null,planned:false,reason:'Fuga en sello',orderIds:['ot-247'],by:'operator',createdAt:ago(c003Since)});
 r('downtime','stop-2',{assetId:'iny-002',startedAt:ago(31),endedAt:null,planned:false,reason:'Zona de calefacción fuera de temperatura',orderIds:['ot-249'],by:'operator4',createdAt:ago(31)});
 r('downtime','stop-3',{assetId:'sop-002',startedAt:ago(5),endedAt:null,planned:true,reason:'Cambio de formato programado',orderIds:['ot-251'],by:'supervisor',createdAt:ago(5)});
 r('downtime','stop-4',{assetId:'etq-001',startedAt:ago(3),endedAt:null,planned:false,reason:'Etiquetas desalineadas',orderIds:['ot-250'],by:'operator3',createdAt:ago(3)});

 // Stock: replay every issue in time order, buying when a part would run out or falls
 // below its minimum, then one cycle count 12 days ago lands on today's stock.
 const parts=Object.fromEntries(PARTS.map(([id,code,name,unit,bin,stock,minStock,cost])=>[id,r('parts',id,{code,name,unit,bin,stock,minStock,cost,currency:'CLP',assetIds:PART_ASSETS[id]||[],createdAt:iso(T-400*DAY)})]));
 const moves=[];let po=4400;
 const move=(part,type,quantity,at,fields)=>moves.push({partId:part,type,quantity:Math.round(quantity*100)/100,at,...fields});
 const level=Object.fromEntries(PARTS.map(p=>[p[0],0])),pending=[];
 const refill=p=>Math.max(parts[p].minStock*3,parts[p].minStock+2);
 for(const p of PARTS){move(p[0],'receipt',refill(p[0]),T-365*DAY,{reason:'Carga de inventario inicial'});level[p[0]]=refill(p[0]);}
 for(const issue of issues.sort((x,y)=>x.at-y.at)){
  pending.sort((x,y)=>x.at-y.at);while(pending.length&&pending[0].at<=issue.at){const d=pending.shift();level[d.part]+=d.qty;move(d.part,'receipt',d.qty,d.at,{reason:`Recepción OC-${po++}`});}
  if(level[issue.part]<issue.qty){const qty=refill(issue.part)+issue.qty-level[issue.part];level[issue.part]+=qty;move(issue.part,'receipt',qty,issue.at-between(1,3)*DAY,{reason:`Compra urgente OC-${po++}`});}
  level[issue.part]-=issue.qty;move(issue.part,'issue',issue.qty,issue.at,{orderId:issue.orderId,reason:'Entrega a OT'});
  if(level[issue.part]<parts[issue.part].minStock&&!pending.some(d=>d.part===issue.part)){const at=issue.at+between(4,8)*DAY;if(at<T-12.5*DAY)pending.push({part:issue.part,qty:refill(issue.part)-level[issue.part],at});}
 }
 for(const d of pending){level[d.part]+=d.qty;move(d.part,'receipt',d.qty,d.at,{reason:`Recepción OC-${po++}`});}
 for(const p of PARTS){const diff=Math.round((p[5]-level[p[0]])*100)/100;const last=Math.max(...moves.filter(m=>m.partId===p[0]).map(m=>m.at));if(diff)move(p[0],'adjustment',Math.abs(diff),Math.max(T-12*DAY,last+HOUR),{direction:diff<0?-1:1,reason:'Ajuste por inventario cíclico'});}
 moves.sort((x,y)=>x.at-y.at).forEach((m,i)=>{const {at,...rest}=m,night_=night(at);r('movements',`mv-${i+1}`,{orderId:null,direction:null,returnAllocations:[],...rest,costSnapshot:parts[m.partId].cost,currency:'CLP',authorId:night_?'warehouse2':'warehouse',occurredAt:iso(minute5(at)),createdAt:iso(minute5(at))});});

 // Hour-meter readings, monthly, ending at the current meter value.
 let reading=0;
 for(const [id,,,,,,,,,meter,perMonth] of [...SHOWCASE,...EQUIPMENT]){if(!perMonth)continue;for(let k=11;k>=0;k--){const value=meter-k*perMonth,at=T-(k*30+10)*DAY;if(holiday(at,at+HOUR))continue;r('readings',`rd-${++reading}`,{assetId:id,value,effectiveValue:value,unit:'h',reset:false,reason:'',by:'tech7',occurredAt:iso(at),createdAt:iso(at)});}}

 // Verified runtime for the last six complete months, so MTBF can be calculated by month.
 let exposure=0;
 const month=new Date(T);
 for(let k=6;k>=1;k--){
  const from=Date.UTC(month.getUTCFullYear(),month.getUTCMonth()-k,1),to=Date.UTC(month.getUTCFullYear(),month.getUTCMonth()-k+1,1),scheduledHours=Math.round((to-from)/HOUR*6/7);
  for(const [id] of [...SHOWCASE,...EQUIPMENT]){const lost=(stops.get(id)||[]).reduce((n,[a,b])=>n+Math.max(0,Math.min(b,to)-Math.max(a,from))/HOUR,0);r('exposure',`ex-${++exposure}`,{assetId:id,from:iso(from),to:iso(to),runtimeHours:Math.max(0,Math.round((scheduledHours-lost)*10)/10),scheduledHours,source:'Registro de horómetro validado por supervisión',by:'supervisor',createdAt:iso(to+2*DAY)});}
 }

 // Plans: pm-1 is due now (scenario tests generate exactly that one); the rest fall due after their horizon.
 r('templates','inspection',{name:'Inspección mecánica',instructions:'Seguir el procedimiento autorizado del equipo.',tasks:[{id:'task-1',label:'Verificar condición general',type:'check',unit:'',min:null,max:null},{id:'task-2',label:'Registrar temperatura',type:'reading',unit:'°C',min:0,max:80}]});
 r('plans','pm-1',{name:'Inspección mensual de bomba',assetId:'pump',templateId:'inspection',mode:'fixed',intervalDays:30,intervalMeter:0,nextDue:future(48),nextMeter:null,active:true,horizonDays:7,priority:'Media'});
 r('plans','pm-2',{name:'Revisión compresor cada 500 h',assetId:'compressor',templateId:'inspection',mode:'floating',intervalDays:0,intervalMeter:500,nextDue:null,nextMeter:500,active:true,horizonDays:0,priority:'Alta'});
 for(const [id,assetId,name,intervalDays,,,,,daysAhead,priority] of PLANS){
  if(intervalDays)r('plans',id,{name,assetId,templateId:null,mode:'fixed',intervalDays,intervalMeter:0,nextDue:iso(minute5(T+daysAhead*DAY)),nextMeter:null,active:true,horizonDays:7,priority});
  else r('plans',id,{name,assetId,templateId:null,mode:'floating',intervalDays:0,intervalMeter:2000,nextDue:null,nextMeter:Math.ceil((asset[assetId].meter+1)/2000)*2000,active:true,horizonDays:0,priority});
 }

 r('notices','notice-1',{title:'Orden vencida',body:'OT-0247 está en espera de repuesto.',targetRole:'supervisor',orderId:'ot-247',ackBy:[]});
 r('notices','notice-2',{title:'Stock bajo',body:'REP-002: 1 un disponible; mínimo 3.',targetRole:'warehouse',orderId:null,ackBy:[]});
 r('notices','notice-3',{title:'Detención prolongada',body:'C-003 lleva 9 días detenido esperando REP-002. C-005 de respaldo cubre la demanda de aire.',targetRole:'manager',orderId:'ot-247',ackBy:[]});
 r('notices','notice-4',{title:'Stock bajo',body:'REP-006 y REP-007 bajo el mínimo.',targetRole:'warehouse',orderId:null,ackBy:[]});
 r('resources','tool-1',{category:'tool',name:'Medidor de vibraciones',assetId:null,reference:'HER-001',status:'Activo',holderId:null,note:'',dueAt:future(24*90)});
 r('resources','cal-1',{category:'calibration',name:'Calibración medidor de vibraciones',assetId:null,reference:'CAL-2026-01',status:'Activo',holderId:null,note:'Conservar certificado en archivo adjunto.',dueAt:future(24*30)});
 r('resources','tool-2',{category:'tool',name:'Cámara termográfica',assetId:null,reference:'HER-002',status:'Activo',holderId:'tech5',note:'',dueAt:future(24*200)});
 r('resources','tool-3',{category:'tool',name:'Alineador láser de ejes',assetId:null,reference:'HER-003',status:'Activo',holderId:null,note:'',dueAt:future(24*150)});
 return {state:s,accounts};
}
