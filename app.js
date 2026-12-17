/* =====================================================================
   Tablero de proyectos — Equipo ERP (Zubex)                 versión 2.1.0
   Estructura de este archivo:
     1. Catálogos y utilidades
     2. Cálculos (avance, fechas, atención, permisos)
     3. Datos: carga, guardado con control de versiones, tiempo real
     4. Notificaciones, ventanas emergentes y confirmaciones
     5. Vistas del tablero (tablero, cronograma, indicadores)
     6. Página de cada proyecto y sus ventanas emergentes
     7. Papelera, usuarios, sesión y arranque
   ===================================================================== */
(function(){
'use strict';

/* ===================== 1. Catálogos y utilidades ===================== */
const APP_VERSION='2.3.0';
const CFG=Object.assign({diasEstancado:15,diasPapelera:30,dominioUsuarios:'tablero-erp.local'},window.TABLERO_CONFIG||{});
const ESTADOS=[
  {k:'espera',l:'En espera',v:'--st-espera'},
  {k:'progreso',l:'En progreso',v:'--st-progreso'},
  {k:'terminado',l:'Terminado',v:'--st-terminado'},
  {k:'mejoras',l:'En mejora',v:'--st-mejoras'},
  {k:'mantenimiento',l:'En mantenimiento',v:'--st-mant'}
];
/* Estados posteriores al cierre: el proyecto ya terminó y se le da seguimiento */
const POST_EST=['mejoras','mantenimiento'];
const POST={
  mej:{k:'mej',key:'mejoras',estado:'mejoras',v:'--st-mejoras',uno:'mejora',varios:'mejoras',el:'la',un:'una',Uno:'Mejora',Varios:'Mejoras',abierto:'abierta',abiertos:'abiertas',cerrado:'cerrada',registrado:'registrada',pref:'j'},
  mant:{k:'mant',key:'mantenimientos',estado:'mantenimiento',v:'--st-mant',uno:'mantenimiento',varios:'mantenimientos',el:'el',un:'un',Uno:'Mantenimiento',Varios:'Mantenimientos',abierto:'abierto',abiertos:'abiertos',cerrado:'cerrado',registrado:'registrado',pref:'k'}
};
const MANT_T={bd:'Base de datos',falla:'Falla'};
const EST=Object.fromEntries(ESTADOS.map(e=>[e.k,e]));
const MOD_ESTADOS=ESTADOS.filter(e=>!POST_EST.includes(e.k));
const PRIO_L={alta:'Alta',media:'Media',baja:'Baja'};
const PRIO_R={alta:0,media:1,baja:2};
const SEC_L={pendiente:'Pendiente',curso:'En curso',hecha:'Hecha'};
const SEC_NEXT={pendiente:'curso',curso:'hecha',hecha:'pendiente'};
const SEC_C={pendiente:'--sec-pend',curso:'--sec-curso',hecha:'--sec-hecha'};
const TIPOS_BASE=['Automatización','Reporte','Aplicación','Portal','Mejora de proceso','Infraestructura'];
const VIEWS=['tablero','cronograma','indicadores'];
const DAY=86400000;
const SIN_RESP='Sin responsable';
const MAX_ADJ_MB=20,MAX_ADJ=MAX_ADJ_MB*1048576,BUCKET='adjuntos';
const COLS='id,data,version,editores,eliminado_en,eliminado_por,creado_por,creado_en,actualizado_en,actualizado_por';

const $=s=>document.querySelector(s);
const $$=(s,r)=>[...(r||document).querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const uid=pre=>pre+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const cssv=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const arr=x=>Array.isArray(x)?x:[];
const normTxt=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toLowerCase();
function fade(hex,a){const m=/^#?([0-9a-f]{6})$/i.exec(hex||'');if(!m)return hex;const n=parseInt(m[1],16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;}
function parseD(s){if(!s||typeof s!=='string')return null;const a=s.split('-').map(Number);if(a.length!==3||a.some(isNaN))return null;return new Date(a[0],a[1]-1,a[2]);}
function today(){const t=new Date();return new Date(t.getFullYear(),t.getMonth(),t.getDate());}
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
const todayIso=()=>iso(today());
function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function fmtD(s){const d=parseD(s);if(!d)return '—';const o={day:'numeric',month:'short'};if(d.getFullYear()!==new Date().getFullYear())o.year='numeric';return d.toLocaleDateString('es-MX',o);}
function fmtDL(s){const d=parseD(s);return d?d.toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'}):'—';}
function fmtDT(isoStr){const d=new Date(isoStr);if(isNaN(d))return '';return d.toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric'})+', '+d.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'});}
function ndays(a,b){return Math.max(0,Math.round((b-a)/DAY));}
function nd(n){return `${n} ${n===1?'día':'días'}`;}
function ago(isoStr){
  const d=new Date(isoStr);if(isNaN(d))return '';
  const n=Math.floor((Date.now()-d)/DAY);
  if(n<=0)return 'hoy';if(n===1)return 'ayer';return `hace ${nd(n)}`;
}
function fmtSize(b){b=+b||0;return b>1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';}
function extOf(n){const m=/\.([A-Za-z0-9]{1,5})$/.exec(n||'');return m?m[1].toUpperCase():'ARCH';}
function safeName(n){return String(n||'archivo').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(-80)||'archivo';}
function maxIso(list){const ds=list.map(parseD).filter(Boolean);return ds.length?iso(new Date(Math.max(...ds))):'';}
function minIso(list){const ds=list.map(parseD).filter(Boolean);return ds.length?iso(new Date(Math.min(...ds))):'';}
function uniqVals(vals){return [...new Set(vals.map(v=>(v||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));}
function storageMsg(err){
  const m=(err&&(err.message||err.error))||'';
  if(/row-level security|unauthorized|permission/i.test(m))return 'no tienes permiso para manejar archivos';
  if(/maximum allowed size|too large|413/i.test(m))return `pasa del tamaño máximo (${MAX_ADJ_MB} MB)`;
  if(/bucket not found/i.test(m))return 'falta crear el espacio de adjuntos en Supabase';
  if(/fetch|network/i.test(m))return 'no hay conexión con Supabase';
  return m||'error desconocido';
}
const ICON={
  edit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  chev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  sun:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  key:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M16 7l3 3M14 9l2 2"/></svg>',
  users:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  out:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
  ext:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  hist:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
};

/* ===================== Estado ===================== */
const S={
  rows:new Map(),          // id → {id,p,version,editores,eliminado_en,…}
  loaded:false,
  userId:null,userName:'',isAdmin:false,
  team:[],                 // [{id,usuario,nombre}]
  route:{name:'board',view:'tablero',id:null},
  lastBoard:'tablero',
  f:{q:'',resp:'',tipo:'',depto:'',sit:''},
  tlOpen:new Set(),        // proyectos abiertos en el cronograma
  tlModOpen:new Set(),     // módulos abiertos en el cronograma
  avOpen:new Set(),        // proyectos abiertos en la gráfica de avance
  avModOpen:new Set(),     // módulos abiertos en la gráfica de avance
  modOpen:new Set(),       // módulos abiertos en la página del proyecto
  hist:{id:null,rows:[],limit:30,loading:false,error:''},
  adjProjectId:null
};
let sb=null,channel=null,charts=[],loadTimer=null;

/* ===================== 2. Cálculos ===================== */
function estadoOf(o){return EST[o&&o.estado]?o.estado:'espera';}
const mods=p=>arr(p.modulos);
const getMod=(p,mid)=>mods(p).find(m=>m.id===mid);
const modDone=m=>estadoOf(m)==='terminado';
function closedP(p){const e=estadoOf(p);return e==='terminado'||(POST_EST.includes(e)&&!!parseD(p.fechaCierre));}
const postItems=(p,k)=>arr(p[POST[k].key]);
const openPost=(p,k)=>postItems(p,k).filter(m=>!m.cierre);
const openMej=p=>openPost(p,'mej');
const openMant=p=>openPost(p,'mant');
/* Estado que le toca a un proyecto cerrado según lo que tenga abierto: el mantenimiento manda sobre la mejora */
function postEstado(p){return openMant(p).length?'mantenimiento':(openMej(p).length?'mejoras':'terminado');}
function modProgress(m){if(modDone(m))return 100;const f=arr(m.fases);return f.length?Math.round(f.filter(x=>x.estado==='hecha').length/f.length*100):0;}
function units(p){
  const u=arr(p.fases).map(f=>f.estado==='hecha');
  mods(p).forEach(m=>{const f=arr(m.fases);if(f.length)u.push(...f.map(x=>x.estado==='hecha'||modDone(m)));else u.push(modDone(m));});
  return u;
}
function progress(p){if(closedP(p))return 100;const u=units(p);return u.length?Math.round(u.filter(Boolean).length/u.length*100):0;}
function allSecs(p){return arr(p.fases).concat(...mods(p).map(m=>arr(m.fases)));}
function fasesRef(p,scope){
  if(scope){const m=getMod(p,scope);if(!m)return null;if(!Array.isArray(m.fases))m.fases=[];return m.fases;}
  if(!Array.isArray(p.fases))p.fases=[];return p.fases;
}
function ageText(o,closed){
  const s=parseD(o.fechaInicio),c=parseD(o.fechaCierre);
  if(closed&&c)return s?`Cerrado ${fmtD(o.fechaCierre)}, ${nd(ndays(s,c))}`:`Cerrado ${fmtD(o.fechaCierre)}`;
  if(!s)return 'Sin iniciar';
  const n=ndays(s,today());return n===0?'Inició hoy':`Lleva ${nd(n)}`;
}
function monthKey(d){return d.getFullYear()*12+d.getMonth();}

/* Responsables */
function teamName(id){const t=S.team.find(x=>x.id===id);return t?(t.nombre||t.usuario):null;}
function matchTeam(txt){
  const n=normTxt(txt);if(!n)return null;
  return S.team.find(t=>normTxt(t.nombre)===n||normTxt(t.usuario)===n)||S.team.find(t=>normTxt((t.nombre||'').split(/\s+/)[0])===n)||null;
}
function resps(o){
  if(!o)return [];
  if(Array.isArray(o.responsables))return o.responsables.filter(r=>r&&r.id).map(r=>({id:r.id,nombre:teamName(r.id)||r.nombre||'Usuario',legacy:String(r.id).startsWith('txt:')}));
  const txt=String(o.responsable||'').trim();if(!txt)return [];
  const t=matchTeam(txt);
  return [t?{id:t.id,nombre:t.nombre||t.usuario}:{id:'txt:'+normTxt(txt),nombre:txt,legacy:true}];
}
function setResps(o,list){o.responsables=list.map(r=>({id:r.id,nombre:r.nombre}));delete o.responsable;}
function respText(o,fallback){const n=resps(o).map(r=>r.nombre);return n.length?n.join(', '):(fallback||'');}
function effResps(p,m){const r=m?resps(m):[];return r.length?r:resps(p);}
function contactoTxt(p){const c=p.contacto||{};return [c.nombre,c.departamento?`(${c.departamento})`:''].filter(Boolean).join(' ');}
function deptoOf(p){return ((p.contacto&&p.contacto.departamento)||'').trim();}
function fullName(p,m){return m?`${p.nombre||'Sin nombre'} › ${m.nombre||'Módulo'}`:(p.nombre||'Sin nombre');}
function userNameOf(id){return teamName(id)||(id&&id===S.userId?S.userName:'')||'Otra persona';}

/* Atención: bloqueados, sin movimiento y cierre tentativo vencido */
function sinMovDias(r){const t=new Date(r.actualizado_en||r.p.actualizado||Date.now());return Math.floor((Date.now()-t)/DAY);}
function isBlocked(p){return !closedP(p)&&!!(p.bloqueo&&p.bloqueo.activo);}
function isStale(r){const e=estadoOf(r.p);return (e==='progreso'||(POST_EST.includes(e)&&(openMej(r.p).length+openMant(r.p).length)>0))&&sinMovDias(r)>=CFG.diasEstancado;}
function cut(x,n){x=String(x||'');return x.length>n?x.slice(0,n-1)+'…':x;}
function tentVencidaProy(p){const t=parseD(p.fechaTentativa);return !closedP(p)&&!!t&&t<today();}
function modTentVencida(p,m){const t=parseD(m.fechaTentativa);return !closedP(p)&&!modDone(m)&&!!t&&t<today();}
function modsVencidos(p){return mods(p).filter(m=>modTentVencida(p,m));}
/* Cierre tentativo vencido: el del proyecto o el de alguno de sus módulos abiertos */
function mejTentVencida(j){const t=parseD(j.fechaTentativa);return !j.cierre&&!!t&&t<today();}
function mejsVencidas(p){return openMej(p).filter(mejTentVencida);}
function mantsVencidos(p){return openMant(p).filter(mejTentVencida);}
function tentVencida(p){return tentVencidaProy(p)||modsVencidos(p).length>0||mejsVencidas(p).length>0||mantsVencidos(p).length>0;}
function tentVencidaTxt(p){
  const t=[];
  if(tentVencidaProy(p))t.push(`proyecto (${fmtD(p.fechaTentativa)})`);
  modsVencidos(p).forEach(m=>t.push(`${m.nombre} (${fmtD(m.fechaTentativa)})`));
  mejsVencidas(p).forEach(j=>t.push(`mejora "${cut(j.descripcion,40)}" (${fmtD(j.fechaTentativa)})`));
  mantsVencidos(p).forEach(j=>t.push(`mantenimiento "${cut(j.descripcion,40)}" (${fmtD(j.fechaTentativa)})`));
  return t.join(', ');
}
function needsAttention(r){return isBlocked(r.p)||isStale(r)||tentVencida(r.p);}

/* Permisos: responsables del proyecto o de sus módulos, quien lo creó y administradores */
function canEdit(r){return !!r&&!r.eliminado_en&&!!S.userId&&(S.isAdmin||arr(r.editores).includes(S.userId));}

/* Reglas de fechas automáticas */
function setEstado(o,e){
  if(!EST[e]||o.estado===e)return;
  const prev=o.estado,t=todayIso();
  o.estado=e;
  o.historial=arr(o.historial).concat({estado:e,fecha:new Date().toISOString()}).slice(-40);
  if(e==='progreso'&&!o.fechaInicio)o.fechaInicio=t;
  if(e==='terminado'){
    if(!(POST_EST.includes(prev)&&o.fechaCierre))o.fechaCierre=t;
    if(!o.fechaInicio)o.fechaInicio=o.fechaCierre;
    arr(o.mejoras).forEach(m=>{if(!m.cierre)m.cierre=t;});
    arr(o.mantenimientos).forEach(m=>{if(!m.cierre)m.cierre=t;});
    if(o.bloqueo&&o.bloqueo.activo)endBlock(o,'Se terminó el proyecto');
  }else if(e==='mejoras'&&prev==='mantenimiento'){
    arr(o.mantenimientos).forEach(m=>{if(!m.cierre)m.cierre=t;});
  }else if(!POST_EST.includes(e)){
    delete o.fechaCierre;
  }
}
function touchStart(p){
  if(!p.fechaInicio)p.fechaInicio=todayIso();
  if(estadoOf(p)==='espera')setEstado(p,'progreso');
}
function syncModule(m){
  const fs=arr(m.fases);if(!fs.length)return;
  const started=fs.filter(f=>f.estado!=='pendiente');
  const firstStart=minIso(started.map(f=>f.inicio));
  if(firstStart&&(!m.fechaInicio||parseD(firstStart)<parseD(m.fechaInicio)))m.fechaInicio=firstStart;
  if(fs.every(f=>f.estado==='hecha')){
    if(!modDone(m)){m.estado='terminado';m.historial=arr(m.historial).concat({estado:'terminado',fecha:new Date().toISOString()});}
    m.fechaCierre=maxIso(fs.map(f=>f.fin))||todayIso();
  }else if(modDone(m)){
    m.estado='progreso';delete m.fechaCierre;
  }else if(started.length&&estadoOf(m)==='espera'){
    m.estado='progreso';
  }
}
function setSecState(p,scope,sid,state,dates){
  const fs=fasesRef(p,scope);const f=fs&&fs.find(x=>x.id===sid);if(!f)return false;
  const t=todayIso();
  f.estado=state;
  if(state==='curso'){f.inicio=(dates&&dates.inicio)||f.inicio||t;f.fin='';}
  else if(state==='hecha'){f.inicio=(dates&&dates.inicio)||f.inicio||t;f.fin=(dates&&dates.fin)||f.fin||t;}
  else{f.inicio='';f.fin='';}
  if(scope)syncModule(getMod(p,scope));
  if(state!=='pendiente')touchStart(p);
}
function lastDoneDate(p){
  return maxIso([...allSecs(p).map(f=>f.fin),...mods(p).map(m=>m.fechaCierre)].filter(d=>parseD(d)&&parseD(d)<=today()));
}
function endBlock(p,resolucion){
  if(!p.bloqueo||!p.bloqueo.activo)return;
  p.bloqueos=arr(p.bloqueos).concat(Object.assign({},p.bloqueo,{activo:false,hasta:todayIso(),resolucion:resolucion||'',cerradoPor:S.userId||'',cerradoPorNombre:S.userName||''})).slice(-50);
  p.bloqueo=null;
}
function stamp(){return {fecha:new Date().toISOString(),autor:S.userId||'',autorNombre:S.userName||''};}

/* ===================== 3. Datos ===================== */
function rowOf(id){return S.rows.get(id)||null;}
function liveRows(){return [...S.rows.values()].filter(r=>!r.eliminado_en);}
function trashRows(){return [...S.rows.values()].filter(r=>r.eliminado_en);}
function applyRow(row){
  if(!row||!row.id)return;
  const prev=S.rows.get(row.id);
  if(prev&&prev.version>row.version)return;          // llegó tarde una versión vieja
  S.rows.set(row.id,Object.assign({},row,{p:Object.assign({},row.data||{},{id:row.id})}));
}
function dataOf(p){const d=clone(p);delete d.id;return d;}
function isNetErr(e){return !!e&&(e.name==='TypeError'||/fetch|network|failed to/i.test(e.message||''));}
function errText(e){
  const m=(e&&e.message)||'';
  if((e&&e.code)==='42501'||/permission|row-level|papelera|administrador/i.test(m))return m&&!/row-level|permission denied/i.test(m)?m:'No tienes permiso para hacer este cambio.';
  if(/jwt|token/i.test(m))return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  if(/proyectos_tamano|23514/.test(m+(e&&e.code)))return 'El proyecto es demasiado grande para guardarse. Elimina notas o archivos antiguos.';
  if(isNetErr(e))return 'No hay conexión con Supabase. Revisa tu internet e inténtalo otra vez.';
  return m||'Error desconocido.';
}

/* Guarda un cambio aplicando fn sobre la versión más reciente del proyecto.
   Si otra persona guardó antes, se vuelve a aplicar fn sobre lo suyo (se combinan),
   y si la ventana editaba los mismos datos, se pregunta antes de pisarlos. */
async function mutate(id,fn,opts){
  opts=opts||{};
  let row=rowOf(id);
  if(!row){toast('Este proyecto ya no existe.','err');return false;}
  if(!canEdit(row)){toast('Solo los responsables del proyecto y los administradores pueden editarlo.','err');return false;}
  let otro=null,asked=false;
  const checkConflict=async()=>{
    // ¿Alguien más cambió, desde que se abrió la ventana, los mismos datos que ella edita?
    if(asked||!opts.conflict||row.actualizado_por===S.userId)return true;
    const campos=opts.conflict(row.p);
    if(!campos||!campos.length)return true;
    asked=true;otro=userNameOf(row.actualizado_por);render();
    const ok=await confirmAsk(`${otro} cambió ${campos.join(', ')} de este proyecto mientras lo editabas. ¿Guardar tus cambios encima de los suyos?`,
      'Guardar los míos',{cancel:`Conservar los de ${otro}`});
    if(!ok)toast(`Se conservaron los cambios de ${otro}.`,'info');
    return ok;
  };
  for(let intento=0;intento<4;intento++){
    if(!await checkConflict())return false;
    const p=clone(row.p);
    if(fn(p)===false)return false;
    p.actualizado=new Date().toISOString();
    const before=row;
    S.rows.set(id,Object.assign({},row,{p}));render();      // se ve al instante
    let res;
    try{res=await sb.from('proyectos').update({data:dataOf(p)}).eq('id',id).eq('version',row.version).select(COLS);}
    catch(e){res={error:e};}
    if(res.error){S.rows.set(id,before);render();toast('No se pudo guardar: '+errText(res.error),'err');return false;}
    if(res.data&&res.data.length){
      applyRow(res.data[0]);render();
      if(S.route.name==='project'&&S.route.id===id)loadHistory(id,true);
      if(opts.toast!==false)toast((opts.toast||'Guardado con éxito')+(otro?`. También se conservaron los cambios de ${otro}`:''));
      return true;
    }
    // 0 filas: alguien guardó antes o ya no hay permiso
    const cur=await sb.from('proyectos').select(COLS).eq('id',id).maybeSingle();
    if(cur.error||!cur.data){S.rows.set(id,before);render();toast(cur.error?'No se pudo guardar: '+errText(cur.error):'Este proyecto ya no existe.','err');return false;}
    applyRow(cur.data);row=rowOf(id);
    if(cur.data.version===before.version||!canEdit(row)){render();toast('Solo los responsables del proyecto y los administradores pueden editarlo.','err');return false;}
    otro=userNameOf(cur.data.actualizado_por);
  }
  render();toast('No se pudo guardar porque el proyecto cambió varias veces seguidas. Inténtalo de nuevo.','err');
  return false;
}
/* Compara los campos que una ventana editaba contra lo que hay ahora en el servidor */
function changedFields(base,latest,fields){
  return fields.filter(([k,label,get])=>{const g=get||(o=>o[k]);return JSON.stringify(g(base)??null)!==JSON.stringify(g(latest)??null);}).map(f=>f[1]);
}

async function createProject(p){
  const {data,error}=await sb.from('proyectos').insert({id:p.id,data:dataOf(p)}).select(COLS).single();
  if(error){toast('No se pudo crear el proyecto: '+errText(error),'err');return false;}
  applyRow(data);toast('Proyecto creado');
  go('proyecto/'+p.id);
  return true;
}
async function setTrash(id,toTrash){
  const {data,error}=await sb.from('proyectos').update({eliminado_en:toTrash?new Date().toISOString():null}).eq('id',id).select(COLS);
  if(error||!data||!data.length){toast('No se pudo '+(toTrash?'enviar a la papelera':'restaurar')+': '+errText(error||{message:'sin permiso'}),'err');return false;}
  applyRow(data[0]);render();
  toast(toTrash?'Proyecto enviado a la papelera':'Proyecto restaurado');
  return true;
}
async function purgeProject(id,quiet){
  const r=rowOf(id);if(!r)return false;
  const rutas=arr(r.p.adjuntos).map(a=>a.ruta).filter(Boolean);
  if(rutas.length){const {error}=await sb.storage.from(BUCKET).remove(rutas);if(error&&!quiet){toast('No se pudieron borrar los archivos: '+storageMsg(error),'err');return false;}}
  const {error}=await sb.from('proyectos').delete().eq('id',id);
  if(error){if(!quiet)toast('No se pudo eliminar: '+errText(error),'err');return false;}
  S.rows.delete(id);render();
  if(!quiet)toast('Proyecto eliminado definitivamente');
  return true;
}
async function loadAll(){
  const {data,error}=await sb.from('proyectos').select(COLS).order('creado_en',{ascending:true});
  if(error)throw error;
  S.rows.clear();(data||[]).forEach(applyRow);
}
async function refreshTeam(){
  try{const {data,error}=await sb.rpc('lista_equipo');if(!error&&Array.isArray(data))S.team=data.map(r=>({id:r.user_id,usuario:r.usuario,nombre:r.nombre}));}catch(e){}
}
function subscribe(){
  channel=sb.channel('proyectos-cambios')
    .on('postgres_changes',{event:'*',schema:'public',table:'proyectos'},payload=>{
      if(payload.eventType==='DELETE'){const id=payload.old&&payload.old.id;if(id)S.rows.delete(id);}
      else if(payload.new&&payload.new.id)applyRow(payload.new);
      render();
      if(S.route.name==='project'&&payload.new&&payload.new.id===S.route.id)loadHistory(S.route.id,true);
    })
    .subscribe(status=>{
      if(status==='SUBSCRIBED')clearNotice('rt');
      else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')notice('rt','warn','Sin actualización en vivo: recarga la página para ver los cambios de los demás.');
    });
}

/* ===================== 4. Notificaciones y ventanas ===================== */
function toast(msg,kind){
  const box=$('#toasts');
  const t=document.createElement('div');
  t.className='toast '+(kind||'ok');t.setAttribute('role',kind==='err'?'alert':'status');
  t.innerHTML=`<span class="toast-ico" aria-hidden="true">${kind==='err'?'!':kind==='info'?'i':'✓'}</span><span></span>`;
  t.lastChild.textContent=msg;
  box.appendChild(t);
  while(box.children.length>3)box.firstChild.remove();
  requestAnimationFrame(()=>t.classList.add('in'));
  setTimeout(()=>{t.classList.remove('in');setTimeout(()=>t.remove(),300);},kind==='err'?6000:3200);
}
const NOTICES={};
function notice(key,kind,text,actions){NOTICES[key]={kind,text,actions:actions||[]};renderNotices();}
function clearNotice(key){if(NOTICES[key]){delete NOTICES[key];renderNotices();}}
function renderNotices(){
  const box=$('#notices');box.innerHTML='';
  Object.values(NOTICES).forEach(n=>{
    const d=document.createElement('div');d.className='notice'+(n.kind==='warn'?' warn':'');
    const p=document.createElement('p');p.textContent=n.text;d.appendChild(p);
    n.actions.forEach(a=>{const b=document.createElement('button');b.type='button';b.className='btn btn-sm';b.textContent=a.label;b.onclick=a.fn;d.appendChild(b);});
    box.appendChild(d);
  });
}

/* Ventana emergente genérica: todas las acciones de agregar o editar pasan por aquí */
let MD=null;
function modal(o){
  const dlg=$('#modal'),form=$('#mdForm');
  if(dlg.open)dlg.close();
  MD=o;
  $('#mdTitle').textContent=o.title;
  $('#mdSub').textContent=o.sub||'';$('#mdSub').hidden=!o.sub;
  $('#mdBody').innerHTML=o.body;
  $('#mdErr').hidden=true;
  $('#mdOk').textContent=o.ok||'Guardar';$('#mdOk').disabled=false;$('#mdOk').hidden=!!o.viewOnly;
  $('#mdCancel').textContent=o.viewOnly?'Cerrar':'Cancelar';
  const dz=$('#mdDanger');dz.hidden=!o.danger;if(o.danger)dz.textContent=o.danger.label;
  dlg.classList.toggle('wide',!!o.wide);
  $$('select',form).forEach(Listas.enhanceSelect);
  if(o.onOpen)o.onOpen(form);
  dlg.showModal();
  const first=form.querySelector('[autofocus]')||form.querySelector('#mdBody input:not([type=hidden]):not([type=checkbox]),#mdBody textarea');
  if(first)setTimeout(()=>first.focus(),30);
}
function modalErr(msg,field){$('#mdErr').textContent=msg;$('#mdErr').hidden=false;if(field&&field.focus)field.focus();}
function closeModal(){const d=$('#modal');if(d.open)d.close();MD=null;}
function bindModal(){
  const dlg=$('#modal'),form=$('#mdForm');
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(!MD)return;
    if(MD.viewOnly){closeModal();return;}
    const cur=MD;$('#mdErr').hidden=true;
    const btn=$('#mdOk');btn.disabled=true;
    let r;try{r=await cur.onSubmit(form);}catch(x){r=false;modalErr(x.message||String(x));}
    btn.disabled=false;
    if(r!==false&&MD===cur)closeModal();
  });
  $('#mdCancel').addEventListener('click',closeModal);
  $('#mdX').addEventListener('click',closeModal);
  $('#mdDanger').addEventListener('click',async()=>{if(MD&&MD.danger){const fn=MD.danger.fn;const r=await fn();if(r!==false)closeModal();}});
  dlg.addEventListener('close',()=>{Listas.close();MD=null;});
}
function confirmAsk(msg,yes,o){
  o=o||{};
  return new Promise(res=>{
    const d=$('#confirmDlg');$('#cMsg').textContent=msg;
    $('#cYes').textContent=yes||'Aceptar';$('#cNo').textContent=o.cancel||'Cancelar';
    $('#cYes').className='btn '+(o.danger?'btn-danger-solid':'btn-primary');
    let done=false;
    const fin=v=>{if(done)return;done=true;d.close();res(v);};
    $('#cYes').onclick=()=>fin(true);$('#cNo').onclick=()=>fin(false);
    d.onclose=()=>fin(false);
    d.showModal();
  });
}

/* Campos reutilizables de las ventanas */
const F={
  text:(name,label,val,o)=>`<label class="${(o&&o.full)?'full':''}">${esc(label)}${o&&o.hint?` <span class="hint">${esc(o.hint)}</span>`:''}<input name="${name}" value="${esc(val||'')}" maxlength="${(o&&o.max)||120}"${o&&o.ph?` placeholder="${esc(o.ph)}"`:''}${o&&o.combo?` data-combo="${o.combo}"`:''}${o&&o.auto?' autofocus':''}></label>`,
  area:(name,label,val,o)=>`<label class="full">${esc(label)}${o&&o.hint?` <span class="hint">${esc(o.hint)}</span>`:''}<textarea name="${name}" maxlength="${(o&&o.max)||2000}"${o&&o.ph?` placeholder="${esc(o.ph).replace(/&amp;#10;/g,'&#10;')}"`:''}${o&&o.auto?' autofocus':''}>${esc(val||'')}</textarea></label>`,
  date:(name,label,val,o)=>`<label${o&&o.id?` id="${o.id}"`:''}${o&&o.hidden?' hidden':''}>${esc(label)}<input type="date" name="${name}" value="${esc(val||'')}"${o&&o.max?` max="${o.max}"`:''}>${o&&o.hint?`<span class="hint">${esc(o.hint)}</span>`:''}</label>`,
  select:(name,label,opts,val)=>`<label>${esc(label)}<select name="${name}">${opts.map(([v,l])=>`<option value="${esc(v)}"${v===val?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`,
  people:(id,label)=>`<div class="full fld"><span class="fld-l">${esc(label)}</span><div id="${id}"></div></div>`
};
function mountPeople(box,initial,onChange,o){
  return Listas.mountPicker(box,initial,onChange,Object.assign({gente:()=>S.team,placeholder:'Elegir responsables'},o||{}));
}
function allPeople(){
  const m=new Map(S.team.map(t=>[t.id,t.nombre||t.usuario]));
  liveRows().forEach(r=>[...resps(r.p),...mods(r.p).flatMap(x=>resps(x))].forEach(x=>{if(!m.has(x.id))m.set(x.id,x.nombre);}));
  return [...m.entries()].map(([id,nombre])=>({id,nombre})).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
}
function allDeptos(){return uniqVals(liveRows().map(r=>deptoOf(r.p)).concat(liveRows().map(r=>r.p.bloqueo&&r.p.bloqueo.espera)));}
function allTipos(){return uniqVals([...TIPOS_BASE,...liveRows().map(r=>r.p.tipo)]);}

/* ===================== 5. Vistas del tablero ===================== */
function filtered(){
  const q=normTxt(S.f.q);
  return liveRows().filter(r=>{
    const p=r.p;
    if(S.f.resp){const ids=[...resps(p),...mods(p).flatMap(m=>resps(m))].map(x=>x.id);if(!ids.includes(S.f.resp))return false;}
    if(S.f.tipo&&(p.tipo||'')!==S.f.tipo)return false;
    if(S.f.depto&&deptoOf(p)!==S.f.depto)return false;
    if(S.f.sit==='atencion'&&!needsAttention(r))return false;
    if(S.f.sit==='bloqueado'&&!isBlocked(p))return false;
    if(S.f.sit==='estancado'&&!isStale(r))return false;
    if(S.f.sit==='vencido'&&!tentVencida(p))return false;
    if(q){const h=normTxt([p.nombre,p.descripcion,respText(p),p.tipo,contactoTxt(p),...mods(p).map(m=>m.nombre+' '+respText(m)),...arr(p.mejoras).map(m=>m.descripcion)].join(' '));if(!h.includes(q))return false;}
    return true;
  });
}
function renderFilterOptions(){
  const fill=(sel,pairs,label,cur)=>{
    const s=$(sel);const html=`<option value="">${label}</option>`+pairs.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('');
    if(s.dataset.h!==html){s.innerHTML=html;s.dataset.h=html;}
    s.value=cur;Listas.enhanceSelect(s);
  };
  const people=allPeople(),tipos=uniqVals(liveRows().map(r=>r.p.tipo)),deptos=uniqVals(liveRows().map(r=>deptoOf(r.p)));
  if(S.f.resp&&!people.some(x=>x.id===S.f.resp))S.f.resp='';
  if(S.f.tipo&&!tipos.includes(S.f.tipo))S.f.tipo='';
  if(S.f.depto&&!deptos.includes(S.f.depto))S.f.depto='';
  fill('#fResp',people.map(x=>[x.id,x.nombre]),'Todos los responsables',S.f.resp);
  fill('#fTipo',tipos.map(v=>[v,v]),'Todos los tipos',S.f.tipo);
  fill('#fDepto',deptos.map(v=>[v,v]),'Todos los departamentos',S.f.depto);
  $('#fSit').value=S.f.sit;Listas.enhanceSelect($('#fSit'));
}

function renderKPIs(list){
  const ps=list.map(r=>r.p);
  const by=k=>ps.filter(p=>estadoOf(p)===k);
  const prog=by('progreso'),esp=by('espera'),mej=by('mejoras'),man=by('mantenimiento');
  const avg=prog.length?Math.round(prog.reduce((a,p)=>a+progress(p),0)/prog.length):0;
  const closed=ps.filter(p=>closedP(p)&&parseD(p.fechaCierre));
  const now=monthKey(today());
  const closedIn=m=>closed.filter(p=>monthKey(parseD(p.fechaCierre))===m).length;
  const tAct=closedIn(now),tAnt=closedIn(now-1);
  const dTxt=d=>d===0?'<b>sin cambio</b>':`<b class="${d>0?'up':'down'}">${d>0?'+':'−'}${Math.abs(d)}</b>`;
  const postMes=k=>{
    const done=ps.flatMap(p=>postItems(p,k).filter(j=>parseD(j.cierre)));
    const inM=m=>done.filter(j=>monthKey(parseD(j.cierre))===m);
    const act=inM(now),ant=inM(now-1).length,conT=act.filter(j=>parseD(j.fechaTentativa));
    return {act,ant,conT,aTiempo:conT.filter(j=>parseD(j.cierre)<=parseD(j.fechaTentativa)).length};
  };
  const J=postMes('mej'),K=postMes('mant');
  const openM=mej.reduce((a,p)=>a+openMej(p).length,0),openK=man.reduce((a,p)=>a+openMant(p).length,0);
  const modsAct=[...prog,...esp].reduce((a,p)=>a+mods(p).filter(m=>!modDone(m)).length,0);
  const altas=a=>a.filter(p=>p.prioridad==='alta').length;
  const att=list.filter(needsAttention),nb=list.filter(r=>isBlocked(r.p)).length,ns=list.filter(isStale).length,nv=list.filter(r=>tentVencida(r.p)).length;
  const mesTxt=(x)=>`Mes anterior ${x.ant} → ${x.act.length}, ${dTxt(x.act.length-x.ant)}${x.conT.length?`<br>${x.aTiempo} de ${x.conT.length} a tiempo`:''}`;
  const nF=K.act.filter(j=>j.tipo==='falla').length,nB=K.act.filter(j=>j.tipo==='bd').length;
  const k=(title,full,val,ctx,color,o)=>`<article class="kpi${o&&o.alert?' k-alert':''}${o&&o.btn?' kpi-btn':''}" style="--k:var(${color})" data-full="${esc(full)}"${o&&o.btn?` data-sit="${o.btn}" role="button" tabindex="0" aria-pressed="${S.f.sit===o.btn}" title="Ver solo los que requieren atención"`:''}><h2>${title}</h2><div class="val">${val}</div><div class="ctx">${ctx}</div></article>`;
  const g=(cls,title,items)=>`<section class="kgroup ${cls}" aria-label="${esc(title)}"><h3 class="kg-t">${title}</h3><div class="kg-items">${items.join('')}</div></section>`;
  $('#kpis').innerHTML=
    g('kg-proy','Proyectos',[
      k('Activos','Proyectos activos',prog.length+esp.length,modsAct?`<b>${modsAct}</b> ${modsAct===1?'módulo abierto':'módulos abiertos'}, de ${list.length} proyectos`:`de ${list.length} en total`,'--brand-ui'),
      k('En espera','En espera',esp.length,altas(esp)?`<b>${altas(esp)}</b> de prioridad alta`:'Por arrancar','--st-espera'),
      k('En progreso','En progreso',prog.length,`Avance promedio <b>${avg}%</b>`,'--st-progreso'),
      k('Terminados del mes','Proyectos terminados en el mes',tAct,`Mes anterior ${tAnt} → ${tAct}, ${dTxt(tAct-tAnt)}`,'--st-terminado')])+
    g('kg-mej','Mejoras',[
      k('En mejora','Proyectos en mejora',mej.length,openM?`<b>${openM}</b> ${openM===1?'mejora abierta':'mejoras abiertas'}`:'Ninguna abierta','--st-mejoras'),
      k('Terminadas del mes','Mejoras terminadas en el mes',J.act.length,mesTxt(J),'--st-mejoras')])+
    g('kg-mant','Mantenimiento',[
      k('En mantenimiento','Proyectos en mantenimiento',man.length,openK?`<b>${openK}</b> ${openK===1?'mantenimiento abierto':'mantenimientos abiertos'}`:'Ninguno abierto','--st-mant'),
      k('Terminados del mes','Mantenimientos terminados en el mes',K.act.length,mesTxt(K)+(K.act.length?`<br>${nF} ${nF===1?'falla':'fallas'}, ${nB} de base de datos`:''),'--st-mant')])+
    g('kg-att','Atención',[
      k('Requieren atención','Requieren atención',att.length,att.length?[nb&&`${nb} ${nb===1?'bloqueado':'bloqueados'}`,ns&&`${ns} sin movimiento`,nv&&`${nv} con cierre vencido`].filter(Boolean).join(', '):'Todo en orden','--bad',{alert:att.length>0,btn:'atencion'})]);
}

/* ---------- Tablero ---------- */
function sortCards(a,b){
  const aa=needsAttention(a)?0:1,ab=needsAttention(b)?0:1;if(aa!==ab)return aa-ab;
  const pa=PRIO_R[a.p.prioridad]??1,pb=PRIO_R[b.p.prioridad]??1;if(pa!==pb)return pa-pb;
  const da=parseD(a.p.fechaTentativa),db=parseD(b.p.fechaTentativa);if(da&&db)return da-db;if(da)return -1;if(db)return 1;
  return (a.p.nombre||'').localeCompare(b.p.nombre||'','es');
}
function badgesHTML(r){
  const p=r.p,b=[];
  if(isBlocked(p))b.push(`<span class="badge bad" title="${esc(p.bloqueo.motivo||'')}">${ICON.lock}Bloqueado${p.bloqueo.espera?': esperando a '+esc(p.bloqueo.espera):''}</span>`);
  if(isStale(r))b.push(`<span class="badge bad-o">Sin movimiento ${nd(sinMovDias(r))}</span>`);
  if(tentVencidaProy(p))b.push(`<span class="badge bad-o">Cierre tentativo vencido (${esc(fmtD(p.fechaTentativa))})</span>`);
  const mv=modsVencidos(p);
  if(mv.length)b.push(`<span class="badge bad-o" title="${esc(mv.map(m=>m.nombre+': '+fmtD(m.fechaTentativa)).join(', '))}">${mv.length===1?'1 módulo':`${mv.length} módulos`} con cierre vencido</span>`);
  const jv=mejsVencidas(p);
  if(jv.length)b.push(`<span class="badge bad-o" title="${esc(jv.map(j=>j.descripcion+': '+fmtD(j.fechaTentativa)).join(', '))}">${jv.length===1?'Mejora con cierre vencido':`${jv.length} mejoras con cierre vencido`}</span>`);
  const kv=mantsVencidos(p);
  if(kv.length)b.push(`<span class="badge bad-o" title="${esc(kv.map(j=>j.descripcion+': '+fmtD(j.fechaTentativa)).join(', '))}">${kv.length===1?'Mantenimiento con cierre vencido':`${kv.length} mantenimientos con cierre vencido`}</span>`);
  if(estadoOf(p)==='mantenimiento'&&openMej(p).length)b.push(`<span class="badge info-o">También con ${openMej(p).length===1?'una mejora abierta':openMej(p).length+' mejoras abiertas'}</span>`);
  return b.length?`<div class="badges">${b.join('')}</div>`:'';
}
function modFechaCard(p,m){
  if(modDone(m))return `<span class="mf done" title="Fecha de cierre del módulo">${m.fechaCierre?'Cerró '+esc(fmtD(m.fechaCierre)):'Terminado'}</span>`;
  if(!m.fechaTentativa)return '<span class="mf none" title="Sin cierre tentativo">Sin fecha</span>';
  const late=modTentVencida(p,m);
  return `<span class="mf${late?' late':''}" title="Cierre tentativo${late?' vencido':''}: ${esc(fmtDL(m.fechaTentativa))}">${esc(fmtD(m.fechaTentativa))}</span>`;
}
function cardHTML(r){
  const p=r.p,e=EST[estadoOf(p)],pr=progress(p),ss=allSecs(p),ms=mods(p);
  const pk=estadoOf(p)==='mantenimiento'?'mant':(estadoOf(p)==='mejoras'?'mej':''),om=pk?openPost(p,pk):[];
  const jt=om.filter(j=>parseD(j.fechaTentativa)).sort((a,b)=>parseD(a.fechaTentativa)-parseD(b.fechaTentativa))[0];
  const left=pk&&om.length?(jt?`Cierre tentativo ${fmtD(jt.fechaTentativa)}`:`Desde ${fmtD(minIso(om.map(m=>m.inicio)))}`):
    (!closedP(p)&&p.fechaTentativa&&!tentVencidaProy(p)?`Cierre tentativo ${fmtD(p.fechaTentativa)}`:ageText(p,closedP(p)));
  const modList=ms.length?`<ul class="mods">${ms.slice(0,4).map(m=>`<li style="--c:var(${EST[estadoOf(m)].v})" title="${esc(m.nombre)}: ${EST[estadoOf(m)].l}"><span class="dot"></span><span class="mn">${esc(m.nombre)}</span>${modFechaCard(p,m)}<span>${modProgress(m)}%</span></li>`).join('')}${ms.length>4?`<li class="more">${ms.length-4} más</li>`:''}</ul>`:'';
  const right=pk?`${om.length} ${om.length===1?POST[pk].uno+' '+POST[pk].abierto:POST[pk].varios+' '+POST[pk].abiertos}`:(ms.length?`${ms.length} ${ms.length===1?'módulo':'módulos'}`:(ss.length?`${ss.filter(x=>x.estado==='hecha').length}/${ss.length} secciones`:'Sin secciones'));
  const drag=canEdit(r)?' draggable="true"':'';
  return `<a class="card${needsAttention(r)?' att':''}" href="#proyecto/${encodeURIComponent(p.id)}" data-id="${esc(p.id)}"${drag} style="--c:var(${e.v})" aria-label="${esc(p.nombre)}, ${e.l}, avance ${pr}%">
    <div class="card-top"><h4>${esc(p.nombre||'Sin nombre')}</h4><span class="prio prio-${esc(PRIO_L[p.prioridad]?p.prioridad:'media')}">${PRIO_L[p.prioridad]||'Media'}</span></div>
    <div class="who"><span>${esc(respText(p,SIN_RESP))}</span>${p.tipo?`<span>${esc(p.tipo)}</span>`:''}</div>
    ${contactoTxt(p)?`<div class="with">Con ${esc(contactoTxt(p))}</div>`:''}
    ${badgesHTML(r)}
    <div class="prog"><div class="bar"><i style="width:${pr}%"></i></div><span>${pr}%</span></div>
    ${modList}
    <div class="card-foot"><span>${esc(left)}</span><span>${right}</span></div>
  </a>`;
}
function renderBoard(list){
  $('#view').innerHTML=`<div class="board-scroll"><div class="board">${ESTADOS.map(e=>{
    const items=list.filter(r=>estadoOf(r.p)===e.k).sort(sortCards);
    const emptyTxt=e.k==='mejoras'?'Arrastra aquí un proyecto terminado para registrarle una mejora':(e.k==='mantenimiento'?'Arrastra aquí un proyecto terminado para registrarle un mantenimiento':'Arrastra un proyecto aquí');
    return `<section class="col" data-estado="${e.k}" style="--c:var(${e.v})" aria-label="${e.l}">
      <div class="col-head"><h3>${e.l}</h3><span class="count">${items.length}</span></div>
      <div class="col-body">${items.map(cardHTML).join('')||`<div class="col-empty">${emptyTxt}</div>`}</div>
    </section>`;}).join('')}</div></div>`;
}

/* ---------- Cronograma: proyectos contraídos, flecha para ver módulos y secciones ---------- */
function spanSeg(s,e,c,o){return Object.assign({s,e,c},o||{});}
function projectSegments(p,t){
  const s=parseD(p.fechaInicio),c=parseD(p.fechaCierre),segs=[],marks=[];
  if(closedP(p)&&c){
    segs.push(spanSeg(s,c,'--st-terminado',{label:nd(ndays(s,c)),title:`${p.nombre}: del ${fmtD(p.fechaInicio)} al ${fmtD(p.fechaCierre)} (${nd(ndays(s,c))})`}));
    let cur=c;
    const items=['mej','mant'].flatMap(k=>postItems(p,k).map(m=>({m,P:POST[k]}))).filter(x=>parseD(x.m.inicio)).sort((a,b)=>parseD(a.m.inicio)-parseD(b.m.inicio));
    items.forEach(({m,P})=>{
      const ms=parseD(m.inicio),me=parseD(m.cierre)||t;
      const nom=P.Uno+(P.k==='mant'&&MANT_T[m.tipo]?` (${MANT_T[m.tipo].toLowerCase()})`:'');
      if(ms>cur)segs.push(spanSeg(cur,ms,P.v,{gap:true,title:`${p.nombre}: cerrado, antes ${P.el==='la'?'de la':'del'} ${P.uno}`}));
      segs.push(spanSeg(ms,me,P.v,{mark:true,open:!m.cierre,label:nd(ndays(ms,me)),title:`${nom}: ${m.descripcion} (desde ${fmtD(m.inicio)}${m.cierre?', '+P.cerrado+' el '+fmtD(m.cierre):', '+P.abierto})`}));
      marks.push({d:ms,cls:'tl-mark',c:P.v,title:`Inicio ${P.el==='la'?'de la':'del'} ${P.uno} (${fmtD(m.inicio)}): ${m.descripcion}`});
      const mt=parseD(m.fechaTentativa);
      if(mt&&!m.cierre)marks.push({d:mt,cls:'tl-tent'+(mt<t?' late':''),title:`Cierre tentativo ${P.el==='la'?'de la':'del'} ${P.uno}: ${fmtD(m.fechaTentativa)}`});
      if(me>cur)cur=me;
    });
  }else{
    segs.push(spanSeg(s,t,isBlocked(p)?'--bad':(estadoOf(p)==='espera'?'--st-espera':'--st-progreso'),{open:true,label:nd(ndays(s,t)),title:`${p.nombre}: desde ${fmtD(p.fechaInicio)}, en curso (${nd(ndays(s,t))})${isBlocked(p)?'. Bloqueado: '+p.bloqueo.motivo:''}`}));
    const ft=parseD(p.fechaTentativa);
    if(ft)marks.push({d:ft,cls:'tl-tent'+(ft<t?' late':''),title:`Cierre tentativo: ${fmtD(p.fechaTentativa)}`});
  }
  return {segs,marks};
}
function secRows(fases,p,deep,t){
  return arr(fases).filter(f=>f.estado!=='pendiente'&&parseD(f.inicio)).sort((a,b)=>parseD(a.inicio)-parseD(b.inicio)).map(f=>{
    const s=parseD(f.inicio),done=f.estado==='hecha'&&parseD(f.fin),e=done?parseD(f.fin):t;
    return {cls:'ph'+(deep?' deep':''),p,label:f.nombre,title:f.nombre,
      segs:[spanSeg(s,e,done?'--sec-hecha':'--sec-curso',{open:!done,title:`Sección ${f.nombre}: desde ${fmtD(f.inicio)}${done?' hasta '+fmtD(f.fin):', en curso'} (${nd(ndays(s,e))})`})],marks:[]};
  });
}
function renderTimeline(list){
  const t=today();
  const showDone=!!S.tlShowDone;
  const pool=list.filter(r=>showDone||estadoOf(r.p)!=='terminado');
  const started=pool.filter(r=>parseD(r.p.fechaInicio)).sort((a,b)=>parseD(a.p.fechaInicio)-parseD(b.p.fechaInicio));
  const notStarted=pool.filter(r=>!parseD(r.p.fechaInicio));
  const legend=`<div class="legend">
    <span><i style="--c:var(--st-progreso)"></i>En curso</span>
    <span><i style="--c:var(--st-terminado)"></i>Terminado</span>
    <span><i style="--c:var(--st-mejoras)"></i>Mejora</span>
    <span><i style="--c:var(--st-mant)"></i>Mantenimiento</span>
    <span><i style="--c:var(--bad)"></i>Bloqueado</span>
    <span><i class="gap-i"></i>Cerrado, antes de la mejora o mantenimiento</span>
    <span><i class="dia"></i>Inicio de mejora o mantenimiento</span>
    <span><i class="tent-i"></i>Cierre tentativo</span>
    <span><i style="--c:var(--bad);width:2px"></i>Hoy</span></div>`;
  const allOpen=started.length&&started.every(r=>S.tlOpen.has(r.p.id));
  let html=`<div class="panel"><div class="panel-head"><h3>Cronograma</h3>
    <button type="button" class="btn btn-sm" id="tlAll">${allOpen?'Contraer todo':'Expandir todo'}</button>
    <label class="check"><input type="checkbox" id="tlDone" ${showDone?'checked':''}> Incluir terminados</label></div>${legend}`;
  if(!started.length){
    html+=`<p class="q" style="margin-top:14px">Ningún proyecto ha arrancado todavía. Las barras aparecen cuando un proyecto pasa a En progreso o se avanza su primera sección.</p>`;
  }else{
    const rows=[];
    started.forEach(r=>{
      const p=r.p,{segs,marks}=projectSegments(p,t),pk=estadoOf(p)==='mantenimiento'?'mant':(estadoOf(p)==='mejoras'?'mej':''),om=pk?openPost(p,pk):[];
      const kids=mods(p).filter(m=>parseD(m.fechaInicio)).length+arr(p.fases).filter(f=>f.estado!=='pendiente'&&parseD(f.inicio)).length;
      const open=S.tlOpen.has(p.id);
      const sub=`${respText(p,SIN_RESP)} — ${pk&&om.length?POST[pk].Uno+' desde '+fmtD(minIso(om.map(m=>m.inicio))):ageText(p,closedP(p))}`;
      rows.push({cls:'proj'+(isBlocked(p)?' blocked':''),p,label:p.nombre||'Sin nombre',title:fullName(p),sub,segs,marks,toggle:kids?{key:p.id,open,kind:'p',n:kids}:null});
      if(!open)return;
      rows.push(...secRows(p.fases,p,false,t));
      mods(p).filter(m=>parseD(m.fechaInicio)).sort((a,b)=>parseD(a.fechaInicio)-parseD(b.fechaInicio)).forEach(m=>{
        const ms=parseD(m.fechaInicio),mc=modDone(m)&&parseD(m.fechaCierre),me=mc||t;
        const mk=p.id+'/'+m.id,mOpen=S.tlModOpen.has(mk),nsec=arr(m.fases).filter(f=>f.estado!=='pendiente'&&parseD(f.inicio)).length;
        const mft=parseD(m.fechaTentativa),mMarks=[];
        if(mft&&!mc)mMarks.push({d:mft,cls:'tl-tent sm'+(mft<t?' late':''),title:`Cierre tentativo de ${m.nombre}: ${fmtD(m.fechaTentativa)}`});
        rows.push({cls:'sub'+(modTentVencida(p,m)?' late':''),p,label:m.nombre,title:fullName(p,m),sub:[respText(m),ageText(m,modDone(m)),!mc&&m.fechaTentativa?'cierre tentativo '+fmtD(m.fechaTentativa):''].filter(Boolean).join(' — '),
          segs:[spanSeg(ms,me,mc?'--st-terminado':'--st-progreso',{open:!mc,label:nd(ndays(ms,me)),title:`${fullName(p,m)}: desde ${fmtD(m.fechaInicio)}${mc?' hasta '+fmtD(m.fechaCierre):', en curso'} (${nd(ndays(ms,me))})`})],marks:mMarks,
          toggle:nsec?{key:mk,open:mOpen,kind:'m',n:nsec}:null});
        if(mOpen)rows.push(...secRows(m.fases,p,true,t));
      });
    });
    const all=rows.flatMap(r=>r.segs.flatMap(x=>[x.s,x.e]).concat(r.marks.map(m=>m.d)));
    let min=new Date(Math.min(t,...all)),max=new Date(Math.max(t,...all));
    min=new Date(min.getFullYear(),min.getMonth(),1);max=new Date(max.getFullYear(),max.getMonth()+1,1);
    const total=max-min,pos=d=>((d-min)/total*100);
    const months=[];for(let d=new Date(min);d<max;d=new Date(d.getFullYear(),d.getMonth()+1,1))months.push(new Date(d));
    const showYear=min.getFullYear()!==addDays(max,-1).getFullYear();
    const mLabel=d=>d.toLocaleDateString('es-MX',showYear||months.length>8?{month:'short',year:'2-digit'}:{month:'long'});
    const grid=months.map(m=>`<span class="tl-grid" style="left:${pos(m)}%"></span>`).join('');
    const segHTML=(r,x)=>{
      const l=pos(x.s),w=Math.max(pos(x.e)-l,0.5);
      if(x.gap)return `<span class="seg gap" style="--c:var(${x.c});left:${l}%;width:${w}%" title="${esc(x.title)}"></span>`;
      return `<a class="seg${x.open?' open':''}${x.mark?' marked':''}" href="#proyecto/${encodeURIComponent(r.p.id)}" style="--c:var(${x.c});left:${l}%;width:${w}%" title="${esc(x.title)}">${x.label&&w>=6?`<span>${esc(x.label)}</span>`:''}</a>`;
    };
    const tog=r=>r.toggle?`<button type="button" class="tl-tog${r.toggle.open?' open':''}" data-tog="${esc(r.toggle.key)}" data-kind="${r.toggle.kind}" aria-expanded="${r.toggle.open}" aria-label="${r.toggle.open?'Ocultar':'Mostrar'} ${r.toggle.kind==='p'?'módulos y secciones':'secciones'} de ${esc(r.label)} (${r.toggle.n})">${ICON.chev}</button>`:'<span class="tl-tog-sp"></span>';
    html+=`<div class="tl-scroll" style="margin-top:10px"><div class="tl" style="--today:${pos(t)}%">
      <div class="tl-row head"><div class="tl-label"></div><div class="tl-track">${months.map(m=>`<span class="tl-month" style="left:${pos(m)}%">${esc(mLabel(m))}</span>`).join('')}<span class="tl-today" style="left:${pos(t)}%">Hoy</span></div></div>
      ${rows.map(r=>`<div class="tl-row ${r.cls}"><div class="tl-label">${r.cls.startsWith('ph')?'':tog(r)}<div class="tl-lbl-txt"><a href="#proyecto/${encodeURIComponent(r.p.id)}" title="${esc(r.title)}">${esc(r.label)}</a>${r.sub!==undefined?`<small>${esc(r.sub)||'&nbsp;'}</small>`:''}</div></div>
        <div class="tl-track">${grid}${r.segs.map(x=>segHTML(r,x)).join('')}${r.marks.map(m=>`<span class="${m.cls}" style="left:${pos(m.d)}%${m.c?';--c:var('+m.c+')':''}" title="${esc(m.title)}"></span>`).join('')}</div></div>`).join('')}
    </div></div>`;
  }
  if(notStarted.length)html+=`<p class="nodates">Sin iniciar: ${notStarted.map(r=>`<a href="#proyecto/${encodeURIComponent(r.p.id)}">${esc(r.p.nombre||'Sin nombre')}</a>`).join(', ')}</p>`;
  html+='</div>';
  $('#view').innerHTML=html;
}

/* ---------- Indicadores ---------- */
function destroyCharts(){charts.forEach(c=>{try{c.destroy();}catch(e){}});charts=[];}
function nameList(names){const max=8;const l=names.slice(0,max);if(names.length>max)l.push(`y ${names.length-max} más`);return l.map(n=>'• '+n);}
function workItems(list){
  const out=[];
  list.forEach(p=>{
    const ms=mods(p);
    const push=(m,estado)=>{const rs=effResps(p,m);(rs.length?rs.map(r=>r.nombre):[SIN_RESP]).forEach(resp=>out.push({p,m,estado,resp,name:fullName(p,m)}));};
    if(ms.length)ms.forEach(m=>push(m,closedP(p)?estadoOf(p):estadoOf(m)));
    else push(null,estadoOf(p));
  });
  return out;
}
function renderCharts(rowsList){
  destroyCharts();
  const list=rowsList.map(r=>r.p);
  const v=$('#view');
  if(typeof Chart==='undefined'){v.innerHTML='<div class="empty"><h3>No se pudieron cargar las gráficas</h3><p>La librería de gráficas no respondió. Revisa tu conexión y recarga la página.</p></div>';return;}
  const withMods=list.filter(p=>mods(p).length).sort((a,b)=>(a.nombre||'').localeCompare(b.nombre||'','es'));
  v.innerHTML=`<div class="charts">
    <div class="panel"><div class="panel-head"><h3>Proyectos por estado</h3></div><p class="q">¿Dónde está la carga del equipo hoy? Pasa el cursor para ver qué proyectos son.</p><div class="chart-box"><canvas id="c1" aria-label="Proyectos por estado" role="img"></canvas></div></div>
    <div class="panel"><div class="panel-head"><h3>Proyectos y mejoras terminados por mes</h3></div><p class="q">Últimos 6 meses. Proyectos según su fecha de cierre (los que hoy están en mejora o mantenimiento cuentan en su mes original); mejoras según el día en que se cerraron.</p><div class="chart-box"><canvas id="c2" aria-label="Proyectos y mejoras terminados por mes" role="img"></canvas></div></div>
    <div class="panel"><div class="panel-head"><h3>Carga por responsable</h3></div><p class="q">Cada módulo cuenta por separado. Pasa el cursor para ver cuáles son.</p><div class="chart-box"><canvas id="c3" aria-label="Carga por responsable" role="img"></canvas></div></div>
    <div class="panel"><div class="panel-head"><h3>Módulos por proyecto</h3></div><p class="q">Estado de los módulos de cada proyecto que los tiene.</p>${withMods.length?'<div class="chart-box"><canvas id="c5" aria-label="Módulos por proyecto" role="img"></canvas></div>':'<p style="color:var(--muted);font-size:14px;margin:30px 0">Ningún proyecto tiene módulos todavía. Agrégalos desde la página del proyecto.</p>'}</div>
    <div class="panel chart-wide" id="avPanel"></div>
  </div>`;
  const ink=cssv('--muted'),inkStrong=cssv('--ink'),gridC=cssv('--line'),font=cssv('--font')||"'Poppins','Segoe UI',sans-serif";
  Chart.defaults.font.family=font;Chart.defaults.color=ink;Chart.defaults.borderColor=gridC;
  const legend={position:'bottom',labels:{boxWidth:12,boxHeight:12}};
  const intTicks={precision:0,stepSize:1};
  const open=id=>go('proyecto/'+id);

  const byEst=ESTADOS.map(e=>list.filter(p=>estadoOf(p)===e.k));
  charts.push(new Chart($('#c1'),{type:'bar',data:{labels:ESTADOS.map(e=>e.l),datasets:[{label:'Proyectos',data:byEst.map(a=>a.length),backgroundColor:ESTADOS.map(e=>cssv(e.v)),borderRadius:5,maxBarThickness:38}]},
    options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend,tooltip:{callbacks:{afterLabel:c=>nameList(byEst[c.dataIndex].map(p=>p.nombre||'Sin nombre'))}}},scales:{x:{beginAtZero:true,ticks:intTicks,title:{display:true,text:'Proyectos'}},y:{grid:{display:false}}}}}));

  const t=today(),ms=[];for(let i=5;i>=0;i--)ms.push(new Date(t.getFullYear(),t.getMonth()-i,1));
  const closed=ms.map(m=>list.filter(p=>closedP(p)&&parseD(p.fechaCierre)&&monthKey(parseD(p.fechaCierre))===monthKey(m)));
  const mejDone=ms.map(m=>list.flatMap(p=>arr(p.mejoras).filter(j=>parseD(j.cierre)&&monthKey(parseD(j.cierre))===monthKey(m)).map(j=>({p,j}))));
  const cP=cssv('--st-terminado'),cJ=cssv('--st-mejoras');
  const pointVals={id:'pointVals',afterDatasetsDraw(ch){
    const cx=ch.ctx;cx.save();cx.font=`600 11px ${font}`;cx.textAlign='center';cx.textBaseline='bottom';
    ch.data.datasets.forEach((d,di)=>{const meta=ch.getDatasetMeta(di);if(meta.hidden)return;meta.data.forEach((pt,i)=>{if(!d.data[i])return;cx.fillStyle=d.borderColor;cx.fillText(String(d.data[i]),pt.x+(di?8:-8),pt.y-7);});});
    cx.restore();}};
  charts.push(new Chart($('#c2'),{type:'line',plugins:[pointVals],data:{labels:ms.map(m=>m.toLocaleDateString('es-MX',{month:'short',year:'2-digit'})),datasets:[
      {label:'Proyectos terminados',data:closed.map(a=>a.length),borderColor:cP,backgroundColor:cP,tension:0,pointRadius:4,pointHoverRadius:6,borderWidth:2.5},
      {label:'Mejoras terminadas',data:mejDone.map(a=>a.length),borderColor:cJ,backgroundColor:cJ,tension:0,pointRadius:4,pointHoverRadius:6,borderWidth:2.5,borderDash:[6,4],pointStyle:'rectRot'}]},
    options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},layout:{padding:{top:16}},
      plugins:{legend,tooltip:{callbacks:{afterLabel:c=>c.datasetIndex===0?nameList(closed[c.dataIndex].map(p=>p.nombre||'Sin nombre')):nameList(mejDone[c.dataIndex].map(x=>`${x.p.nombre||'Sin nombre'}: ${cut(x.j.descripcion,40)}`))}}},
      scales:{y:{beginAtZero:true,grace:'10%',ticks:intTicks,title:{display:true,text:'Terminados'}},x:{grid:{display:false}}}}}));

  const wi=workItems(list);
  const rsp=uniqVals(wi.map(w=>w.resp));
  const cell=(r,k)=>wi.filter(w=>w.resp===r&&w.estado===k);
  charts.push(new Chart($('#c3'),{type:'bar',data:{labels:rsp,datasets:ESTADOS.map(e=>({label:e.l,data:rsp.map(r=>cell(r,e.k).length),backgroundColor:cssv(e.v),maxBarThickness:44}))},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend,tooltip:{callbacks:{afterLabel:c=>nameList(cell(rsp[c.dataIndex],ESTADOS[c.datasetIndex].k).map(w=>w.name))}}},scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,ticks:intTicks,title:{display:true,text:'Proyectos y módulos'}}}}}));

  if(withMods.length){
    const mcell=(p,k)=>mods(p).filter(m=>estadoOf(m)===k);
    const lbl=s=>s.length>26?s.slice(0,24)+'…':s;
    charts.push(new Chart($('#c5'),{type:'bar',data:{labels:withMods.map(p=>lbl(p.nombre||'Sin nombre')),datasets:MOD_ESTADOS.map(e=>({label:e.l,data:withMods.map(p=>mcell(p,e.k).length),backgroundColor:cssv(e.v),maxBarThickness:44}))},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend,tooltip:{callbacks:{title:c=>withMods[c[0].dataIndex].nombre,afterLabel:c=>nameList(mcell(withMods[c.dataIndex],MOD_ESTADOS[c.datasetIndex].k).map(m=>m.nombre))}}},
        scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,ticks:intTicks,title:{display:true,text:'Módulos'}}},
        onClick:(ev,els)=>{if(els[0])open(withMods[els[0].index].id);}}}));
  }

  renderAvance(list);
}

/* Avance por proyecto: desplegable proyecto → módulos → secciones */
function avanceRows(list){return list.filter(p=>!closedP(p)).sort((a,b)=>progress(b)-progress(a)||(a.nombre||'').localeCompare(b.nombre||'','es'));}
function avSecHTML(fases,deep){
  const l=arr(fases);
  if(!l.length)return `<li class="av-row av-sec${deep?' deep':''} av-none">Sin secciones</li>`;
  return l.map(f=>{const st=SEC_L[f.estado]?f.estado:'pendiente';
    const fechas=st==='hecha'?(f.inicio?`${fmtD(f.inicio)} – ${fmtD(f.fin||f.inicio)}`:''):(st==='curso'&&f.inicio?`Desde ${fmtD(f.inicio)}`:'');
    return `<li class="av-row av-sec${deep?' deep':''}"><span class="av-tog-sp"></span><span class="av-name">${esc(f.nombre||'Sección')}</span><span class="pill${st!=='pendiente'?' on':''}" style="--c:var(${SEC_C[st]})">${SEC_L[st]}</span><span class="av-dates">${esc(fechas)}</span></li>`;}).join('');
}
function avBar(pct,c,thin){return `<span class="av-bar${thin?' thin':''}" style="--c:var(${c})"><i style="width:${pct}%"></i></span><b class="av-pct">${pct}%</b>`;}
function avanceHTML(list){
  const act=avanceRows(list);
  const allOpen=act.length&&act.every(p=>S.avOpen.has(p.id));
  let h=`<div class="panel-head"><h3>Avance por proyecto</h3>${act.length?`<button type="button" class="btn btn-sm" data-av-all>${allOpen?'Contraer todo':'Expandir todo'}</button>`:''}</div>
    <p class="q">Proyectos en espera o en progreso. Toca un proyecto para ver sus módulos y un módulo para ver sus secciones.</p>`;
  if(!act.length)return h+'<p class="muted-p" style="margin:24px 0">No hay proyectos en espera ni en progreso con estos filtros.</p>';
  h+='<ul class="av" role="tree">';
  act.forEach(p=>{
    const ms=mods(p),open=S.avOpen.has(p.id),e=EST[estadoOf(p)],pc=progress(p);
    const kids=ms.length||arr(p.fases).length;
    h+=`<li class="av-row av-p${open?' open':''}" role="treeitem" aria-expanded="${kids?open:'false'}">
      ${kids?`<button type="button" class="av-tog" data-av-p="${esc(p.id)}" aria-label="${open?'Ocultar':'Mostrar'} ${ms.length?'módulos':'secciones'} de ${esc(p.nombre||'')}">${ICON.chev}</button>`:'<span class="av-tog-sp"></span>'}
      <button type="button" class="av-name av-click" ${kids?`data-av-p="${esc(p.id)}"`:`data-av-go="${esc(p.id)}"`} title="${esc(p.nombre||'')}">${esc(p.nombre||'Sin nombre')}<small>${esc(e.l)}${ms.length?` · ${ms.length} ${ms.length===1?'módulo':'módulos'}`:''}</small></button>
      ${avBar(pc,isBlocked(p)?'--bad':e.v)}
      <a class="av-open" href="#proyecto/${encodeURIComponent(p.id)}" title="Abrir proyecto" aria-label="Abrir ${esc(p.nombre||'proyecto')}">${ICON.ext}</a></li>`;
    if(!open)return;
    if(!ms.length){h+=avSecHTML(p.fases,false);return;}
    ms.forEach(m=>{
      const mk=p.id+'/'+m.id,mo=S.avModOpen.has(mk),me=EST[estadoOf(m)];
      h+=`<li class="av-row av-m${mo?' open':''}" role="treeitem" aria-expanded="${mo}">
        <button type="button" class="av-tog" data-av-m="${esc(mk)}" aria-label="${mo?'Ocultar':'Mostrar'} secciones de ${esc(m.nombre||'')}">${ICON.chev}</button>
        <button type="button" class="av-name av-click" data-av-m="${esc(mk)}">${esc(m.nombre||'Módulo')}<small>${esc(me.l)}${m.fechaTentativa&&!modDone(m)?' · cierre tentativo '+esc(fmtD(m.fechaTentativa)):''}</small></button>
        ${avBar(modProgress(m),me.v,true)}<span class="av-tog-sp"></span></li>`;
      if(mo)h+=avSecHTML(m.fases,true);
    });
    if(arr(p.fases).length){
      const gk=p.id+'/_gen',go2=S.avModOpen.has(gk),f=arr(p.fases),hd=f.filter(x=>x.estado==='hecha').length;
      h+=`<li class="av-row av-m${go2?' open':''}" role="treeitem" aria-expanded="${go2}">
        <button type="button" class="av-tog" data-av-m="${esc(gk)}" aria-label="${go2?'Ocultar':'Mostrar'} secciones generales">${ICON.chev}</button>
        <button type="button" class="av-name av-click" data-av-m="${esc(gk)}">Secciones generales<small>${hd} de ${f.length} hechas</small></button>
        ${avBar(Math.round(hd/f.length*100),'--sec-hecha',true)}<span class="av-tog-sp"></span></li>`;
      if(go2)h+=avSecHTML(f,true);
    }
  });
  return h+'</ul>';
}
function renderAvance(list){const b=$('#avPanel');if(b)b.innerHTML=avanceHTML(list||filtered().map(r=>r.p));}
/* ---------- Render principal y navegación ---------- */
function renderEmpty(){
  const any=liveRows().length;
  $('#view').innerHTML=`<div class="empty"><h3>${any?'Ningún proyecto coincide con los filtros':'Todavía no hay proyectos'}</h3>
    <p>${any?'Prueba con otro responsable, tipo, departamento, situación o búsqueda.':'Agrega el primer proyecto del equipo. Puedes dividirlo en módulos y secciones; las fechas se van poniendo solas conforme avanza.'}</p>
    <div class="row">${any?'<button class="btn" type="button" id="clrF">Quitar filtros</button>':'<button class="btn btn-primary" type="button" id="emptyNew">Agregar proyecto</button>'}</div></div>`;
}
let renderQueued=false;
function render(){
  if(renderQueued)return;renderQueued=true;
  requestAnimationFrame(()=>{renderQueued=false;renderNow();});
}
function renderNow(){
  const loggedIn=!!S.userId;
  $('#boardView').hidden=!(loggedIn&&S.route.name==='board');
  $('#projectView').hidden=!(loggedIn&&S.route.name==='project');
  $('#trashView').hidden=!(loggedIn&&S.route.name==='trash');
  $('#btnNew').hidden=!loggedIn;
  $('#topTabs').hidden=!loggedIn||!!S.fatal;
  $$('.tab').forEach(t=>{const on=S.route.name==='board'&&t.dataset.view===S.route.view;t.setAttribute('aria-selected',String(on));t.tabIndex=on||S.route.name!=='board'&&t.dataset.view===S.lastBoard?0:-1;});
  $('#genStamp').textContent='Consultado: '+new Date().toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'})+', '+new Date().toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})+' · Zubex Industrial S.A. de C.V.';
  if(S.fatal){
    $('#boardView').hidden=false;$('#kpis').innerHTML='';$('.toolbar').hidden=true;
    $('#view').innerHTML=`<div class="empty"><h3>Falta configuración</h3><p>${esc(S.fatal)}</p></div>`;return;
  }
  if(!loggedIn)return;
  if(!S.loaded){$('#kpis').innerHTML='';$('#view').innerHTML='<div class="loading">Cargando proyectos…</div>';if(S.route.name==='project')$('#projectView').innerHTML='<div class="loading">Cargando proyecto…</div>';return;}
  if(S.route.name==='project'){destroyCharts();renderProject();return;}
  if(S.route.name==='trash'){destroyCharts();renderTrash();return;}
  renderFilterOptions();
  const list=filtered();
  renderKPIs(list);
  if(S.route.view!=='indicadores')destroyCharts();
  if(!list.length)renderEmpty();
  else if(S.route.view==='tablero')renderBoard(list);
  else if(S.route.view==='cronograma')renderTimeline(list);
  else renderCharts(list);
}
function go(h){if(location.hash!=='#'+h)location.hash=h;else applyHash();}
function applyHash(){
  const h=decodeURIComponent((location.hash||'').slice(1));
  const prev=S.route;
  let m;
  if((m=/^proyecto[\/-](.+)$/.exec(h)))S.route={name:'project',view:S.lastBoard,id:m[1]};
  else if(h==='papelera')S.route={name:'trash',view:S.lastBoard,id:null};
  else{const v=VIEWS.includes(h)?h:'tablero';S.route={name:'board',view:v,id:null};S.lastBoard=v;}
  if(S.route.name==='project'&&(prev.name!=='project'||prev.id!==S.route.id)){
    S.modOpen.clear();S.hist={id:null,rows:[],limit:30,loading:false,error:''};
    window.scrollTo(0,0);
  }
  if(S.route.name!==prev.name)window.scrollTo(0,0);
  Listas.close();
  render();
}

/* ===================== 6. Página de cada proyecto ===================== */
function secListHTML(fases,scope,ed){
  if(!fases.length)return `<p class="muted-p">${scope?'Este módulo aún no tiene secciones.':'Sin secciones generales.'}</p>`;
  const t=today();
  return `<div class="secs">${fases.map(f=>{
    const st=SEC_L[f.estado]?f.estado:'pendiente',fs=parseD(f.inicio);
    const dates=st==='hecha'&&fs?`${fmtD(f.inicio)} al ${fmtD(f.fin)}, ${nd(ndays(fs,parseD(f.fin)||t))}`:(st==='curso'&&fs?(ndays(fs,t)?`Desde ${fmtD(f.inicio)}, lleva ${nd(ndays(fs,t))}`:'Inició hoy'):'Sin iniciar');
    const pill=ed?`<button type="button" class="pill${st!=='pendiente'?' on':''}" data-sec-cycle="${esc(f.id)}" data-scope="${esc(scope)}" title="Cambiar a ${SEC_L[SEC_NEXT[st]]}" aria-label="Sección ${esc(f.nombre)}: ${SEC_L[st]}. Cambiar a ${SEC_L[SEC_NEXT[st]]}">${SEC_L[st]}</button>`:`<span class="pill${st!=='pendiente'?' on':''}">${SEC_L[st]}</span>`;
    return `<div class="sec-row${st==='hecha'?' done':''}" style="--c:var(${SEC_C[st]})">${pill}<span class="sec-name">${esc(f.nombre)}</span><span class="sec-dates">${esc(dates)}</span>${ed?`<button type="button" class="icon-btn sm" data-sec-edit="${esc(f.id)}" data-scope="${esc(scope)}" aria-label="Editar la sección ${esc(f.nombre)}" title="Editar sección">${ICON.edit}</button>`:''}</div>`;
  }).join('')}</div>`;
}
function moduleHTML(p,m,ed){
  const e=EST[estadoOf(m)],pr=modProgress(m),f=arr(m.fases),done=modDone(m);
  const venc=modTentVencida(p,m);
  const tent=!done&&m.fechaTentativa?`${venc?'cierre tentativo vencido':'cierre tentativo'} ${fmtD(m.fechaTentativa)}`:'';
  const sub=[respText(m)||('Responsables del proyecto'),ageText(m,done),tent,f.length?`${f.filter(x=>x.estado==='hecha').length}/${f.length} secciones`:'Sin secciones'].filter(Boolean).join(', ');
  const ft=parseD(m.fechaTentativa),c=parseD(m.fechaCierre),log=arr(m.cambiosTentativa).slice().reverse();
  const estado=done?(c?(ft?(c<=ft?`Se cerró el ${fmtD(m.fechaCierre)}, a tiempo`:`Se cerró el ${fmtD(m.fechaCierre)}, ${nd(ndays(ft,c))} después de lo tentativo`):`Se cerró el ${fmtD(m.fechaCierre)}`):'Terminado')
    :(ft?(Math.round((ft-today())/DAY)<0?`Vencido hace ${nd(-Math.round((ft-today())/DAY))}`:Math.round((ft-today())/DAY)===0?'Es hoy':`Faltan ${nd(Math.round((ft-today())/DAY))}`):'Sin cierre tentativo');
  const fechas=`<div class="m-dates${venc?' late':''}">
      <div><span>Cierre tentativo</span><b>${m.fechaTentativa?esc(fmtD(m.fechaTentativa)):'Sin definir'}</b></div>
      <div><span>Cierre</span><b>${done&&m.fechaCierre?esc(fmtD(m.fechaCierre)):'Al terminar'}</b></div>
      <p>${esc(estado)}</p>
      ${ed&&!done&&!closedP(p)?`<button type="button" class="btn btn-sm" data-mod-tent="${esc(m.id)}">${m.fechaTentativa?'Cambiar cierre tentativo':'Definir cierre tentativo'}</button>`:''}
    </div>
    ${log.length?`<ol class="tent-log m-log">${log.map(x=>`<li><b>${x.de?esc(fmtD(x.de))+' → ':''}${esc(fmtD(x.a))}</b>${x.motivo?`<span>${esc(x.motivo)}</span>`:'<span>Fecha inicial</span>'}<small>${esc(x.autorNombre||'')}${x.fecha?', '+esc(fmtDT(x.fecha)):''}</small></li>`).join('')}</ol>`:''}`;
  return `<details class="mod" data-mod="${esc(m.id)}" style="--c:var(${e.v})"${S.modOpen.has(m.id)?' open':''}>
    <summary><span class="chev" aria-hidden="true">${ICON.chev}</span>
      <span class="m-name">${esc(m.nombre||'Módulo')}<small>${esc(sub)}</small></span>
      <span class="chip${venc?' late':''}">${venc?'Cierre vencido':e.l}</span>
      <span class="m-bar"><span class="bar"><i style="width:${pr}%"></i></span><b>${pr}%</b></span>
      ${ed?`<span class="m-acts"><button type="button" class="btn btn-sm" data-mod-edit="${esc(m.id)}">${ICON.edit}Editar</button><button type="button" class="btn btn-sm" data-sec-add="${esc(m.id)}">${ICON.plus}Agregar sección</button></span>`:''}
    </summary>
    <div class="mod-body">${fechas}${secListHTML(f,m.id,ed)}</div>
  </details>`;
}
function renderProject(){
  const box=$('#projectView');
  if(Listas.isOpen()&&Listas.isOpenFor(box)){setTimeout(render,500);return;}
  const r=rowOf(S.route.id);
  const back=`<a class="back" href="#${S.lastBoard}">${ICON.back}Volver al tablero</a>`;
  if(!r||(r.eliminado_en&&!S.isAdmin)){
    box.innerHTML=`<div class="pg">${back}<div class="empty"><h3>Este proyecto no está disponible</h3><p>Puede que se haya enviado a la papelera o que el enlace esté incompleto.</p></div></div>`;return;
  }
  const p=r.p,ed=canEdit(r),e=EST[estadoOf(p)],pr=progress(p),closed=closedP(p),ms=mods(p),fases=arr(p.fases);
  const s=parseD(p.fechaInicio),c=parseD(p.fechaCierre),u=units(p),allDone=!closed&&u.length&&u.every(Boolean);
  const progTxt=closed?(e.k==='mejoras'?'Proyecto terminado, con mejora en curso':(e.k==='mantenimiento'?'Proyecto terminado, con mantenimiento en curso':'Proyecto terminado')):(u.length?`${u.filter(Boolean).length} de ${u.length} partes hechas${ms.length?` en ${ms.length} ${ms.length===1?'módulo':'módulos'}${fases.length?' y secciones generales':''}`:''}`:'Agrega módulos o secciones para medir el avance');
  const estOpts=ESTADOS.filter(x=>!POST_EST.includes(x.k)||closed);
  const ft=parseD(p.fechaTentativa),tDias=ft?Math.round((ft-today())/DAY):null;
  const facts=[
    [resps(p).length>1?'Responsables':'Responsable',respText(p,'—')],
    ['Tipo',p.tipo||'—'],['Prioridad',PRIO_L[p.prioridad]||'Media'],
    ['Se ve con',(p.contacto&&p.contacto.nombre)||'—'],['Departamento',deptoOf(p)||'—'],
    ['Inicio',s?fmtD(p.fechaInicio):'Al arrancar'],
    ['Cierre',closed&&c?fmtD(p.fechaCierre):'Al terminar'],
    ['Duración',!s?'—':(closed&&c?nd(ndays(s,c)):`${nd(ndays(s,today()))} y contando`)],
    ['Última actividad',`${ago(r.actualizado_en)}, ${userNameOf(r.actualizado_por)}`]
  ];
  const alerts=[];
  if(r.eliminado_en)alerts.push(`<div class="alert bad"><b>Este proyecto está en la papelera.</b> Se borra definitivamente el ${esc(fmtDL(iso(addDays(new Date(r.eliminado_en),CFG.diasPapelera))))}. <button type="button" class="btn btn-sm" data-act="restore">Restaurar</button></div>`);
  if(isBlocked(p)){const b=p.bloqueo;alerts.push(`<div class="alert bad">${ICON.lock}<div><b>Bloqueado${b.espera?': esperando a '+esc(b.espera):''}.</b> ${esc(b.motivo||'')}<small>Desde ${esc(fmtD(b.desde))}${b.autorNombre?', lo marcó '+esc(b.autorNombre):''}</small></div>${ed?'<button type="button" class="btn btn-sm" data-act="unblock">Quitar bloqueo</button>':''}</div>`);}
  if(isStale(r))alerts.push(`<div class="alert warn"><div><b>Sin movimiento en ${nd(sinMovDias(r))}.</b> Nadie ha modificado este proyecto desde el ${esc(fmtDL(iso(new Date(r.actualizado_en))))}.</div></div>`);
  if(tentVencidaProy(p))alerts.push(`<div class="alert warn"><div><b>El cierre tentativo ya pasó</b> (${esc(fmtDL(p.fechaTentativa))}).${ed?' Cámbialo y anota el motivo, o cierra el proyecto.':''}</div>${ed?'<button type="button" class="btn btn-sm" data-act="tent">Cambiar cierre tentativo</button>':''}</div>`);
  const mv=modsVencidos(p);
  if(mv.length)alerts.push(`<div class="alert warn"><div><b>${mv.length===1?'Un módulo tiene':`${mv.length} módulos tienen`} el cierre tentativo vencido:</b> ${mv.map(m=>`${esc(m.nombre)} (${esc(fmtD(m.fechaTentativa))})`).join(', ')}.${ed?' Ábrelo para cambiar la fecha y anotar el motivo.':''}</div></div>`);
  const jv=mejsVencidas(p);
  if(jv.length)alerts.push(`<div class="alert warn"><div><b>${jv.length===1?'Una mejora tiene':`${jv.length} mejoras tienen`} el cierre tentativo vencido:</b> ${jv.map(j=>`"${esc(cut(j.descripcion,60))}" (${esc(fmtD(j.fechaTentativa))})`).join(', ')}.${ed?' Cambia la fecha y anota el motivo, o cierra la mejora.':''}</div></div>`);
  const kv=mantsVencidos(p);
  if(kv.length)alerts.push(`<div class="alert warn"><div><b>${kv.length===1?'Un mantenimiento tiene':`${kv.length} mantenimientos tienen`} el cierre tentativo vencido:</b> ${kv.map(j=>`"${esc(cut(j.descripcion,60))}" (${esc(fmtD(j.fechaTentativa))})`).join(', ')}.${ed?' Cambia la fecha y anota el motivo, o cierra el mantenimiento.':''}</div></div>`);
  if(!ed&&!r.eliminado_en)alerts.push(`<div class="alert info"><div>Solo los responsables del proyecto y los administradores pueden editarlo. Tú puedes consultarlo y descargar sus archivos.</div></div>`);

  const notas=arr(p.notas).slice().sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||''));
  const adj=arr(p.adjuntos).slice().sort((a,b)=>(b.subidoEn||'').localeCompare(a.subidoEn||''));
  const cambios=arr(p.cambiosTentativa).slice().reverse();
  const postSort=l=>l.slice().sort((a,b)=>(!!a.cierre-!!b.cierre)||(b.inicio||'').localeCompare(a.inicio||''));
  const mej=postSort(arr(p.mejoras)),man=postSort(arr(p.mantenimientos));
  const postBlock=(k,lst,sub)=>{const P=POST[k];return lst.length||closed?`<section class="block post-${k}">
          <div class="block-h"><h2>${P.Varios}</h2><span>${sub}</span><span class="sp"></span>${ed&&closed?`<button type="button" class="btn btn-sm" data-act="${k==='mej'?'mejora':'mant'}">${ICON.plus}Registrar ${P.uno}</button>`:''}</div>
          ${lst.length?`<ul class="mej-list">${lst.map(m=>postItemHTML(k,m,ed)).join('')}</ul>`:`<p class="muted-p">Sin ${P.varios} registrad${P.el==='la'?'as':'os'}.</p>`}
        </section>`:'';};

  box.innerHTML=`<article class="pg">
    ${back}
    <header class="pg-head">
      <div class="pg-title">
        <div class="pg-chips"><span class="chip" style="--c:var(${e.v})">${e.l}</span><span class="prio prio-${esc(PRIO_L[p.prioridad]?p.prioridad:'media')}">Prioridad ${(PRIO_L[p.prioridad]||'Media').toLowerCase()}</span>${p.tipo?`<span class="pg-tipo">${esc(p.tipo)}</span>`:''}</div>
        <h1 id="pgTitle">${esc(p.nombre||'Sin nombre')}</h1>
        ${p.descripcion?`<p class="pg-desc">${esc(p.descripcion)}</p>`:''}
      </div>
      <div class="pg-actions">
        ${ed?`<label class="sr" for="pgEstado">Estado</label><select id="pgEstado" class="status-select" style="--c:var(${e.v})">${estOpts.map(x=>`<option value="${x.k}"${x.k===e.k?' selected':''}>${x.l}</option>`).join('')}</select>
        <button type="button" class="btn btn-primary" data-act="edit">${ICON.edit}Editar</button>
        ${!closed?(isBlocked(p)?'<button type="button" class="btn" data-act="unblock">Quitar bloqueo</button>':`<button type="button" class="btn" data-act="block">${ICON.lock}Marcar bloqueado</button>`):''}`:''}
        <button type="button" class="btn" data-act="hist" aria-haspopup="dialog">${ICON.hist}Historial de cambios</button>
        <button type="button" class="btn" data-act="more" aria-haspopup="menu" aria-expanded="false">Más</button>
      </div>
    </header>
    ${alerts.join('')}
    <div class="pg-grid">
      <div class="pg-main">
        <section class="block">
          <div class="block-h"><h2>Avance</h2><span>${esc(progTxt)}</span></div>
          <div class="big-prog" style="--c:var(${e.v})"><span class="pct">${pr}%</span><div class="bar"><i style="width:${pr}%"></i></div></div>
          ${allDone&&ed?`<div class="done-banner"><p>Todas las secciones están hechas. ¿Cierras el proyecto? La fecha de cierre será la de la última sección terminada (${esc(fmtD(lastDoneDate(p)||todayIso()))}).</p><button type="button" class="btn btn-primary btn-sm" data-act="finish">Marcar como terminado</button></div>`:''}
        </section>

        ${e.k==='mantenimiento'?postBlock('mant',man,'Fallas y base de datos, después de terminar')+postBlock('mej',mej,'Algo nuevo que se agrega después de terminar'):postBlock('mej',mej,'Algo nuevo que se agrega después de terminar')+postBlock('mant',man,'Fallas y base de datos, después de terminar')}

        <section class="block">
          <div class="block-h"><h2>Módulos</h2><span>${ms.length?`${ms.length} ${ms.length===1?'módulo':'módulos'}; ábrelo para ver sus secciones`:'Partes del proyecto que avanzan por separado'}</span><span class="sp"></span>${ed?`<button type="button" class="btn btn-sm" data-act="addmod">${ICON.plus}Agregar módulo</button>`:''}</div>
          ${ms.map(m=>moduleHTML(p,m,ed)).join('')||'<p class="muted-p">Este proyecto no tiene módulos. Si es algo como un portal con varias partes, agrega una por módulo.</p>'}
        </section>

        <section class="block">
          <div class="block-h"><h2>${ms.length?'Secciones generales':'Secciones'}</h2><span>${ed?'Toca el estado para avanzarla; las fechas se ponen solas':'Etapas del proyecto'}</span><span class="sp"></span>${ed?`<button type="button" class="btn btn-sm" data-sec-add="">${ICON.plus}Agregar sección</button>`:''}</div>
          ${secListHTML(fases,'',ed)}
        </section>

        <section class="block">
          <div class="block-h"><h2>Bitácora</h2><span>Acuerdos, avances y pendientes</span><span class="sp"></span>${ed?`<button type="button" class="btn btn-sm btn-primary" data-act="note">${ICON.plus}Agregar nota</button>`:''}</div>
          ${notas.length?`<ul class="notes">${notas.map(nt=>`<li class="note"><header><span>${esc(fmtDT(nt.fecha))}</span>${nt.autorNombre?`<span>${esc(nt.autorNombre)}</span>`:''}<span class="sp"></span>${ed?`<button type="button" class="x" data-note-del="${esc(nt.id)}" aria-label="Eliminar nota">×</button>`:''}</header><p>${esc(nt.texto)}</p></li>`).join('')}</ul>`:'<p class="muted-p">Sin notas todavía.</p>'}
        </section>
      </div>

      <aside class="pg-side">
        <section class="card-s">
          <h2>Detalles</h2>
          <dl class="facts">${facts.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        </section>

        <section class="card-s">
          <div class="block-h"><h2>Cierre tentativo</h2><span class="sp"></span>${ed&&!closed?`<button type="button" class="btn btn-sm" data-act="tent">${p.fechaTentativa?'Cambiar':'Definir'}</button>`:''}</div>
          <p class="tent-big${tentVencidaProy(p)?' late':''}">${p.fechaTentativa?esc(fmtDL(p.fechaTentativa)):'Sin definir'}</p>
          <p class="tent-sub">${closed?(c&&ft?(c<=ft?'Se cerró a tiempo':`Se cerró ${nd(ndays(ft,c))} después`):'Proyecto cerrado'):(ft?(tDias<0?`Vencido hace ${nd(-tDias)}`:tDias===0?'Es hoy':`Faltan ${nd(tDias)}`):'Cada cambio pide un motivo y queda aquí')}</p>
          ${cambios.length?`<ol class="tent-log">${cambios.map(x=>`<li><b>${x.de?esc(fmtD(x.de))+' → ':''}${esc(fmtD(x.a))}</b>${x.motivo?`<span>${esc(x.motivo)}</span>`:'<span>Fecha inicial</span>'}<small>${esc(x.autorNombre||'')}${x.fecha?', '+esc(fmtDT(x.fecha)):''}</small></li>`).join('')}</ol>`:''}
        </section>

        <section class="card-s">
          <div class="block-h"><h2>Adjuntos</h2><span>${adj.length||''}</span><span class="sp"></span>${ed?'<button type="button" class="btn btn-sm btn-primary" data-act="attach">Adjuntar</button>':''}</div>
          ${adj.length?`<ul class="adj-list">${adj.map(a=>`<li class="adj"><span class="adj-ext">${esc(extOf(a.nombre))}</span>
            <div class="adj-info"><b title="${esc(a.nombre)}">${esc(a.nombre)}</b><small>${esc(fmtSize(a.tamano))}, ${esc(fmtD(iso(new Date(a.subidoEn))))}${a.autorNombre?', '+esc(a.autorNombre):''}</small></div>
            <button type="button" class="icon-btn sm" data-adj-dl="${esc(a.id)}" aria-label="Descargar ${esc(a.nombre)}" title="Descargar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12M7 11l5 5 5-5M5 20h14"/></svg></button>
            ${ed?`<button type="button" class="x" data-adj-del="${esc(a.id)}" aria-label="Eliminar ${esc(a.nombre)}">×</button>`:''}</li>`).join('')}</ul>`:'<p class="muted-p">Sin archivos adjuntos.</p>'}
        </section>

        <p class="d-meta">${p.creado?'Creado el '+esc(fmtDT(p.creado)):''}</p>
      </aside>
    </div>
  </article>`;
  const sel=$('#pgEstado');if(sel)Listas.enhanceSelect(sel);
}
function tentStatus(ft,cierre){
  const f=parseD(ft),c=parseD(cierre);
  if(c)return f?(c<=f?`Se cerró el ${fmtD(cierre)}, a tiempo`:`Se cerró el ${fmtD(cierre)}, ${nd(ndays(f,c))} después`):`Se cerró el ${fmtD(cierre)}`;
  if(!f)return 'Sin cierre tentativo';
  const d=Math.round((f-today())/DAY);
  return d<0?`Vencido hace ${nd(-d)}`:d===0?'Vence hoy':`Faltan ${nd(d)}`;
}
function tentLogHTML(o,cls){
  const l=arr(o.cambiosTentativa).slice().reverse();
  return l.length?`<ol class="tent-log ${cls||''}">${l.map(x=>`<li><b>${x.de?esc(fmtD(x.de))+' → ':''}${esc(fmtD(x.a))}</b>${x.motivo?`<span>${esc(x.motivo)}</span>`:'<span>Fecha inicial</span>'}<small>${esc(x.autorNombre||'')}${x.fecha?', '+esc(fmtDT(x.fecha)):''}</small></li>`).join('')}</ol>`:'';
}
function postItemHTML(k,m,ed){
  const P=POST[k],ms=parseD(m.inicio),mc=parseD(m.cierre),late=mejTentVencida(m);
  return `<li class="mej ${k}${m.cierre?' closed':''}" style="--c:var(${P.v})">
    <div class="mej-top">${k==='mant'&&MANT_T[m.tipo]?`<span class="mt-tipo t-${esc(m.tipo)}">${MANT_T[m.tipo]}</span>`:''}<p>${esc(m.descripcion)}</p>${ed&&!m.cierre?`<button type="button" class="btn btn-sm" data-post-close="${esc(m.id)}" data-kind="${k}">Cerrar ${P.uno}</button>`:''}</div>
    <small>Desde ${esc(fmtD(m.inicio))}${m.cierre?`, ${P.cerrado} el ${esc(fmtD(m.cierre))} (${nd(ms&&mc?ndays(ms,mc):0)})`:`, ${P.abierto}${ms?', lleva '+nd(ndays(ms,today())):''}`}${m.autorNombre?'. Registró '+esc(m.autorNombre):''}</small>
    <div class="m-dates mej-dates${late?' late':''}">
      <div><span>Cierre tentativo</span><b>${m.fechaTentativa?esc(fmtD(m.fechaTentativa)):'Sin definir'}</b></div>
      <p class="m-st">${esc(tentStatus(m.fechaTentativa,m.cierre))}</p>
      ${ed&&!m.cierre?`<button type="button" class="btn btn-sm" data-post-tent="${esc(m.id)}" data-kind="${k}">${m.fechaTentativa?'Cambiar':'Definir'} cierre tentativo</button>`:''}
    </div>
    ${tentLogHTML(m,'m-log')}
  </li>`;
}
function histListHTML(){
  const H=S.hist;
  if(H.error)return `<p class="muted-p">${esc(H.error)}</p>`;
  if(!H.rows.length)return `<p class="muted-p">${H.loading?'Cargando…':'Sin cambios registrados todavía.'}</p>`;
  return `<ol class="hist">${H.rows.map(h=>`<li><span class="h-when">${esc(fmtDT(h.fecha))}</span><span><b>${esc(h.usuario_nombre||'Sistema')}</b> ${esc(lcFirst(h.accion))}</span></li>`).join('')}</ol>${H.rows.length>=H.limit?'<button type="button" class="btn btn-sm btn-ghost" data-hist-more>Ver más</button>':''}`;
}
function refreshHistModal(){const b=document.getElementById('histBox');if(b&&MD&&MD.hist)b.innerHTML=histListHTML();}
function openHistorial(id){
  const r=rowOf(id);if(!r)return;
  if(S.hist.id!==id)S.hist={id,rows:[],limit:30,loading:true,error:''};
  modal({
    title:'Historial de cambios',sub:r.p.nombre||'',viewOnly:true,wide:true,hist:true,
    body:`<div id="histBox" class="hist-box">${histListHTML()}</div>`,
    onOpen(){
      $('#histBox').addEventListener('click',e=>{if(e.target.closest('[data-hist-more]')){S.hist.limit+=50;S.hist.loading=true;loadHistory(id);}});
    }
  });
  loadHistory(id);
}
function lcFirst(s){s=String(s||'');return s.charAt(0).toLowerCase()+s.slice(1);}
let histTimer=null;
async function loadHistory(id,quiet){
  if(!sb||!id||!(MD&&MD.hist))return;
  if(quiet){clearTimeout(histTimer);histTimer=setTimeout(()=>loadHistory(id,false),700);return;}
  if(S.hist.id!==id)S.hist={id,rows:[],limit:30,loading:true,error:''};
  const {data,error}=await sb.from('historial').select('id,fecha,usuario_nombre,accion').eq('proyecto_id',id).order('id',{ascending:false}).limit(S.hist.limit);
  if(S.hist.id!==id)return;
  S.hist.loading=false;
  if(error)S.hist.error=/relation|does not exist|schema cache|not find/i.test(error.message||'')?'El historial se activa al correr actualizacion_v2_supabase.sql en Supabase.':'No se pudo cargar el historial: '+errText(error);
  else{S.hist.rows=data||[];S.hist.error='';}
  refreshHistModal();
}

/* ---------- Ventanas emergentes del proyecto ---------- */
function openProjectForm(id){
  const r=id?rowOf(id):null,p=r?r.p:null;
  const base=p?clone(p):null;
  const e0=p?estadoOf(p):'espera';
  const estOpts=ESTADOS.filter(e=>!POST_EST.includes(e.k)||e0===e.k).map(e=>[e.k,e.l]);
  let rsel=p?resps(p):(S.userId&&S.team.some(t=>t.id===S.userId)?[{id:S.userId,nombre:teamName(S.userId)}]:[]);
  if(!p&&S.f.resp){const x=allPeople().find(z=>z.id===S.f.resp);if(x)rsel=[x];}
  const tent0=p?p.fechaTentativa||'':'';
  modal({
    title:p?'Editar proyecto':'Nuevo proyecto',
    ok:p?'Guardar cambios':'Crear proyecto',wide:true,
    body:`<div class="grid2">
      ${F.text('nombre','Nombre del proyecto',p&&p.nombre,{full:true,auto:true})}
      ${F.area('descripcion','Descripción',p&&p.descripcion,{ph:'Qué se busca resolver y para quién'})}
      ${F.people('fResps','Responsables')}
      ${F.text('tipo','Tipo',p?p.tipo:(S.f.tipo||''),{max:60,combo:'tipo'})}
      ${F.select('prioridad','Prioridad',[['alta','Alta'],['media','Media'],['baja','Baja']],p&&PRIO_L[p.prioridad]?p.prioridad:'media')}
      ${F.text('contactoNombre','Se ve con',p&&p.contacto&&p.contacto.nombre,{max:80,ph:'Nombre de la persona'})}
      ${F.text('contactoDepto','Departamento',p?deptoOf(p):(S.f.depto||''),{max:60,ph:'Ej. Recursos Humanos',combo:'depto'})}
      ${F.select('estado','Estado',estOpts,e0)}
      ${F.date('fechaInicio','Fecha de inicio',p&&p.fechaInicio,{max:todayIso(),hint:'Si la dejas vacía, se pone sola cuando arranque.'})}
      ${F.date('fechaTentativa','Cierre tentativo',tent0,{hint:p&&tent0?'Si la cambias, se te pedirá el motivo.':'Opcional. Se puede ir ajustando.'})}
      ${F.date('fechaCierre','Fecha de cierre',p&&p.fechaCierre,{id:'fCierreWrap',max:todayIso(),hidden:true,hint:'Se pone sola al terminar; cámbiala solo para registrar proyectos pasados.'})}
      <label class="full" id="fMotivoWrap" hidden>Motivo del cambio de cierre tentativo<textarea name="motivoTent" maxlength="500" placeholder="Ej. Calidad pidió una validación adicional"></textarea></label>
      ${p?'':F.area('modsInit','Módulos','',{hint:'Opcional, uno por línea, para proyectos con partes que avanzan por separado.',ph:'Vacaciones&#10;Movimiento de personal'})}
      ${p?'':F.area('secsInit','Secciones generales','',{hint:'Opcional, una por línea. Sus fechas se ponen solas al avanzarlas.',ph:'Levantamiento&#10;Desarrollo&#10;Pruebas con usuarios&#10;Liberación'})}
    </div>`,
    onOpen(f){
      S.formResps=rsel;
      mountPeople($('#fResps'),rsel,list=>{S.formResps=list;});
      Listas.mountCombo(f.tipo,allTipos);Listas.mountCombo(f.contactoDepto,allDeptos);
      const sync=()=>{
        const st=f.estado.value,closing=st==='terminado'||POST_EST.includes(st);
        $('#fCierreWrap').hidden=!closing;if(closing&&!f.fechaCierre.value)f.fechaCierre.value=todayIso();
        $('#fMotivoWrap').hidden=!(p&&tent0&&f.fechaTentativa.value!==tent0);
      };
      f.estado.addEventListener('change',sync);f.fechaTentativa.addEventListener('input',sync);f.fechaTentativa.addEventListener('change',sync);
      sync();
    },
    async onSubmit(f){
      const v=k=>(f[k]?f[k].value:'').trim();
      const est=f.estado.value,closing=est==='terminado'||POST_EST.includes(est);
      if(!v('nombre'))return modalErr('Escribe el nombre del proyecto.',f.nombre),false;
      if(v('fechaInicio')&&parseD(v('fechaInicio'))>today())return modalErr('La fecha de inicio no puede ser futura.',f.fechaInicio),false;
      if(closing&&v('fechaCierre')&&parseD(v('fechaCierre'))>today())return modalErr('La fecha de cierre no puede ser futura.',f.fechaCierre),false;
      if(closing&&v('fechaInicio')&&v('fechaCierre')&&parseD(v('fechaCierre'))<parseD(v('fechaInicio')))return modalErr('La fecha de cierre no puede ser antes del inicio.',f.fechaCierre),false;
      const tent=v('fechaTentativa'),tentChanged=tent!==tent0;
      if(p&&tent0&&tentChanged&&!v('motivoTent'))return modalErr('Escribe el motivo del cambio de cierre tentativo.',f.motivoTent),false;
      const rs=(S.formResps||[]).slice();
      const apply=q=>{
        Object.assign(q,{nombre:v('nombre'),descripcion:v('descripcion'),tipo:v('tipo'),prioridad:f.prioridad.value,fechaInicio:v('fechaInicio'),
          contacto:{nombre:v('contactoNombre'),departamento:v('contactoDepto')}});
        delete q.fechaFin;
        setResps(q,rs);
        if((q.fechaTentativa||'')!==tent&&(tentChanged||!p)){
          q.cambiosTentativa=arr(q.cambiosTentativa).concat(Object.assign({de:q.fechaTentativa||'',a:tent,motivo:p&&tent0?v('motivoTent'):''},stamp())).slice(-100);
          q.fechaTentativa=tent;
        }
        setEstado(q,est);
        if(closing){
          if(v('fechaCierre'))q.fechaCierre=v('fechaCierre');
          if(!q.fechaInicio||parseD(q.fechaInicio)>parseD(q.fechaCierre))q.fechaInicio=v('fechaInicio')||q.fechaCierre;
        }
      };
      if(p){
        return await mutate(id,apply,{toast:'Guardado con éxito',conflict:latest=>changedFields(base,latest,[
          ['nombre','el nombre'],['descripcion','la descripción'],['tipo','el tipo'],['prioridad','la prioridad'],
          ['responsables','los responsables',o=>resps(o).map(x=>x.id).sort()],['contacto','con quién se ve',o=>[o.contacto&&o.contacto.nombre||'',deptoOf(o)]],
          ['estado','el estado',o=>estadoOf(o)],['fechaTentativa','el cierre tentativo',o=>o.fechaTentativa||'']])});
      }
      const now=new Date().toISOString();
      const lines=k=>v(k).split('\n').map(s=>s.trim()).filter(Boolean).slice(0,40);
      const q={id:uid('p'),estado:'espera',fases:[],modulos:[],mejoras:[],mantenimientos:[],notas:[],adjuntos:[],historial:[{estado:'espera',fecha:now}],creado:now,creadoPor:S.userId||''};
      apply(q);
      q.fases=lines('secsInit').map(n=>({id:uid('f'),nombre:n,estado:'pendiente',inicio:'',fin:''}));
      q.modulos=lines('modsInit').map(n=>({id:uid('m'),nombre:n,responsables:[],estado:'espera',fechaInicio:'',fases:[]}));
      closeModal();
      await createProject(q);
      return true;
    }
  });
}
function pushTent(o,nueva,mot){
  o.cambiosTentativa=arr(o.cambiosTentativa).concat(Object.assign({de:o.fechaTentativa||'',a:nueva,motivo:mot},stamp())).slice(-100);
  o.fechaTentativa=nueva;
}
function openTentativa(id,mid,jid,kind){
  const r=rowOf(id);if(!r)return;const m=mid?getMod(r.p,mid):null;if(mid&&!m)return;
  const P=POST[kind||'mej'];
  const j=jid?postItems(r.p,P.k).find(x=>x.id===jid):null;if(jid&&!j)return;
  const o=m||j||r.p,prev=o.fechaTentativa||'',quien=m?`el módulo "${m.nombre}"`:(j?`${P.el} ${P.uno}`:'el proyecto');
  const pre=m?m.nombre+'. ':(j?`${P.Uno}: ${cut(j.descripcion,80)}. `:'');
  modal({
    title:(prev?'Cambiar cierre tentativo':'Definir cierre tentativo')+(m?' del módulo':(j?` ${P.el==='la'?'de la':'del'} ${P.uno}`:'')),
    sub:prev?`${pre}Actual: ${fmtDL(prev)}. El motivo queda guardado en ${quien}.`:`${pre}Fecha en que se espera cerrar ${quien}. Se puede ir ajustando.`,
    ok:'Guardar fecha',
    body:`<div class="grid2">${F.date('fecha','Nueva fecha',prev||'')}<span></span>${F.area('motivo',prev?'Motivo del cambio':'Comentario (opcional)','',{max:500,ph:prev?'Ej. Se esperan datos de Calidad':'',auto:false})}</div>`,
    async onSubmit(f){
      const nueva=f.fecha.value,mot=f.motivo.value.trim();
      if(!nueva)return modalErr('Elige la fecha.',f.fecha),false;
      if(nueva===prev)return modalErr('Es la misma fecha que ya tiene.',f.fecha),false;
      if(prev&&!mot)return modalErr('Escribe el motivo del cambio.',f.motivo),false;
      return await mutate(id,q=>{
        const t=mid?getMod(q,mid):(jid?postItems(q,P.k).find(x=>x.id===jid):q);if(!t)return false;
        if(jid&&t.cierre)return false;
        pushTent(t,nueva,mot);
      },{toast:(prev?'Cierre tentativo actualizado':'Cierre tentativo definido')+(m?' en el módulo':(j?` en ${P.el} ${P.uno}`:''))});
    }
  });
}
function openBlock(id){
  modal({
    title:'Marcar como bloqueado',sub:'El proyecto aparecerá en "Requieren atención" hasta que se quite el bloqueo.',ok:'Marcar bloqueado',
    body:`<div class="grid2">${F.area('motivo','¿Por qué está detenido?','',{max:500,ph:'Ej. Falta el acceso a SAP',auto:true})}${F.text('espera','Esperando a',(rowOf(id).p.contacto||{}).departamento||'',{full:true,max:80,ph:'Área o persona',combo:'depto'})}</div>`,
    onOpen(f){Listas.mountCombo(f.espera,allDeptos);},
    async onSubmit(f){
      const motivo=f.motivo.value.trim();
      if(!motivo)return modalErr('Escribe por qué está detenido.',f.motivo),false;
      return await mutate(id,q=>{q.bloqueo=Object.assign({activo:true,motivo,espera:f.espera.value.trim(),desde:todayIso()},stamp());},{toast:'Proyecto marcado como bloqueado'});
    }
  });
}
function openUnblock(id){
  const b=(rowOf(id).p.bloqueo)||{};
  modal({
    title:'Quitar bloqueo',sub:`Bloqueado desde ${fmtD(b.desde)}: ${b.motivo||''}`,ok:'Quitar bloqueo',
    body:`<div class="grid2">${F.area('res','¿Qué se resolvió? (opcional)','',{max:500,auto:true})}</div>`,
    async onSubmit(f){return await mutate(id,q=>{endBlock(q,f.res.value.trim());},{toast:'Bloqueo quitado'});}
  });
}
function openModuleForm(pid,mid){
  const r=rowOf(pid);if(!r)return;const m=mid?getMod(r.p,mid):null;if(mid&&!m)return;
  const base=m?clone(m):null;
  let rsel=m?resps(m):[];
  modal({
    title:m?'Editar módulo':'Agregar módulo',sub:r.p.nombre,ok:m?'Guardar cambios':'Agregar módulo',
    danger:m?{label:'Eliminar módulo',fn:async()=>{
      if(!await confirmAsk(`¿Eliminar el módulo "${m.nombre}" y sus secciones?`,'Eliminar módulo',{danger:true}))return false;
      return await mutate(pid,q=>{q.modulos=mods(q).filter(x=>x.id!==mid);},{toast:'Módulo eliminado'});
    }}:null,
    body:`<div class="grid2">
      ${F.text('nombre','Nombre del módulo',m&&m.nombre,{full:true,max:100,auto:true})}
      ${F.people('mResps','Responsables')}
      ${F.select('estado','Estado',MOD_ESTADOS.map(e=>[e.k,e.l]),m?estadoOf(m):'espera')}
      ${F.date('fechaInicio','Inicio',m&&m.fechaInicio,{max:todayIso(),hint:'Se pone sola al avanzar su primera sección.'})}
      ${F.date('fechaTentativa','Cierre tentativo',m&&m.fechaTentativa,{hint:m&&m.fechaTentativa?'Si la cambias, se te pedirá el motivo.':'Opcional. Se puede ir ajustando.'})}
      ${F.date('fechaCierre','Fecha de cierre',m&&m.fechaCierre,{id:'mCierreWrap',max:todayIso(),hidden:!(m&&modDone(m)),hint:'Se pone sola al terminar sus secciones; cámbiala si se cerró otro día.'})}
      <label class="full" id="mMotivoWrap" hidden>Motivo del cambio de cierre tentativo<textarea name="motivoTent" maxlength="500" placeholder="Ej. El área pidió una validación adicional"></textarea></label>
    </div>`,
    onOpen(f){
      S.modResps=rsel;
      mountPeople($('#mResps'),rsel,list=>{S.modResps=list;},{placeholder:respText(r.p)?`Igual que el proyecto (${respText(r.p)})`:'Elegir responsables'});
      const t0=m&&m.fechaTentativa||'';
      const sync=()=>{
        $('#mCierreWrap').hidden=f.estado.value!=='terminado';
        if(f.estado.value==='terminado'&&!f.fechaCierre.value)f.fechaCierre.value=todayIso();
        $('#mMotivoWrap').hidden=!(t0&&f.fechaTentativa.value!==t0);
      };
      f.estado.addEventListener('change',sync);f.fechaTentativa.addEventListener('input',sync);f.fechaTentativa.addEventListener('change',sync);
      sync();
    },
    async onSubmit(f){
      const nombre=f.nombre.value.trim();
      if(!nombre)return modalErr('Escribe el nombre del módulo.',f.nombre),false;
      const rs=(S.modResps||[]).slice(),est=f.estado.value;
      const fi=f.fechaInicio.value,fc=est==='terminado'?f.fechaCierre.value:'',tent=f.fechaTentativa.value,t0=m&&m.fechaTentativa||'';
      if(fi&&parseD(fi)>today())return modalErr('La fecha de inicio no puede ser futura.',f.fechaInicio),false;
      if(fc&&parseD(fc)>today())return modalErr('La fecha de cierre no puede ser futura.',f.fechaCierre),false;
      if(fi&&fc&&parseD(fc)<parseD(fi))return modalErr('El cierre no puede ser antes del inicio.',f.fechaCierre),false;
      if(t0&&tent!==t0&&!f.motivoTent.value.trim())return modalErr('Escribe el motivo del cambio de cierre tentativo.',f.motivoTent),false;
      const fechas=x=>{
        if(fi)x.fechaInicio=fi;
        if(est==='terminado'&&fc){x.fechaCierre=fc;if(!x.fechaInicio||parseD(x.fechaInicio)>parseD(fc))x.fechaInicio=fc;}
        if((x.fechaTentativa||'')!==tent&&tent!==t0)pushTent(x,tent,t0?f.motivoTent.value.trim():'');
      };
      if(!m){
        const nm={id:uid('m'),nombre,responsables:[],estado:'espera',fechaInicio:'',fases:[]};
        setResps(nm,rs);
        return await mutate(pid,q=>{const x=clone(nm);setEstado(x,est);fechas(x);q.modulos=mods(q).concat(x);if(est!=='espera')touchStart(q);},{toast:'Módulo agregado'});
      }
      return await mutate(pid,q=>{
        const x=getMod(q,mid);if(!x)return false;
        x.nombre=nombre;setResps(x,rs);setEstado(x,est);
        if(!fi&&est==='espera')x.fechaInicio='';
        fechas(x);
        if(est!=='espera')touchStart(q);
      },{toast:'Módulo actualizado',conflict:latest=>{const lm=getMod(latest,mid);return lm?changedFields(base,lm,[['nombre','el nombre del módulo'],['estado','el estado del módulo',o=>estadoOf(o)],['responsables','los responsables del módulo',o=>resps(o).map(z=>z.id).sort()],['fechaTentativa','el cierre tentativo del módulo',o=>o.fechaTentativa||'']]):['el módulo'];}});
    }
  });
}
function openSectionForm(pid,scope,sid){
  const r=rowOf(pid);if(!r)return;
  const fs=fasesRef(clone(r.p),scope)||[];const sec=sid?fs.find(x=>x.id===sid):null;if(sid&&!sec)return;
  const m=scope?getMod(r.p,scope):null;
  const st0=sec?(SEC_L[sec.estado]?sec.estado:'pendiente'):'pendiente';
  modal({
    title:sec?'Editar sección':'Agregar sección',sub:m?`Módulo: ${m.nombre}`:`Sección general de ${r.p.nombre}`,ok:sec?'Guardar cambios':'Agregar sección',
    danger:sec?{label:'Eliminar sección',fn:async()=>{
      if(!await confirmAsk(`¿Eliminar la sección "${sec.nombre}"?`,'Eliminar sección',{danger:true}))return false;
      return await mutate(pid,q=>{const l=fasesRef(q,scope);if(!l)return false;const k=l.findIndex(x=>x.id===sid);if(k<0)return false;l.splice(k,1);if(scope)syncModule(getMod(q,scope));},{toast:'Sección eliminada'});
    }}:null,
    body:`<div class="grid2">
      ${F.text('nombre','Nombre de la sección',sec&&sec.nombre,{full:true,max:100,auto:true})}
      ${F.select('estado','Estado',Object.entries(SEC_L),st0)}
      <span></span>
      ${sec?F.date('inicio','Inicio',sec.inicio,{id:'sIniWrap',max:todayIso()})+F.date('fin','Terminó',sec.fin,{id:'sFinWrap',max:todayIso()}):''}
    </div>`,
    onOpen(f){
      if(!sec)return;
      const sync=()=>{const s=f.estado.value;$('#sIniWrap').hidden=s==='pendiente';$('#sFinWrap').hidden=s!=='hecha';};
      f.estado.addEventListener('change',sync);sync();
    },
    async onSubmit(f){
      const nombre=f.nombre.value.trim(),st=f.estado.value;
      if(!nombre)return modalErr('Escribe el nombre de la sección.',f.nombre),false;
      if(!sec){
        const ns={id:uid('f'),nombre,estado:'pendiente',inicio:'',fin:''};
        return await mutate(pid,q=>{const l=fasesRef(q,scope);if(!l)return false;l.push(ns);
          if(st!=='pendiente')setSecState(q,scope,ns.id,st);
          else if(scope){const x=getMod(q,scope);if(modDone(x)){x.estado='progreso';delete x.fechaCierre;}}
        },{toast:'Sección agregada'});
      }
      const ini=f.inicio.value,fin=f.fin.value;
      if((ini&&parseD(ini)>today())||(fin&&parseD(fin)>today()))return modalErr('Las fechas no pueden ser futuras.'),false;
      if(st==='hecha'&&ini&&fin&&parseD(fin)<parseD(ini))return modalErr('La fecha en que terminó no puede ser antes del inicio.',f.fin),false;
      return await mutate(pid,q=>{
        const l=fasesRef(q,scope);const x=l&&l.find(z=>z.id===sid);if(!x)return false;
        x.nombre=nombre;
        if(st!==x.estado||ini!==(x.inicio||'')||fin!==(x.fin||''))setSecState(q,scope,sid,st,{inicio:ini,fin:fin});
      },{toast:'Sección actualizada'});
    }
  });
}
function openNote(pid){
  modal({
    title:'Agregar nota',sub:rowOf(pid).p.nombre,ok:'Agregar nota',
    body:`<div class="grid2">${F.area('t','Nota','',{max:2000,ph:'Ej. Se validó el módulo de vacaciones con RRHH; falta la prueba con jefes.',auto:true})}</div>`,
    async onSubmit(f){
      const t=f.t.value.trim();if(!t)return modalErr('Escribe la nota.',f.t),false;
      const nt=Object.assign({id:uid('n'),texto:t},stamp());
      return await mutate(pid,q=>{q.notas=arr(q.notas).concat(nt).slice(-300);},{toast:'Nota agregada'});
    }
  });
}
function openMejora(id){openPostForm(id,'mej');}
function openMantForm(id){openPostForm(id,'mant');}
function openPostForm(id,k){
  const r=rowOf(id);if(!r)return;const p=r.p,P=POST[k];
  if(!closedP(p)||!parseD(p.fechaCierre)){toast(`Solo un proyecto terminado puede pasar a ${k==='mej'?'mejora':'mantenimiento'}. Primero márcalo como terminado.`,'info');return;}
  const sigue=k==='mej'&&estadoOf(p)==='mantenimiento'?' Seguirá en Mantenimiento mientras tenga mantenimientos abiertos.':'';
  modal({
    title:`Registrar ${P.uno}`,sub:`"${p.nombre}" se cerró el ${fmtD(p.fechaCierre)}. ${k==='mej'?'Una mejora es algo nuevo que se agrega al proyecto.':'Un mantenimiento corrige una falla o atiende la base de datos del proyecto.'}${sigue}`,ok:`Registrar ${P.uno}`,
    body:`<div class="grid2">${k==='mant'?F.select('tipo','Tipo de mantenimiento',[['falla','Falla'],['bd','Base de datos']],'falla'):''}${F.area('descripcion',k==='mej'?'¿Qué mejora se detectó?':'¿Qué se va a corregir o atender?','',{max:1000,ph:k==='mej'?'Ej. Agregar el desglose por línea que pidió gerencia':'Ej. El reporte semanal no trae los datos de la planta 2',auto:true})}${F.date('inicio',`Inicio ${P.el==='la'?'de la':'del'} ${P.uno}`,todayIso(),{max:todayIso()})}${F.date('tent','Cierre tentativo (opcional)','',{hint:'Se puede ir ajustando; cada cambio pide un motivo.'})}</div>`,
    onOpen(f){f.inicio.min=p.fechaCierre;const sm=()=>{f.tent.min=f.inicio.value||todayIso();};f.inicio.addEventListener('change',sm);sm();},
    async onSubmit(f){
      const desc=f.descripcion.value.trim(),ini=f.inicio.value||todayIso();
      if(!desc)return modalErr(k==='mej'?'Describe la mejora que se detectó.':'Describe qué se va a corregir o atender.',f.descripcion),false;
      if(parseD(ini)<parseD(p.fechaCierre))return modalErr(`${P.el==='la'?'La':'El'} ${P.uno} no puede iniciar antes del cierre del proyecto (${fmtD(p.fechaCierre)}).`,f.inicio),false;
      if(parseD(ini)>today())return modalErr('La fecha de inicio no puede ser futura.',f.inicio),false;
      const tent=f.tent.value;
      if(tent&&parseD(tent)<parseD(ini))return modalErr(`El cierre tentativo no puede ser antes del inicio ${P.el==='la'?'de la':'del'} ${P.uno}.`,f.tent),false;
      const mj=Object.assign({id:uid(P.pref),descripcion:desc,inicio:ini,cierre:''},k==='mant'?{tipo:f.tipo.value==='bd'?'bd':'falla'}:{},stamp());
      if(tent)pushTent(mj,tent,'');
      return await mutate(id,q=>{q[P.key]=arr(q[P.key]).concat(mj);setEstado(q,postEstado(q));},{toast:`${P.Uno} ${P.registrado}`});
    }
  });
}
function openPassword(){
  modal({
    title:'Cambiar contraseña',ok:'Guardar contraseña',
    body:`<div class="grid2"><input type="text" name="u" autocomplete="username" value="${esc(S.userName)}" hidden>
      <label class="full">Nueva contraseña<input type="password" name="a" autocomplete="new-password" maxlength="72" autofocus></label>
      <label class="full">Confírmala<input type="password" name="b" autocomplete="new-password" maxlength="72"></label>
      <p class="hint full">Mínimo 8 caracteres, con letras y números.</p></div>`,
    async onSubmit(f){
      const a=f.a.value,b=f.b.value;
      const bad=a.length<8?'La contraseña debe tener al menos 8 caracteres.':(!/[A-Za-z]/.test(a)||!/\d/.test(a))?'La contraseña debe tener letras y números.':(a!==b?'Las dos contraseñas no coinciden.':'');
      if(bad)return modalErr(bad,f.a),false;
      await callFn('cambiar_password',{nueva:a});
      try{await sb.auth.refreshSession();}catch(e){}
      toast('Contraseña actualizada');
      return true;
    }
  });
}
async function moveTo(id,est){
  const r=rowOf(id);if(!r||estadoOf(r.p)===est)return;
  if(est==='mejoras'){openMejora(id);return;}
  if(est==='mantenimiento'){openMantForm(id);return;}
  await mutate(id,q=>setEstado(q,est),{toast:est==='terminado'?'Proyecto terminado':`Estado cambiado a ${EST[est].l}`});
}

/* ---------- Adjuntos ---------- */
function openAdjuntar(pid){
  const r=rowOf(pid);if(!r||!canEdit(r))return;
  S.adjProjectId=pid;
  $('#adjSub').textContent=`Proyecto: ${r.p.nombre||'Sin nombre'}. Máximo ${MAX_ADJ_MB} MB por archivo.`;
  if(window.BasketUploader)window.BasketUploader.reset();
  $('#adjDlg').showModal();
}
/* Gancho de la canasta: sube el archivo real a Supabase Storage */
window.onBasketUpload=async function(file){
  if(!file)throw new Error('primero elige un archivo');
  const pid=S.adjProjectId,r=rowOf(pid);
  if(!r)throw new Error('el proyecto ya no existe');
  if(file.size>MAX_ADJ)throw new Error(`pasa del tamaño máximo (${MAX_ADJ_MB} MB)`);
  const id=uid('a');
  const meta=Object.assign({id,nombre:file.name,tamano:file.size,tipo:file.type||'',subidoEn:new Date().toISOString(),ruta:`${pid}/${id}-${safeName(file.name)}`},stamp());
  delete meta.fecha;
  const {error}=await sb.storage.from(BUCKET).upload(meta.ruta,file,{contentType:file.type||'application/octet-stream',upsert:false,cacheControl:'3600'});
  if(error)throw new Error(storageMsg(error));
  const ok=await mutate(pid,q=>{q.adjuntos=arr(q.adjuntos).concat(meta);},{toast:'Archivo subido'});
  if(!ok){await sb.storage.from(BUCKET).remove([meta.ruta]);throw new Error('no se pudo registrar en el proyecto');}
};
async function downloadAdj(pid,aid){
  const a=arr((rowOf(pid)||{p:{}}).p.adjuntos).find(x=>x.id===aid);if(!a)return;
  const {data,error}=await sb.storage.from(BUCKET).createSignedUrl(a.ruta,60,{download:a.nombre});
  if(error||!data||!data.signedUrl){toast('No se pudo descargar: '+storageMsg(error),'err');return;}
  const link=document.createElement('a');link.href=data.signedUrl;link.rel='noopener';link.target='_blank';
  document.body.appendChild(link);link.click();link.remove();
}
async function deleteAdj(pid,aid){
  const a=arr((rowOf(pid)||{p:{}}).p.adjuntos).find(x=>x.id===aid);if(!a)return;
  if(!await confirmAsk(`¿Eliminar "${a.nombre}"? El archivo se borra y no se puede recuperar.`,'Eliminar archivo',{danger:true}))return;
  const ok=await mutate(pid,p=>{p.adjuntos=arr(p.adjuntos).filter(x=>x.id!==aid);},{toast:'Archivo eliminado'});
  if(ok&&a.ruta)await sb.storage.from(BUCKET).remove([a.ruta]);
}

/* ---------- Eventos de la página del proyecto ---------- */
function bindProject(){
  const box=$('#projectView');
  box.addEventListener('toggle',e=>{const d=e.target;if(d.matches&&d.matches('details.mod')){if(d.open)S.modOpen.add(d.dataset.mod);else S.modOpen.delete(d.dataset.mod);}},true);
  box.addEventListener('change',e=>{if(e.target.id==='pgEstado'){const v=e.target.value;e.target.value=estadoOf(rowOf(S.route.id).p);Listas.syncSelect(e.target);moveTo(S.route.id,v);}});
  box.addEventListener('click',async e=>{
    const id=S.route.id,t=e.target;
    const act=t.closest('[data-act]');
    if(act){
      const a=act.dataset.act;
      if(a==='edit')openProjectForm(id);
      else if(a==='block')openBlock(id);
      else if(a==='unblock')openUnblock(id);
      else if(a==='tent')openTentativa(id);
      else if(a==='note')openNote(id);
      else if(a==='attach')openAdjuntar(id);
      else if(a==='mejora')openMejora(id);
      else if(a==='mant')openMantForm(id);
      else if(a==='addmod')openModuleForm(id);
      else if(a==='hist')openHistorial(id);
      else if(a==='restore'){if(await setTrash(id,false))render();}
      else if(a==='finish')mutate(id,p=>{const last=lastDoneDate(p);setEstado(p,'terminado');if(last)p.fechaCierre=last;if(!p.fechaInicio||parseD(p.fechaInicio)>parseD(p.fechaCierre))p.fechaInicio=p.fechaCierre;},{toast:'Proyecto terminado'});
      else if(a==='more'){
        const r=rowOf(id),items=[{label:'Exportar a PDF',fn:()=>printProject(id)}];
        if(S.isAdmin&&r&&!r.eliminado_en)items.push({sep:true},{label:'Enviar a la papelera',danger:true,fn:async()=>{
          if(!await confirmAsk(`¿Enviar "${r.p.nombre}" a la papelera? Se puede restaurar durante ${CFG.diasPapelera} días.`,'Enviar a la papelera',{danger:true}))return;
          if(await setTrash(id,true))go(S.lastBoard);
        }});
        Listas.openMenu(act,items,{alignRight:true});
      }
      return;
    }
    const me=t.closest('[data-mod-edit]');if(me){e.preventDefault();openModuleForm(id,me.dataset.modEdit);return;}
    const mt=t.closest('[data-mod-tent]');if(mt){openTentativa(id,mt.dataset.modTent);return;}
    const jt=t.closest('[data-post-tent]');if(jt){openTentativa(id,'',jt.dataset.postTent,jt.dataset.kind);return;}
    const sa=t.closest('[data-sec-add]');if(sa){e.preventDefault();openSectionForm(id,sa.dataset.secAdd);return;}
    const se=t.closest('[data-sec-edit]');if(se){openSectionForm(id,se.dataset.scope,se.dataset.secEdit);return;}
    const sc=t.closest('[data-sec-cycle]');if(sc){
      const scope=sc.dataset.scope,sid=sc.dataset.secCycle;
      const l=fasesRef(clone(rowOf(id).p),scope)||[],x=l.find(z=>z.id===sid);if(!x)return;
      const next=SEC_NEXT[SEC_L[x.estado]?x.estado:'pendiente'];
      mutate(id,q=>setSecState(q,scope,sid,next),{toast:`Sección "${x.nombre}": ${SEC_L[next]}`});return;
    }
    const mc=t.closest('[data-post-close]');if(mc){
      const k=mc.dataset.kind==='mant'?'mant':'mej',P=POST[k],jid=mc.dataset.postClose;
      if(!await confirmAsk(`¿Cerrar ${k==='mej'?'esta mejora':'este mantenimiento'}? Si no quedan mejoras ni mantenimientos abiertos, el proyecto vuelve a Terminado.`,`Cerrar ${P.uno}`))return;
      mutate(id,p=>{const j=postItems(p,k).find(x=>x.id===jid);if(!j||j.cierre)return false;j.cierre=todayIso();if(POST_EST.includes(estadoOf(p)))setEstado(p,postEstado(p));},{toast:`${P.Uno} ${P.cerrado}`});return;
    }
    const nd2=t.closest('[data-note-del]');if(nd2){
      if(!await confirmAsk('¿Eliminar esta nota de la bitácora?','Eliminar nota',{danger:true}))return;
      const nid=nd2.dataset.noteDel;mutate(id,q=>{q.notas=arr(q.notas).filter(x=>x.id!==nid);},{toast:'Nota eliminada'});return;
    }
    const adl=t.closest('[data-adj-dl]');if(adl){downloadAdj(id,adl.dataset.adjDl);return;}
    const adel=t.closest('[data-adj-del]');if(adel){deleteAdj(id,adel.dataset.adjDel);return;}
  });
}

/* ===================== 7. Papelera ===================== */
let purgedOnce=false;
function renderTrash(){
  const box=$('#trashView');
  const back=`<a class="back" href="#${S.lastBoard}">${ICON.back}Volver al tablero</a>`;
  if(!S.isAdmin){box.innerHTML=`<div class="pg">${back}<div class="empty"><h3>Solo para administradores</h3><p>La papelera la manejan los administradores del tablero.</p></div></div>`;return;}
  if(!purgedOnce){purgedOnce=true;purgeExpired();}
  const list=trashRows().sort((a,b)=>(b.eliminado_en||'').localeCompare(a.eliminado_en||''));
  box.innerHTML=`<div class="pg">${back}
    <header class="pg-head"><div class="pg-title"><h1>Papelera</h1><p class="pg-desc">Los proyectos enviados a la papelera se pueden restaurar durante ${CFG.diasPapelera} días; después se borran definitivamente con sus archivos.</p></div></header>
    ${list.length?`<div class="trash">${list.map(r=>{const fin=addDays(new Date(r.eliminado_en),CFG.diasPapelera);return `<div class="trash-row">
      <div><b>${esc(r.p.nombre||'Sin nombre')}</b><small>Enviado por ${esc(userNameOf(r.eliminado_por))} el ${esc(fmtDT(r.eliminado_en))}. Se borra el ${esc(fmtDL(iso(fin)))}.</small></div>
      <a class="btn btn-sm btn-ghost" href="#proyecto/${encodeURIComponent(r.id)}">Ver</a>
      <button type="button" class="btn btn-sm" data-restore="${esc(r.id)}">Restaurar</button>
      <button type="button" class="btn btn-sm btn-danger" data-purge="${esc(r.id)}">Eliminar definitivamente</button></div>`;}).join('')}</div>`
    :'<div class="empty"><h3>La papelera está vacía</h3><p>Aquí aparecen los proyectos que un administrador envía a la papelera.</p></div>'}
  </div>`;
}
async function purgeExpired(){
  const lim=Date.now()-CFG.diasPapelera*DAY;
  for(const r of trashRows())if(new Date(r.eliminado_en).getTime()<lim)await purgeProject(r.id,true);
}
function bindTrash(){
  $('#trashView').addEventListener('click',async e=>{
    const rs=e.target.closest('[data-restore]');if(rs){setTrash(rs.dataset.restore,false);return;}
    const pg=e.target.closest('[data-purge]');if(pg){
      const r=rowOf(pg.dataset.purge);if(!r)return;
      if(!await confirmAsk(`¿Eliminar "${r.p.nombre}" definitivamente? Se borran también sus ${arr(r.p.adjuntos).length} archivos y no se puede deshacer.`,'Eliminar definitivamente',{danger:true}))return;
      purgeProject(r.id);
    }
  });
}

/* ===================== Exportar ===================== */
function exportContext(list){
  const filtros=[S.f.resp&&('Responsable: '+((allPeople().find(x=>x.id===S.f.resp)||{}).nombre||'')),S.f.tipo&&('Tipo: '+S.f.tipo),S.f.depto&&('Departamento: '+S.f.depto),
    S.f.sit&&('Situación: '+$('#fSit').selectedOptions[0].textContent),S.f.q&&('Búsqueda: '+S.f.q)].filter(Boolean);
  const situ=r=>[isBlocked(r.p)&&'Bloqueado',isStale(r)&&`Sin movimiento ${nd(sinMovDias(r))}`,tentVencida(r.p)&&('Cierre tentativo vencido: '+tentVencidaTxt(r.p))].filter(Boolean).join('; ');
  const proyectos=list.map(r=>{const p=r.p;return {
    'Proyecto':p.nombre||'','Estado':EST[estadoOf(p)].l,'Responsables':respText(p,SIN_RESP),'Tipo':p.tipo||'','Prioridad':PRIO_L[p.prioridad]||'Media',
    'Se ve con':(p.contacto&&p.contacto.nombre)||'','Departamento':deptoOf(p),'Avance (%)':progress(p),
    'Inicio':p.fechaInicio||'','Cierre tentativo':p.fechaTentativa||'','Cierre':closedP(p)?(p.fechaCierre||''):'',
    'Módulos':mods(p).length,'Situación':situ(r),'Bloqueo':isBlocked(p)?[p.bloqueo.motivo,p.bloqueo.espera&&('esperando a '+p.bloqueo.espera)].filter(Boolean).join(', '):'',
    'Última actividad':r.actualizado_en?iso(new Date(r.actualizado_en)):''};});
  const modulos=[],secciones=[],mejoras=[],mantenimientos=[];
  list.forEach(r=>{const p=r.p;
    mods(p).forEach(m=>modulos.push({'Proyecto':p.nombre||'','Módulo':m.nombre||'','Estado':EST[estadoOf(m)].l,'Responsables':respText(m)||respText(p,SIN_RESP),'Avance (%)':modProgress(m),'Inicio':m.fechaInicio||'','Cierre tentativo':m.fechaTentativa||'','Cierre':modDone(m)?(m.fechaCierre||''):'','Situación':modTentVencida(p,m)?'Cierre tentativo vencido':''}));
    arr(p.mejoras).forEach(j=>mejoras.push({'Proyecto':p.nombre||'','Mejora':j.descripcion||'','Inicio':j.inicio||'','Cierre tentativo':j.fechaTentativa||'','Cierre':j.cierre||'','Situación':j.cierre?tentStatus(j.fechaTentativa,j.cierre):(mejTentVencida(j)?'Cierre tentativo vencido':'Abierta')}));
    arr(p.mantenimientos).forEach(j=>mantenimientos.push({'Proyecto':p.nombre||'','Tipo':MANT_T[j.tipo]||'','Mantenimiento':j.descripcion||'','Inicio':j.inicio||'','Cierre tentativo':j.fechaTentativa||'','Cierre':j.cierre||'','Situación':j.cierre?tentStatus(j.fechaTentativa,j.cierre):(mejTentVencida(j)?'Cierre tentativo vencido':'Abierto')}));
    const push=(f,mod)=>secciones.push({'Proyecto':p.nombre||'','Módulo':mod||'(general)','Sección':f.nombre||'','Estado':SEC_L[f.estado]||'Pendiente','Inicio':f.inicio||'','Terminó':f.fin||''});
    arr(p.fases).forEach(f=>push(f,''));mods(p).forEach(m=>arr(m.fases).forEach(f=>push(f,m.nombre)));
  });
  const kp=$$('#kpis .kpi').map(k=>({t:k.dataset.full||k.querySelector('h2').textContent,v:k.querySelector('.val').textContent}));
  return {titulo:'Tablero de proyectos — Equipo ERP',subtitulo:filtros.length?filtros.join(' · '):'Todos los proyectos',
    generado:new Date(),proyectos,modulos,secciones,mejoras,mantenimientos,kpis:kp,nota:$('#methodNote').textContent};
}
async function exportExcel(){
  try{toast('Preparando el Excel…','info');await TableroExport.excel(exportContext(filtered()));toast('Excel descargado');}
  catch(e){toast('No se pudo generar el Excel: '+(e.message||e),'err');}
}
function printBoard(){TableroExport.printBoard(exportContext(filtered()));}
function printProject(id){
  const r=rowOf(id);if(!r)return;const p=r.p;
  const secs=(fs,mod)=>arr(fs).map(f=>({'Módulo':mod||'(general)','Sección':f.nombre,'Estado':SEC_L[f.estado]||'Pendiente','Inicio':f.inicio?fmtD(f.inicio):'','Terminó':f.fin?fmtD(f.fin):''}));
  TableroExport.printProject({
    titulo:p.nombre||'Sin nombre',subtitulo:`${EST[estadoOf(p)].l}, avance ${progress(p)}%`,generado:new Date(),
    hechos:[['Responsables',respText(p,'—')],['Tipo',p.tipo||'—'],['Prioridad',PRIO_L[p.prioridad]||'Media'],['Se ve con',contactoTxt(p)||'—'],
      ['Inicio',fmtD(p.fechaInicio)],['Cierre tentativo',p.fechaTentativa?fmtD(p.fechaTentativa):'Sin definir'],['Cierre',closedP(p)?fmtD(p.fechaCierre):'—'],
      ['Situación',[isBlocked(p)&&('Bloqueado: '+p.bloqueo.motivo),isStale(r)&&`Sin movimiento ${nd(sinMovDias(r))}`,tentVencida(p)&&('Cierre tentativo vencido: '+tentVencidaTxt(p))].filter(Boolean).join('; ')||'En orden']],
    descripcion:p.descripcion||'',
    tablas:[
      {titulo:'Módulos',filas:mods(p).map(m=>({'Módulo':m.nombre,'Estado':EST[estadoOf(m)].l,'Responsables':respText(m)||respText(p,SIN_RESP),'Avance':modProgress(m)+'%','Inicio':fmtD(m.fechaInicio),'Cierre tentativo':m.fechaTentativa?fmtD(m.fechaTentativa):'','Cierre':modDone(m)?fmtD(m.fechaCierre):''}))},
      {titulo:'Secciones',filas:secs(p.fases,'').concat(...mods(p).map(m=>secs(m.fases,m.nombre)))},
      {titulo:'Cambios del cierre tentativo',filas:arr(p.cambiosTentativa).map(x=>({'De':'Proyecto',...x})).concat(...mods(p).map(m=>arr(m.cambiosTentativa).map(x=>({'De':'Módulo '+m.nombre,...x}))),...arr(p.mejoras).map(j=>arr(j.cambiosTentativa).map(x=>({'De':'Mejora '+cut(j.descripcion,40),...x}))),...arr(p.mantenimientos).map(j=>arr(j.cambiosTentativa).map(x=>({'De':'Mantenimiento '+cut(j.descripcion,40),...x})))).sort((a,b)=>(a.fecha||'').localeCompare(b.fecha||'')).map(x=>({'Dónde':x['De'],'De':x.de?fmtD(x.de):'—','A':fmtD(x.a),'Motivo':x.motivo||'Fecha inicial','Quién':x.autorNombre||'','Cuándo':x.fecha?fmtDT(x.fecha):''}))},
      {titulo:'Mejoras',filas:arr(p.mejoras).map(m=>({'Mejora':m.descripcion,'Inicio':fmtD(m.inicio),'Cierre tentativo':m.fechaTentativa?fmtD(m.fechaTentativa):'','Cierre':m.cierre?fmtD(m.cierre):'Abierta','Situación':tentStatus(m.fechaTentativa,m.cierre)}))},
      {titulo:'Mantenimientos',filas:arr(p.mantenimientos).map(m=>({'Tipo':MANT_T[m.tipo]||'','Mantenimiento':m.descripcion,'Inicio':fmtD(m.inicio),'Cierre tentativo':m.fechaTentativa?fmtD(m.fechaTentativa):'','Cierre':m.cierre?fmtD(m.cierre):'Abierto','Situación':tentStatus(m.fechaTentativa,m.cierre)}))},
      {titulo:'Bitácora',filas:arr(p.notas).slice().sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||'')).map(n=>({'Fecha':fmtDT(n.fecha),'Quién':n.autorNombre||'','Nota':n.texto}))},
      {titulo:'Adjuntos',filas:arr(p.adjuntos).map(a=>({'Archivo':a.nombre,'Tamaño':fmtSize(a.tamano),'Subido':fmtDT(a.subidoEn),'Quién':a.autorNombre||''}))}
    ],
    nota:'Fuente: tablero de proyectos del equipo ERP (Supabase). Avance = secciones hechas entre secciones totales, incluyendo las de cada módulo. Cada cambio del cierre tentativo guarda su motivo.'
  });
}

/* ===================== Menú de usuario y modo día/noche ===================== */
const THEME_KEY='tablero-tema';
function currentTheme(){const t=document.documentElement.getAttribute('data-theme');return t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');}
function toggleTheme(){
  const next=currentTheme()==='dark'?'light':'dark';
  document.documentElement.setAttribute('data-theme',next);
  try{localStorage.setItem(THEME_KEY,next);}catch(e){}
  if(S.route.name==='board'&&S.route.view==='indicadores')render();
  toast(next==='dark'?'Modo noche activado':'Modo día activado','info');
}
function openUserMenu(){
  const dark=currentTheme()==='dark';
  const items=[
    {label:dark?'Modo día':'Modo noche',icon:dark?ICON.sun:ICON.moon,fn:toggleTheme},
    {label:'Cambiar contraseña',icon:ICON.key,fn:openPassword}
  ];
  if(S.isAdmin)items.push({label:'Usuarios',icon:ICON.users,fn:openUsers},{label:`Papelera${trashRows().length?' ('+trashRows().length+')':''}`,icon:ICON.trash,fn:()=>go('papelera')});
  items.push({sep:true},{label:'Cerrar sesión',icon:ICON.out,danger:true,fn:()=>sb.auth.signOut()});
  Listas.openMenu($('#userBtn'),items,{alignRight:true});
}
function setUserUI(){
  const b=$('#userBtn');b.hidden=!S.userId;
  $('#userName').textContent=S.userName||'';
  $('#userIni').textContent=(S.userName||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
  b.setAttribute('aria-label',`${S.userName}: opciones de la cuenta`);
}

/* ===================== Usuarios (administradores) ===================== */
function callFnName(){return 'usuarios';}
async function callFn(accion,extra){
  const {data,error}=await sb.functions.invoke(callFnName(),{body:Object.assign({accion},extra||{})});
  if(error){
    let m='No se pudo completar la operación. Inténtalo otra vez.';
    try{const j=await error.context.json();if(j&&j.error)m=j.error;}
    catch(e){if(/fetch|network|relay/i.test(error.message||''))m='No hay conexión con el servicio de usuarios. Revisa que la función "usuarios" esté publicada en Supabase.';}
    throw new Error(m);
  }
  return data||{};
}
function openUsers(){$('#uErr').hidden=true;$('#uTemp').hidden=true;$('#uForm').reset();$('#usrDlg').showModal();loadUsers();}
function showTemp(usuario,pass){
  const box=$('#uTemp');
  box.innerHTML=`<p>Contraseña temporal de <b>${esc(usuario)}</b>:</p>
    <div class="pw"><code>${esc(pass)}</code><button class="btn btn-sm" type="button" id="uCopy">Copiar</button></div>
    <small>Entrégasela en persona o por un medio privado. No se vuelve a mostrar; al entrar se le pedirá cambiarla.</small>`;
  box.hidden=false;
  $('#uCopy').onclick=async()=>{try{await navigator.clipboard.writeText(pass);toast('Contraseña copiada');}catch(e){toast('Selecciónala y cópiala a mano','info');}};
}
function renderUsers(list){
  const box=$('#uList');
  if(!list.length){box.innerHTML='<p class="hint u-hint">Todavía no hay usuarios.</p>';return;}
  box.innerHTML=`<div class="u-table-wrap"><table class="u-table"><thead><tr><th>Usuario</th><th>Nombre</th><th>Estado</th><th>Último acceso</th><th></th></tr></thead><tbody>
    ${list.map(u=>`<tr><td><b>${esc(u.usuario)}</b> ${u.es_admin?'<span class="tag tag-admin">Admin</span>':''}</td><td>${esc(u.nombre||'')}</td>
      <td>${u.debe_cambiar?'<span class="tag tag-warn">Contraseña temporal</span>':'<span class="tag tag-ok">Activo</span>'}</td>
      <td>${u.ultimo_acceso?esc(fmtDT(u.ultimo_acceso)):'Nunca'}</td>
      <td><div class="acts">${u.user_id===S.userId?'<span class="hint u-hint" style="margin:0">Tú</span>':`<button class="btn btn-sm" type="button" data-u-reset="${esc(u.user_id)}" data-u-name="${esc(u.usuario)}">Nueva temporal</button><button class="btn btn-sm btn-danger" type="button" data-u-del="${esc(u.user_id)}" data-u-name="${esc(u.usuario)}">Dar de baja</button>`}</div></td></tr>`).join('')}
  </tbody></table></div>`;
}
async function loadUsers(){
  const box=$('#uList');box.innerHTML='<p class="hint u-hint">Cargando usuarios…</p>';
  try{const r=await callFn('listar');renderUsers(r.usuarios||[]);refreshTeam().then(render);}
  catch(e){box.innerHTML='';$('#uErr').textContent=e.message;$('#uErr').hidden=false;}
}
function bindUsers(){
  const dlg=$('#usrDlg');
  $('#uClose').addEventListener('click',()=>dlg.close());
  dlg.addEventListener('close',()=>{$('#uTemp').innerHTML='';$('#uTemp').hidden=true;});
  $('#uForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.target,usuario=f.usuario.value.trim().toLowerCase(),nombre=f.nombre.value.trim(),err=$('#uErr'),btn=$('#uBtn');
    err.hidden=true;$('#uTemp').hidden=true;
    if(!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(usuario)){err.textContent='Usuario no válido: de 3 a 20 caracteres; solo letras minúsculas, números, punto, guion o guion bajo.';err.hidden=false;f.usuario.focus();return;}
    if(!nombre){err.textContent='Escribe el nombre de la persona.';err.hidden=false;f.nombre.focus();return;}
    btn.disabled=true;btn.textContent='Creando…';
    try{const r=await callFn('crear',{usuario,nombre,es_admin:f.es_admin.checked});f.reset();showTemp(r.usuario,r.temporal);toast('Usuario creado');loadUsers();}
    catch(x){err.textContent=x.message;err.hidden=false;}
    btn.disabled=false;btn.textContent='Crear usuario';
  });
  $('#uList').addEventListener('click',async e=>{
    const rs=e.target.closest('[data-u-reset]'),dl=e.target.closest('[data-u-del]'),err=$('#uErr');
    if(!rs&&!dl)return;
    err.hidden=true;
    if(rs){
      const name=rs.dataset.uName;
      if(!await confirmAsk(`¿Generar una contraseña temporal nueva para "${name}"? La actual deja de servir y tendrá que cambiarla al entrar.`,'Generar temporal'))return;
      try{const r=await callFn('restablecer',{user_id:rs.dataset.uReset});showTemp(r.usuario,r.temporal);toast('Contraseña temporal generada');loadUsers();}
      catch(x){err.textContent=x.message;err.hidden=false;}
    }else{
      const name=dl.dataset.uName;
      if(!await confirmAsk(`¿Dar de baja a "${name}"? Ya no podrá entrar al tablero. Sus proyectos y notas se conservan.`,'Dar de baja',{danger:true}))return;
      try{await callFn('baja',{user_id:dl.dataset.uDel});$('#uTemp').hidden=true;toast('Usuario dado de baja');loadUsers();}
      catch(x){err.textContent=x.message;err.hidden=false;}
    }
  });
}

/* ===================== Sesión ===================== */
function showConfigError(msg){S.fatal=msg;$('#login').hidden=true;render();}
function showLogin(){
  $('#login').hidden=false;$('#loginForm').hidden=false;$('#pwdForm').hidden=true;
  setTimeout(()=>{const e=$('#lUser');if(e&&!e.value)e.focus();},50);
}
function showForcedPwd(user){
  $('#login').hidden=false;$('#loginForm').hidden=true;$('#pwdForm').hidden=false;
  $('#pErr').hidden=true;$('#pNew').value='';$('#pNew2').value='';
  const md=(user&&user.user_metadata)||{};$('#pwdUser').value=md.usuario||'';
  setTimeout(()=>$('#pNew').focus(),50);
}
function toEmail(u){u=u.trim().toLowerCase();return u.includes('@')?u:`${u}@${String(CFG.dominioUsuarios).trim().toLowerCase()}`;}
let currentUid=null;
async function startData(user){
  if(currentUid===user.id)return;
  currentUid=user.id;
  S.userId=user.id;
  const md=user.user_metadata||{};
  S.userName=(md.nombre||md.usuario||(user.email||'').split('@')[0]||'').trim();
  $('#login').hidden=true;setUserUI();
  S.loaded=false;render();
  loadTimer=setTimeout(()=>{if(!S.loaded)notice('slow','warn','La base de datos tarda en responder. El tablero se llenará en cuanto conteste.');},10000);
  try{
    const [{data:ok},{data:nm},{data:adm}]=await Promise.all([sb.rpc('es_del_equipo'),sb.rpc('mi_nombre'),sb.rpc('soy_admin')]);
    if(ok===false)notice('noteam','warn','Tu usuario no está dado de alta en el equipo, así que no puedes ver ni guardar proyectos. Pide al administrador que te agregue.');
    if(nm){S.userName=nm;setUserUI();}
    S.isAdmin=adm===true;
    await refreshTeam();
  }catch(e){}
  try{await loadAll();}
  catch(e){notice('dberr','warn',/editores|version|eliminado/.test(e.message||'')?'Falta correr actualizacion_v2_supabase.sql en Supabase. Pide al administrador que lo haga.':'No se pudieron cargar los proyectos. Revisa tu conexión y recarga la página.');}
  clearTimeout(loadTimer);clearNotice('slow');
  S.loaded=true;render();
  if(S.route.name==='project')loadHistory(S.route.id);
  subscribe();
}
async function stopData(){
  currentUid=null;
  if(channel){try{await sb.removeChannel(channel);}catch(e){}channel=null;}
  S.rows.clear();S.loaded=false;S.userId=null;S.userName='';S.isAdmin=false;S.team=[];purgedOnce=false;
  ['#modal','#usrDlg','#adjDlg','#confirmDlg'].forEach(s=>{const d=$(s);if(d.open)d.close();});
  Object.keys(NOTICES).forEach(clearNotice);
  setUserUI();render();
}
let pwdForced=false;
function handleSession(session){
  if(!session||!session.user){stopData();showLogin();return;}
  const u=session.user;
  if(u.app_metadata&&u.app_metadata.debe_cambiar){pwdForced=true;if(currentUid)stopData();showForcedPwd(u);return;}
  pwdForced=false;
  startData(u);
}
function bindLogin(){
  $('#loginForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const us=$('#lUser').value.trim(),pw=$('#lPass').value,err=$('#lErr'),btn=$('#lBtn');
    err.hidden=true;
    if(!us||!pw){err.textContent='Escribe tu usuario y tu contraseña.';err.hidden=false;return;}
    btn.disabled=true;btn.textContent='Entrando…';
    try{
      const {error}=await sb.auth.signInWithPassword({email:toEmail(us),password:pw});
      if(error){err.textContent=/invalid/i.test(error.message)?'Usuario o contraseña incorrectos.':(/fetch|network/i.test(error.message)?'No hay conexión con Supabase. Revisa tu internet o la URL en config.js.':'No se pudo iniciar sesión: '+error.message);err.hidden=false;}
      else $('#lPass').value='';
    }catch(x){err.textContent='No hay conexión con el servidor. Inténtalo de nuevo.';err.hidden=false;}
    btn.disabled=false;btn.textContent='Entrar';
  });
  $('#pwdForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const a=$('#pNew').value,b=$('#pNew2').value,err=$('#pErr'),btn=$('#pBtn');
    err.hidden=true;
    const bad=a.length<8?'La contraseña debe tener al menos 8 caracteres.':(!/[A-Za-z]/.test(a)||!/\d/.test(a))?'La contraseña debe tener letras y números.':(a!==b?'Las dos contraseñas no coinciden.':'');
    if(bad){err.textContent=bad;err.hidden=false;return;}
    btn.disabled=true;btn.textContent='Guardando…';
    try{
      await callFn('cambiar_password',{nueva:a});
      $('#pNew').value='';$('#pNew2').value='';
      await sb.auth.refreshSession();
      toast('Contraseña actualizada');
    }catch(x){err.textContent=x.message;err.hidden=false;}
    btn.disabled=false;btn.textContent='Guardar y entrar';
  });
  $('#pCancel').addEventListener('click',()=>sb.auth.signOut());
}

/* ===================== Eventos generales ===================== */
function bind(){
  bindModal();bindProject();bindTrash();bindUsers();bindLogin();
  $$('.tab').forEach(t=>t.addEventListener('click',()=>go(t.dataset.view)));
  $('#topTabs').addEventListener('keydown',e=>{
    if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
    const l=$$('.tab'),i=l.indexOf(document.activeElement);if(i<0)return;
    const n=l[(i+(e.key==='ArrowRight'?1:l.length-1))%l.length];n.focus();e.preventDefault();
  });
  // Barra superior: se hace compacta al bajar (con margen para que no parpadee en el límite)
  const top=$('.top');let compact=false,tick=false;
  const onScroll=()=>{tick=false;const y=window.scrollY||0;
    if(!compact&&y>64){compact=true;top.classList.add('compact');}
    else if(compact&&y<8){compact=false;top.classList.remove('compact');}};
  window.addEventListener('scroll',()=>{if(!tick){tick=true;requestAnimationFrame(onScroll);}},{passive:true});
  onScroll();
  $('#fQ').addEventListener('input',e=>{S.f.q=e.target.value;render();});
  $('#fResp').addEventListener('change',e=>{S.f.resp=e.target.value;render();});
  $('#fTipo').addEventListener('change',e=>{S.f.tipo=e.target.value;render();});
  $('#fDepto').addEventListener('change',e=>{S.f.depto=e.target.value;render();});
  $('#fSit').addEventListener('change',e=>{S.f.sit=e.target.value;render();});
  $('#btnNew').addEventListener('click',()=>openProjectForm());
  $('#userBtn').addEventListener('click',openUserMenu);
  $('#btnExport').addEventListener('click',e=>Listas.openMenu(e.currentTarget,[
    {label:'Excel (.xlsx)',fn:exportExcel},{label:'PDF (imprimir o guardar)',fn:printBoard}],{alignRight:true}));
  $('#adjClose').addEventListener('click',()=>$('#adjDlg').close());
  const kpiSit=e=>{const k=e.target.closest('[data-sit]');if(k){S.f.sit=S.f.sit===k.dataset.sit?'':k.dataset.sit;render();}};
  $('#kpis').addEventListener('click',kpiSit);
  $('#kpis').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();kpiSit(e);}});

  const view=$('#view');
  view.addEventListener('click',e=>{
    if(e.target.id==='emptyNew')openProjectForm();
    if(e.target.id==='clrF'){S.f={q:'',resp:'',tipo:'',depto:'',sit:''};$('#fQ').value='';render();}
    const avp=e.target.closest('[data-av-p]');
    if(avp){const k=avp.dataset.avP;if(S.avOpen.has(k))S.avOpen.delete(k);else S.avOpen.add(k);renderAvance();return;}
    const avm=e.target.closest('[data-av-m]');
    if(avm){const k=avm.dataset.avM;if(S.avModOpen.has(k))S.avModOpen.delete(k);else S.avModOpen.add(k);renderAvance();return;}
    const avg=e.target.closest('[data-av-go]');if(avg){go('proyecto/'+avg.dataset.avGo);return;}
    if(e.target.closest('[data-av-all]')){
      const ids=avanceRows(filtered().map(r=>r.p)).filter(p=>mods(p).length||arr(p.fases).length).map(p=>p.id);
      if(ids.length&&ids.every(id=>S.avOpen.has(id))){S.avOpen.clear();S.avModOpen.clear();}else ids.forEach(id=>S.avOpen.add(id));
      renderAvance();return;
    }
    const tg=e.target.closest('[data-tog]');
    if(tg){const set=tg.dataset.kind==='p'?S.tlOpen:S.tlModOpen,k=tg.dataset.tog;if(set.has(k))set.delete(k);else set.add(k);render();return;}
    if(e.target.id==='tlAll'){
      const ids=filtered().filter(r=>parseD(r.p.fechaInicio)).map(r=>r.p.id);
      const allOpen=ids.length&&ids.every(id=>S.tlOpen.has(id));
      if(allOpen){S.tlOpen.clear();S.tlModOpen.clear();}else ids.forEach(id=>S.tlOpen.add(id));
      render();
    }
  });
  view.addEventListener('change',e=>{if(e.target.id==='tlDone'){S.tlShowDone=e.target.checked;render();}});

  // Arrastrar tarjetas entre columnas (solo quien puede editar)
  let dragId=null;
  view.addEventListener('dragstart',e=>{const c=e.target.closest('.card');if(!c||!canEdit(rowOf(c.dataset.id)))return;dragId=c.dataset.id;c.classList.add('dragging');try{e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move';}catch(_){}});
  view.addEventListener('dragend',e=>{const c=e.target.closest('.card');if(c)c.classList.remove('dragging');$$('.col.over').forEach(x=>x.classList.remove('over'));dragId=null;});
  view.addEventListener('dragover',e=>{const col=e.target.closest('.col');if(!col||!dragId)return;e.preventDefault();$$('.col.over').forEach(x=>{if(x!==col)x.classList.remove('over');});col.classList.add('over');});
  view.addEventListener('dragleave',e=>{const col=e.target.closest('.col');if(col&&!col.contains(e.relatedTarget))col.classList.remove('over');});
  view.addEventListener('drop',e=>{const col=e.target.closest('.col');if(!col||!dragId)return;e.preventDefault();col.classList.remove('over');const id=dragId;dragId=null;moveTo(id,col.dataset.estado);});

  window.addEventListener('hashchange',applyHash);
  const mq=matchMedia('(prefers-color-scheme: dark)');
  if(mq.addEventListener)mq.addEventListener('change',()=>{if(S.route.view==='indicadores')render();});
  let lastDay=todayIso();
  setInterval(()=>{if(todayIso()!==lastDay){lastDay=todayIso();render();}},60000);
}

/* ===================== Arranque ===================== */
function isSecretKey(k){
  if(/^sb_secret_/i.test(k))return true;
  const parts=k.split('.');if(parts.length!==3)return false;
  try{const b=parts[1].replace(/-/g,'+').replace(/_/g,'/');const pl=JSON.parse(atob(b+'='.repeat((4-b.length%4)%4)));return pl.role==='service_role';}catch(e){return false;}
}
function checkVersion(){
  const meta=document.querySelector('meta[name="app-version"]');
  const page=meta?meta.content:'(sin versión)';
  const txt=page===APP_VERSION?`Versión ${APP_VERSION}`:`Versión de la página ${page}, versión del código ${APP_VERSION}`;
  $$('[data-ver]').forEach(e=>e.textContent=txt);
  $$('[data-dias]').forEach(e=>e.textContent=CFG.diasEstancado);
  if(page!==APP_VERSION){showConfigError(`Se cargaron archivos de versiones distintas (página ${page}, código ${APP_VERSION}). Sube todos los archivos juntos y recarga con Ctrl + F5.`);return false;}
  if(!window.Listas||!window.TableroExport){showConfigError('Falta subir listas.js o exportar.js. Sube todos los archivos juntos y recarga con Ctrl + F5.');return false;}
  return true;
}
async function init(){
  if(!checkVersion())return;
  bind();applyHash();
  const url=String(CFG.supabaseUrl||'').trim(),key=String(CFG.supabaseKey||'').trim();
  if(!url||!key||url.includes('TU-PROYECTO')||key.includes('TU_LLAVE')){showConfigError('Edita config.js con la URL del proyecto y la llave publicable de Supabase (ver README).');return;}
  if(isSecretKey(key)){showConfigError('config.js tiene una llave SECRETA. Quítala de inmediato, genera una nueva en Supabase y usa solo la llave publicable.');return;}
  if(!window.supabase||!window.supabase.createClient){showConfigError('No se pudo cargar la librería de Supabase. Revisa tu conexión a internet y recarga.');return;}
  sb=window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  let authSeen=false;
  sb.auth.onAuthStateChange((event,session)=>{authSeen=true;clearNotice('auth');setTimeout(()=>handleSession(session),0);});
  // Si Supabase no contesta, se avisa en pantalla en vez de dejar la página vacía
  setTimeout(()=>{
    if(authSeen)return;
    notice('auth','warn','Supabase no responde para iniciar sesión. Revisa tu conexión a internet; si estás en la red de la empresa, puede que esté bloqueando supabase.co.',[
      {label:'Reintentar',fn:()=>location.reload()},
      {label:'Borrar sesión guardada y reintentar',fn:()=>{try{Object.keys(localStorage).filter(k=>/^sb-.*-auth-token/.test(k)).forEach(k=>localStorage.removeItem(k));}catch(e){}location.reload();}}]);
  },8000);
}
/* Cualquier error de la página se muestra en pantalla para poder reportarlo */
window.addEventListener('error',e=>{if(e&&e.message)notice('jserr','warn','Error en la página: '+e.message+(e.filename?` (${e.filename.split('/').pop()}:${e.lineno})`:''));});
window.addEventListener('unhandledrejection',e=>{const m=e&&e.reason&&(e.reason.message||String(e.reason));if(m)notice('jserr','warn','Error en la página: '+m);});
init();
})();
