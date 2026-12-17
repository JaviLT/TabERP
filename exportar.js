/* =====================================================================
   Exportar a Excel y a PDF con la imagen institucional de Zubex
   - Excel: ExcelJS (se carga solo al exportar). Logo oficial PNG en A1,
     encabezados #0D18A8 con texto blanco, filas alternas #ECEDF8, Calibri.
   - PDF: vista de impresión (Imprimir → Guardar como PDF) con encabezado
     blanco, logo azul oficial y franja #0D18A8, nota metodológica y fecha.
   ===================================================================== */
(function(){
'use strict';
const EXCELJS='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
const AZUL='FF0D18A8',ALT='FFECEDF8',BLANCO='FFFFFFFF';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fechaHora=d=>d.toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'})+', '+d.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'});
const archivoFecha=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');

let cargando=null;
function cargarExcelJS(){
  if(window.ExcelJS)return Promise.resolve();
  if(cargando)return cargando;
  cargando=new Promise((res,rej)=>{
    const s=document.createElement('script');s.src=EXCELJS;s.onload=()=>res();
    s.onerror=()=>{cargando=null;rej(new Error('no se pudo cargar la librería de Excel; revisa tu conexión'));};
    document.head.appendChild(s);
  });
  return cargando;
}

function hoja(wb,nombre,titulo,subtitulo,filas,logoId,fechaCols){
  const ws=wb.addWorksheet(nombre,{views:[{state:'frozen',ySplit:7}],properties:{defaultRowHeight:18}});
  const cols=filas.length?Object.keys(filas[0]):['Sin datos'];
  ws.columns=cols.map(c=>({key:c,width:Math.min(48,Math.max(12,c.length+4,...filas.map(f=>String(f[c]??'').length+2)))}));
  // Logo oficial en A1 (sin relleno ni ampliar)
  if(logoId!==null)ws.addImage(logoId,{tl:{col:0,row:0},ext:{width:206,height:56},editAs:'oneCell'});
  ws.getRow(1).height=24;ws.getRow(2).height=24;ws.getRow(3).height=8;
  const t=ws.getCell('A4');t.value=titulo;t.font={name:'Calibri',size:15,bold:true,color:{argb:AZUL}};
  const st=ws.getCell('A5');st.value=subtitulo;st.font={name:'Calibri',size:10,color:{argb:'FF5D677E'}};
  const head=ws.getRow(7);
  cols.forEach((c,i)=>{const cell=head.getCell(i+1);cell.value=c;cell.font={name:'Calibri',size:10,bold:true,color:{argb:BLANCO}};
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:AZUL}};cell.alignment={vertical:'middle',wrapText:true};});
  head.height=22;
  filas.forEach((f,i)=>{
    const row=ws.getRow(8+i);
    cols.forEach((c,j)=>{
      const cell=row.getCell(j+1);let v=f[c];
      if(fechaCols.includes(c)&&typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)){const [y,m,d]=v.split('-').map(Number);v=new Date(Date.UTC(y,m-1,d));cell.numFmt='dd/mm/yyyy';}
      cell.value=v===''?null:v;
      cell.font={name:'Calibri',size:10};
      cell.alignment={vertical:'top',wrapText:typeof v==='string'&&v.length>40};
      if(i%2===1)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:ALT}};
    });
  });
  if(filas.length)ws.autoFilter={from:{row:7,column:1},to:{row:7+filas.length,column:cols.length}};
  return ws;
}

