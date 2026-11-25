/* ============================================================
   CANASTA: subir archivos lanzándolos a la canasta
   Basado en basketball-upload.html, con la misma física
   (gravedad, jalón tipo honda, línea punteada, rebote en el aro).

   Cambios para el tablero:
   - Cada archivo aparece como su propio balón, en un lugar
     aleatorio de la parte de abajo, sin encimarse.
   - Se pueden elegir o soltar varios archivos a la vez; se muestran
     hasta 6 balones y los demás salen conforme se encesta.
   - Cada balón se lanza por separado; se puede agarrar otro mientras
     uno va en el aire. "Lanzar por mí" los tira todos, uno tras otro.
   - Si falla la subida, el balón regresa para reintentar.
   - IDs y clases con prefijo "bk-" para no chocar con la página.
   - window.BasketUploader.reset() lo deja limpio al abrirlo
     en otro proyecto.

   INTEGRACIÓN
   app.js sobrescribe window.onBasketUpload para subir el archivo
   real a Supabase Storage. Recibe el File y debe devolver una Promise.
   ============================================================ */
window.onBasketUpload = window.onBasketUpload || async function (file) {
  return new Promise(r => setTimeout(r, 1200));   // simulación
};

(function(){
  const $ = id => document.getElementById(id);
  const stage = $('bk-stage'), zone = $('bk-zone'), net = $('bk-net'), hoop = $('bk-hoop'),
        traj = $('bk-traj'), msg = $('bk-msg'), dock = $('bk-dock');
  if (!stage) return;

  const MSG_INICIO = 'Elige uno o varios archivos: cada uno aparece como un balón. Jálalo hacia atrás, apunta y suelta.';

  /* ---- física (igual que el original) ---- */
  const G = 1200;          // gravedad (px/s²)
  const K = 8;             // fuerza del jalón: velocidad = jalón × K
  const MAXP = 108;        // jalón máximo (px)
  const MINP = 14;         // jalón mínimo para lanzar
  const RIM_Y = 140;       // altura del aro dentro del stage
  const RIM_HALF = 36;     // mitad de la boca de la canasta donde cuenta enceste
  const R = 17;            // radio del balón
  const PIECE_W = 90;      // ancho de la pieza (balón + nombre)
  const MAX_VISIBLE = 6;   // balones en pantalla a la vez

  const hoopX = () => stage.clientWidth / 2;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  let queue = [], pieces = [], count = 0, scoring = 0, autoRun = false;

  function fmtSize(b){ return b > 1048576 ? (b/1048576).toFixed(1)+' MB' : Math.max(1,Math.round(b/1024))+' KB'; }

  /* ---- lugar aleatorio en la parte de abajo, sin encimarse ---- */
  function freeSpot(){
    const w = stage.clientWidth || 500, h = stage.clientHeight || 380;
    const xmin = 50, xmax = w - 50, ymin = 262, ymax = h - 60;
    for (let i = 0; i < 120; i++){
      const x = xmin + Math.random() * (xmax - xmin);
      const y = ymin + Math.random() * (ymax - ymin);
      if (Math.abs(x - hoopX()) < 26) continue;                       // no justo debajo del aro
      if (pieces.every(p => Math.hypot(p.home.x - x, p.home.y - y) > 80)) return { x, y };
    }
    return { x: xmin + Math.random() * (xmax - xmin), y: ymax };
  }

  function placeAt(p, x, y){ p.el.style.left = (x - PIECE_W/2) + 'px'; p.el.style.top = (y - R) + 'px'; p.pos = { x, y }; }

  function spawn(file){
    const el = document.createElement('div');
    el.className = 'bk-piece';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', 'Lanzar ' + file.name);
    el.title = file.name + ' (' + fmtSize(file.size) + ')';
    el.innerHTML = '<span class="bk-ball"></span><span class="bk-name"></span>';
    el.querySelector('.bk-name').textContent = file.name;
    stage.appendChild(el);
    const p = { el, file, home: freeSpot(), busy: false, drag: false, flying: false, pos: null };
    pieces.push(p);
    placeAt(p, p.home.x, p.home.y);
    el.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 280, easing: 'ease-out' });
    bindPiece(p);
    return p;
  }
  function removePiece(p){ pieces = pieces.filter(x => x !== p); p.el.remove(); }
  function refill(){ while (pieces.length < MAX_VISIBLE && queue.length) spawn(queue.shift()); updateMsg(); }
  function addFiles(files){ queue.push(...files); refill(); }
  function updateMsg(){
    const n = pieces.length + queue.length;
    if (!n){ msg.textContent = count ? 'Listo. Puedes elegir más archivos y volver a lanzar.' : MSG_INICIO; return; }
    msg.textContent = n + (n === 1 ? ' archivo listo' : ' archivos listos') +
      (queue.length ? ' (' + queue.length + ' esperando turno)' : '') + '. Jala un balón y suéltalo, o pulsa "Lanzar por mí".';
  }

  /* ---- línea punteada de trayectoria ---- */
  function clearTraj(){ traj.innerHTML = ''; }
  function drawTraj(p, vx, vy){
    clearTraj();
    let x = p.home.x, y = p.home.y, svx = vx, svy = vy;
    const dt = 1/60, w = stage.clientWidth;
    for (let i = 0; i < 160; i++){
      svy += G*dt; x += svx*dt; y += svy*dt;
      if (i % 3 === 0){
        const c = document.createElementNS('http://www.w3.org/2000/svg','circle');
        c.setAttribute('cx', x); c.setAttribute('cy', y);
        c.setAttribute('r', 2.6);
        c.setAttribute('fill', 'var(--bk-muted)');
        c.setAttribute('opacity', Math.max(0.25, 0.9 - i/170));
        traj.appendChild(c);
      }
      if ((y > RIM_Y + 30 && svy > 0) || x < -20 || x > w + 20 || y > stage.clientHeight) break;
    }
    // banda elástica desde el reposo hasta el balón
    const l = document.createElementNS('http://www.w3.org/2000/svg','line');
    l.setAttribute('x1', p.home.x); l.setAttribute('y1', p.home.y);
    l.setAttribute('x2', p.pos.x); l.setAttribute('y2', p.pos.y);
    l.setAttribute('stroke', 'var(--bk-border)'); l.setAttribute('stroke-width', 2);
    traj.appendChild(l);
  }

  /* ---- lanzamiento ---- */
  function launch(p, vx, vy){
    if (p.flying) return;
    p.busy = true; p.flying = true;
    clearTraj();
    p.el.classList.add('flying');
    const ball = p.el.querySelector('.bk-ball');
    msg.textContent = 'Lanzando…';

    let x = p.home.x, y = p.home.y, rot = 0, scored = false, missed = false, last = performance.now();

    function frame(now){
      const dt = Math.min((now - last)/1000, 0.03); last = now;
      const prevY = y;
      vy += G*dt; x += vx*dt; y += vy*dt; rot += vx*dt*2.2;
      placeAt(p, x, y);
      ball.style.transform = 'rotate(' + rot + 'deg)';

      if (!scored && !missed && vy > 0 && prevY < RIM_Y && y >= RIM_Y){
        const dx = Math.abs(x - hoopX());
        if (dx <= RIM_HALF){
          scored = true; vx *= 0.15; scoring++; hoop.style.zIndex = 6;
          net.animate([{transform:'scaleY(1)'},{transform:'scaleY(1.14)'},{transform:'scaleY(1)'}], {duration:380});
        } else if (dx <= RIM_HALF + 22){
          missed = true; vy = -vy*0.45; vx = (x < hoopX() ? -1 : 1) * Math.max(60, Math.abs(vx)*0.5);
          msg.textContent = 'Rebotó en el aro…';
        } else { missed = true; }
      }

      if (scored){
        const k = Math.min(Math.max((y - (RIM_Y+30))/60, 0), 1);
        p.el.style.opacity = 1 - k;
        if (y > RIM_Y + 90){
          scoring--; if (!scoring) hoop.style.zIndex = 3;
          return upload(p);
        }
      } else if (y > stage.clientHeight + 20 || x < -30 || x > stage.clientWidth + 30){
        return back(p, 'Casi. Ajusta la línea punteada e inténtalo otra vez.');
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function back(p, text){
    if (text) msg.textContent = text;
    p.flying = false;
    p.el.classList.remove('flying');
    p.el.style.opacity = '';
    p.el.querySelector('.bk-ball').style.transform = '';
    placeAt(p, p.home.x, p.home.y);
    p.el.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 260 });
    setTimeout(() => { p.busy = false; }, 260);
  }

  /* ---- subida (una fila por archivo) ---- */
  async function upload(p){
    const f = p.file;
    removePiece(p);
    refill();

    const row = document.createElement('div');
    row.className = 'bk-row';
    row.innerHTML = '<span class="bk-mini" aria-hidden="true"></span>' +
      '<div class="bk-meta"><div class="bk-n"></div><div class="bk-z"></div></div>' +
      '<div class="bk-prog"><span class="bk-z bk-st">Subiendo</span><div class="bk-bar"><div class="bk-fill"></div></div></div>' +
      '<div class="bk-ok"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></div>';
    row.querySelector('.bk-n').textContent = f.name;
    row.querySelector('.bk-z').textContent = fmtSize(f.size);
    dock.appendChild(row);
    dock.style.display = 'flex';
    const fill = row.querySelector('.bk-fill'), st = row.querySelector('.bk-st');
    msg.textContent = '¡Canasta! ' + f.name + ' se está subiendo.';

    const t0 = performance.now(), minDur = 1600;
    let done = false, failed = null;
    const job = Promise.resolve()
      .then(() => window.onBasketUpload(f))
      .then(() => { done = true; })
      .catch(e => { failed = e; done = true; });
    await new Promise(res => (function step(now){
      const k = Math.min((now - t0)/minDur, 1);
      fill.style.width = ((done ? k : Math.min(k, 0.9)) * 100) + '%';
      (k < 1 || !done) ? requestAnimationFrame(step) : res();
    })(t0));
    await job;

    if (failed){
      fill.classList.add('bk-err');
      st.textContent = 'Error';
      f.__bkFailed = true;
      queue.unshift(f); refill();
      msg.textContent = 'No se pudo subir ' + f.name + ': ' + ((failed && failed.message) || 'error desconocido') + '. El balón regresó para reintentar.';
      setTimeout(() => row.remove(), 4000);
      return;
    }

    delete f.__bkFailed;
    fill.style.width = '100%';
    st.textContent = 'Subido';
    row.querySelector('.bk-ok').style.display = 'flex';
    $('bk-cnt').textContent = ++count;
    updateMsg();
    const rows = dock.querySelectorAll('.bk-row');       // se quedan visibles las últimas 3
    if (rows.length > 3) rows[0].remove();
  }

  /* ---- arrastre tipo honda (por balón) ---- */
  function pullFromPointer(p, e){
    const s = stage.getBoundingClientRect();
    let px = e.clientX - s.left - p.home.x, py = e.clientY - s.top - p.home.y;
    const d = Math.hypot(px, py);
    if (d > MAXP){ px *= MAXP/d; py *= MAXP/d; }
    return { px, py };
  }
  function bindPiece(p){
    const el = p.el;
    el.addEventListener('pointerdown', e => {
      if (p.busy) return;
      p.drag = true; el.setPointerCapture(e.pointerId);
      el.classList.add('grab');
    });
    el.addEventListener('pointermove', e => {
      if (!p.drag) return;
      const { px, py } = pullFromPointer(p, e);
      placeAt(p, p.home.x + px, p.home.y + py);
      drawTraj(p, -px*K, -py*K);
    });
    el.addEventListener('pointerup', e => {
      if (!p.drag) return;
      p.drag = false; el.classList.remove('grab');
      const { px, py } = pullFromPointer(p, e);
      if (Math.hypot(px, py) < MINP){ placeAt(p, p.home.x, p.home.y); clearTraj(); return; }
      launch(p, -px*K, -py*K);
    });
    el.addEventListener('pointercancel', () => {
      if (!p.drag) return;
      p.drag = false; el.classList.remove('grab');
      placeAt(p, p.home.x, p.home.y); clearTraj();
    });
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); autoShot(p); }
    });
  }

  /* ---- tiro automático (calcula el lanzamiento perfecto) ---- */
  function autoShot(p){
    if (p.busy) return;
    const T = 1.0;
    const vx = (hoopX() - p.home.x) / T;
    const vy = (RIM_Y - p.home.y) / T - 0.5*G*T;
    let px = -vx/K, py = -vy/K;
    const d = Math.hypot(px, py);
    if (d > MAXP){ px *= MAXP/d; py *= MAXP/d; }      // solo para que se vea el jalón
    p.busy = true;
    placeAt(p, p.home.x + px, p.home.y + py);
    drawTraj(p, vx, vy);
    msg.textContent = 'Apuntando…';
    setTimeout(() => { launch(p, vx, vy); }, 600);
  }
  async function autoShotAll(){
    if (autoRun) return;
    if (!pieces.length && !queue.length){
      msg.textContent = 'Primero elige archivos: usa "Explorar archivos" o arrástralos al recuadro.';
      return;
    }
    autoRun = true;
    for (let guard = 0; guard < 400; guard++){
      const p = pieces.find(x => !x.busy && !x.file.__bkFailed);
      if (p){ autoShot(p); await wait(700); continue; }
      if (pieces.some(x => x.busy) || queue.some(f => !f.__bkFailed)){ await wait(250); continue; }
      break;
    }
    autoRun = false;
  }

  /* ---- botones y archivos ---- */
  $('bk-btnShot').onclick = autoShotAll;
  $('bk-btnBrowse').onclick = () => $('bk-input').click();
  $('bk-input').onchange = e => {
    const files = Array.from(e.target.files);
    e.target.value = '';
    if (!files.length) return;
    addFiles(files);
  };

  ['dragenter','dragover'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('over'); }));
  ['dragleave','drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('over'); }));
  zone.addEventListener('drop', e => {
    const files = Array.from(e.dataTransfer.files);
    if (!files.length) return;
    addFiles(files); autoShotAll();
  });

  /* ---- reinicio al abrir en otro proyecto ---- */
  window.BasketUploader = {
    reset(){
      pieces.filter(p => !p.flying).forEach(removePiece);
      queue = []; count = 0;
      $('bk-cnt').textContent = '0';
      dock.innerHTML = ''; dock.style.display = 'none';
      clearTraj(); updateMsg();
    }
  };

  updateMsg();
})();
