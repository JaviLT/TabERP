/* =====================================================================
   Listas y menús con el diseño del tablero (reemplazan los del navegador)
   - Listas.enhanceSelect(select)         lista de una opción; el <select> real queda oculto
   - Listas.mountCombo(input, getValores)  texto con sugerencias; se puede escribir uno nuevo
   - Listas.mountPicker(caja, sel, cambio, {gente, placeholder, disabled})  varias personas con casillas
   - Listas.openMenu(ancla, opciones)      menú de acciones (p. ej. el del nombre de usuario)
   Teclado: flechas, Enter, Esc y Tab.
   ===================================================================== */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toLowerCase();
const CARET='<svg class="dd-car" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
let DD=null; // lista abierta: {pop, anchor, items, cur, onPick, opts, idx}

function close(){
  if(!DD)return;
  const d=DD;DD=null;
  d.pop.remove();d.anchor.setAttribute('aria-expanded','false');
  if(d.opts.onClose)d.opts.onClose();
}
function open(anchor,items,cur,onPick,opts){
  opts=opts||{};
  if(DD&&DD.anchor===anchor&&!opts.refresh){close();return;}
  if(DD&&DD.anchor!==anchor)close();
  const list=typeof items==='function'?items():items;
  if(DD&&DD.anchor===anchor){DD.items=list;DD.cur=cur;if(opts.noActive)DD.idx=-1;draw();place();return;}
  if(!list.length&&opts.hideEmpty)return;
  const host=anchor.closest('dialog')||document.body;
  const pop=document.createElement('div');
  pop.className='dd-pop'+(opts.menu?' dd-menu':'');pop.id='dd-pop';
  pop.setAttribute('role',opts.menu?'menu':'listbox');
  if(opts.multi)pop.setAttribute('aria-multiselectable','true');
  host.appendChild(pop);
  DD={pop,anchor,items:list,cur,onPick,opts,idx:-1};
  anchor.setAttribute('aria-expanded','true');anchor.setAttribute('aria-controls','dd-pop');
  if(!opts.noActive){const isSel=v=>opts.multi?cur.includes(v):v===cur;DD.idx=Math.max(0,list.findIndex(it=>isSel(it.value)));}
  draw();place();
  pop.addEventListener('mousedown',e=>e.preventDefault());
  pop.addEventListener('click',e=>{const o=e.target.closest('[data-i]');if(o)pick(+o.dataset.i);});
}
function draw(){
  const {pop,items,cur,opts}=DD;
  const isSel=v=>opts.multi?cur.includes(v):v===cur;
  if(!items.length){
    if(opts.hideEmpty){close();return;}
    pop.innerHTML=`<div class="dd-empty">${esc(opts.empty||'Sin opciones')}</div>`;return;
  }
  pop.innerHTML=items.map((it,i)=>{
    if(it.sep)return '<div class="dd-sep" role="separator"></div>';
    const on=!opts.menu&&isSel(it.value);
    return `<div class="dd-opt${on?' on':''}${i===DD.idx?' act':''}${it.danger?' danger':''}" role="${opts.menu?'menuitem':'option'}"${opts.menu?'':` aria-selected="${on}"`} data-i="${i}">${opts.multi?`<span class="dd-chk" aria-hidden="true">${on?'✓':''}</span>`:''}${it.icon?`<span class="dd-ico" aria-hidden="true">${it.icon}</span>`:''}<span class="dd-txt">${esc(it.label)}</span>${it.hint?`<small>${esc(it.hint)}</small>`:''}</div>`;
  }).join('');
  const act=pop.querySelector('.act');
  if(act){const t=act.offsetTop,b=t+act.offsetHeight;if(t<pop.scrollTop)pop.scrollTop=t;else if(b>pop.scrollTop+pop.clientHeight)pop.scrollTop=b-pop.clientHeight;}
}
function place(){
  if(!DD)return;
  const r=DD.anchor.getBoundingClientRect(),pop=DD.pop;
  pop.style.minWidth=Math.max(r.width,DD.opts.menu?220:180)+'px';
  const below=innerHeight-r.bottom-10,above=r.top-10;
  pop.style.maxHeight='';
  const h=Math.min(pop.scrollHeight,320);
  if(below<h&&above>below){pop.style.top='';pop.style.bottom=(innerHeight-r.top+4)+'px';pop.style.maxHeight=Math.min(320,above)+'px';}
  else{pop.style.bottom='';pop.style.top=(r.bottom+4)+'px';pop.style.maxHeight=Math.min(320,below)+'px';}
  const w=pop.offsetWidth;
  let left=DD.opts.alignRight?r.right-w:r.left;
  left=Math.min(Math.max(8,left),innerWidth-8-w);
  pop.style.left=left+'px';
}
function step(d){
  const n=DD.items.length;if(!n)return;
  let i=DD.idx;
  for(let k=0;k<n;k++){i=(i+d+n)%n;if(!DD.items[i].sep)break;}
  DD.idx=i;draw();
}
function pick(i){
  if(!DD)return;const it=DD.items[i];if(!it||it.sep)return;
  if(DD.opts.multi){
    const set=DD.cur.slice(),k=set.indexOf(it.value);if(k>=0)set.splice(k,1);else set.push(it.value);
    DD.cur=set;DD.idx=i;DD.onPick(set.slice());draw();place();
  }else{
    const a=DD.anchor,fn=DD.onPick,menu=DD.opts.menu;close();
    if(!menu&&a&&a.focus)a.focus();
    fn(it.value);
  }
}
document.addEventListener('pointerdown',e=>{if(DD&&!DD.pop.contains(e.target)&&!DD.anchor.contains(e.target))close();},true);
document.addEventListener('keydown',e=>{
  if(!DD)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();const a=DD.anchor;close();if(a.focus)a.focus();}
  else if(e.key==='ArrowDown'){e.preventDefault();step(1);}
  else if(e.key==='ArrowUp'){e.preventDefault();step(-1);}
  else if(e.key==='Enter'&&DD.idx>=0&&DD.items.length){e.preventDefault();e.stopPropagation();pick(DD.idx);}
  else if(e.key==='Tab')close();
},true);
window.addEventListener('resize',()=>place());
document.addEventListener('scroll',e=>{if(DD&&!DD.pop.contains(e.target))place();},true);