async function excel(ctx){
  await cargarExcelJS();
  const wb=new window.ExcelJS.Workbook();
  wb.creator='Tablero de proyectos ERP';wb.created=ctx.generado;
  let logoId=null;
  try{const b=await (await fetch('assets/zubex-logo-azul.png')).arrayBuffer();logoId=wb.addImage({buffer:b,extension:'png'});}catch(e){}
  const sub=`${ctx.subtitulo}. Generado: ${fechaHora(ctx.generado)} · Zubex Industrial S.A. de C.V.`;
  const fechas=['Inicio','Cierre tentativo','Cierre','Última actividad','Terminó'];
  hoja(wb,'Proyectos',ctx.titulo,sub,ctx.proyectos,logoId,fechas);
  hoja(wb,'Módulos','Módulos por proyecto',sub,ctx.modulos,logoId,fechas);
  if(ctx.mejoras&&ctx.mejoras.length)hoja(wb,'Mejoras','Mejoras por proyecto',sub,ctx.mejoras,logoId,fechas);
  if(ctx.mantenimientos&&ctx.mantenimientos.length)hoja(wb,'Mantenimientos','Mantenimientos por proyecto',sub,ctx.mantenimientos,logoId,fechas);
  hoja(wb,'Secciones','Secciones por proyecto y módulo',sub,ctx.secciones,logoId,fechas);
  const ws=wb.addWorksheet('Nota metodológica');
  ws.columns=[{width:110}];
  ws.getCell('A1').value='Nota metodológica';ws.getCell('A1').font={name:'Calibri',size:14,bold:true,color:{argb:AZUL}};
  ws.getCell('A3').value=ctx.nota.replace(/^Nota metodológica\.\s*/,'');ws.getCell('A3').alignment={wrapText:true,vertical:'top'};ws.getCell('A3').font={name:'Calibri',size:10};
  ws.getRow(3).height=120;
  ws.getCell('A5').value=`Generado: ${fechaHora(ctx.generado)} · Zubex Industrial S.A. de C.V.`;ws.getCell('A5').font={name:'Calibri',size:10,color:{argb:'FF5D677E'}};
  const buf=await wb.xlsx.writeBuffer();
  const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`Tablero_Proyectos_ERP_${archivoFecha(ctx.generado)}.xlsx`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

function tabla(filas){
  if(!filas.length)return '<p class="pr-empty">Sin registros.</p>';
  const cols=Object.keys(filas[0]);
  return `<table class="pr-table"><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${filas.map(f=>`<tr>${cols.map(c=>`<td>${esc(f[c])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function encabezado(titulo,subtitulo){
  return `<header class="pr-head"><img src="assets/zubex-logo-azul.svg" alt="Zubex Industrial" class="pr-logo"><div><h1>${esc(titulo)}</h1><p>${esc(subtitulo)}</p></div></header><div class="pr-band"></div>`;
}
function pie(ctx,nota){
  return `<section class="pr-note"><b>Nota metodológica.</b> ${esc(nota.replace(/^Nota metodológica\.\s*/,''))}</section><footer class="pr-foot">Generado: ${esc(fechaHora(ctx.generado))} · Zubex Industrial S.A. de C.V.</footer>`;
}
function imprimir(html){
  const area=document.getElementById('printArea');
  area.innerHTML=html;
  const logo=area.querySelector('img');
  const go=()=>{window.print();};
  if(logo&&!logo.complete){logo.onload=go;logo.onerror=go;}else setTimeout(go,50);
  window.addEventListener('afterprint',()=>{area.innerHTML='';},{once:true});
}
function printBoard(ctx){
  const cols=['Proyecto','Estado','Responsables','Departamento','Avance (%)','Inicio','Cierre tentativo','Situación'];
  const filas=ctx.proyectos.map(p=>Object.fromEntries(cols.map(c=>[c,c==='Avance (%)'?p[c]+'%':(/Inicio|Cierre/.test(c)&&p[c]?p[c].split('-').reverse().join('/'):p[c])])));
  imprimir(`<div class="pr">${encabezado(ctx.titulo,ctx.subtitulo)}
    <div class="pr-kpis">${ctx.kpis.map(k=>`<div class="pr-kpi"><span>${esc(k.t)}</span><b>${esc(k.v)}</b></div>`).join('')}</div>
    <h2>Proyectos (${filas.length})</h2>${tabla(filas)}
    ${pie(ctx,ctx.nota)}</div>`);
}
function printProject(ctx){
  imprimir(`<div class="pr">${encabezado(ctx.titulo,ctx.subtitulo)}
    ${ctx.descripcion?`<p class="pr-desc">${esc(ctx.descripcion)}</p>`:''}
    <dl class="pr-facts">${ctx.hechos.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${ctx.tablas.filter(t=>t.filas.length).map(t=>`<h2>${esc(t.titulo)}</h2>${tabla(t.filas)}`).join('')}
    ${pie(ctx,ctx.nota)}</div>`);
}
window.TableroExport={excel,printBoard,printProject};
})();