function enhanceSelect(sel){
  if(!sel)return;
  if(!sel._dd){
    const btn=document.createElement('button');
    btn.type='button';btn.setAttribute('aria-haspopup','listbox');btn.setAttribute('aria-expanded','false');
    sel.classList.add('dd-native');sel.tabIndex=-1;sel.setAttribute('aria-hidden','true');
    sel.after(btn);sel._dd={btn};
    btn.addEventListener('click',()=>{
      if(sel.disabled)return;
      open(btn,()=>[...sel.options].map(o=>({value:o.value,label:o.textContent})),sel.value,v=>{
        if(sel.value!==v){sel.value=v;syncSelect(sel);sel.dispatchEvent(new Event('change',{bubbles:true}));}
      });
    });
    btn.addEventListener('keydown',e=>{if(!DD&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();btn.click();}});
  }
  syncSelect(sel);
}
function syncSelect(sel){
  const w=sel&&sel._dd;if(!w)return;
  const o=sel.options[sel.selectedIndex];
  w.btn.className='dd-btn '+[...sel.classList].filter(c=>c!=='dd-native').join(' ');
  const st=sel.getAttribute('style');if(st)w.btn.setAttribute('style',st);else w.btn.removeAttribute('style');
  w.btn.innerHTML=`<span class="dd-lbl">${esc(o?o.textContent:'')}</span>${CARET}`;
  w.btn.disabled=sel.disabled;w.btn.hidden=sel.hidden;
  let lab=sel.getAttribute('aria-label')||'';
  if(!lab&&sel.labels&&sel.labels[0])lab=[...sel.labels[0].childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim();
  if(lab)w.btn.setAttribute('aria-label',lab+': '+(o?o.textContent:''));
}

function mountCombo(input,getVals){
  if(!input||input._combo)return;input._combo=true;
  input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');
  input.setAttribute('autocomplete','off');
  const items=()=>{const q=norm(input.value);return getVals().filter(v=>!q||norm(v).includes(q)).filter(v=>norm(v)!==q||!q).slice(0,50).map(v=>({value:v,label:v}));};
  const show=refresh=>open(input,items,input.value,v=>{input.value=v;input.dispatchEvent(new Event('change',{bubbles:true}));},{noActive:true,hideEmpty:true,refresh});
  input.addEventListener('focus',()=>show(false));
  input.addEventListener('click',()=>{if(!DD||DD.anchor!==input)show(false);});
  input.addEventListener('input',()=>show(!!(DD&&DD.anchor===input)));
  input.addEventListener('blur',()=>{if(DD&&DD.anchor===input)close();});
}

/* gente(): [{id, nombre, usuario}] */
function mountPicker(box,initial,onChange,o){
  o=o||{};
  const st={sel:initial.slice()};
  box.className='mp'+(o.disabled?' dis':'');
  box.tabIndex=o.disabled?-1:0;
  box.setAttribute('role','button');box.setAttribute('aria-haspopup','listbox');
  const team=()=>(o.gente?o.gente():[]);
  const draw=()=>{
    box.innerHTML=(st.sel.length?st.sel.map(r=>`<span class="pchip${r.legacy?' legacy':''}"${r.legacy?' title="Escrito a mano, sin usuario del tablero"':''}>${esc(r.nombre)}${o.disabled?'':`<button type="button" class="pchip-x" data-rm="${esc(r.id)}" aria-label="Quitar a ${esc(r.nombre)}">×</button>`}</span>`).join('')
      :`<span class="mp-ph">${esc(o.placeholder||'Elegir personas')}</span>`)+(o.disabled?'':CARET);
    box.setAttribute('aria-label',(o.label||'Responsables')+': '+(st.sel.map(r=>r.nombre).join(', ')||'ninguno'));
  };
  const items=()=>{
    const t=team();
    const list=t.map(x=>({value:x.id,label:x.nombre||x.usuario,hint:x.usuario}));
    st.sel.filter(r=>!t.some(x=>x.id===r.id)).forEach(r=>list.push({value:r.id,label:r.nombre,hint:r.legacy?'sin usuario':'ya no está en el equipo'}));
    return list;
  };
  const toList=ids=>ids.map(id=>{const x=team().find(z=>z.id===id);return x?{id,nombre:x.nombre||x.usuario}:(st.sel.find(r=>r.id===id)||{id,nombre:id});});
  const show=()=>{if(o.disabled)return;open(box,items,st.sel.map(r=>r.id),ids=>{st.sel=toList(ids);draw();onChange(st.sel.slice());},{multi:true,empty:'Todavía no hay usuarios en el equipo'});};
  box.onclick=e=>{
    const x=e.target.closest('[data-rm]');
    if(x){e.stopPropagation();st.sel=st.sel.filter(r=>r.id!==x.dataset.rm);draw();onChange(st.sel.slice());if(DD&&DD.anchor===box){DD.cur=st.sel.map(r=>r.id);draw();}return;}
    show();
  };
  box.onkeydown=e=>{if(!DD&&['Enter',' ','ArrowDown'].includes(e.key)){e.preventDefault();show();}};
  draw();
  return st;
}

/* opciones: [{label, fn, icon, danger}] o {sep:true} */
function openMenu(anchor,opciones,o){
  const items=opciones.map((x,i)=>Object.assign({value:i},x));
  open(anchor,items,null,i=>{const it=items[i];if(it&&it.fn)it.fn();},Object.assign({menu:true,noActive:true},o||{}));
}

window.Listas={enhanceSelect,syncSelect,mountCombo,mountPicker,openMenu,close,isOpenFor:el=>!!(DD&&(DD.anchor===el||el.contains(DD.anchor))),isOpen:()=>!!DD};
})();
