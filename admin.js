// admin.js - Panel admin completo
if(!firebaseConfig || Object.keys(firebaseConfig).length===0) console.warn('Agrega firebaseConfig en js/firebase-config.js');
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

// Configuración paginación
let currentPage = 1;
const pageSize = 50;
let records = []; // array completo de registros

// Escáner global
let html5QrCode;
let scannerRunning = false;

// ---- Autenticación y control de acceso ----
async function checkAuth(){
  return new Promise((res)=>{
    auth.onAuthStateChanged(async user => {
      if(!user){ window.location.href = 'index.html'; return res(false); }
      const roleSnap = await db.ref('roles/' + user.uid).once('value');
      if(!roleSnap.exists() || roleSnap.val() !== 'admin'){
        alert('No tienes permisos de administrador.');
        await auth.signOut();
        window.location.href = 'index.html';
        return res(false);
      }
      res(true);
    });
  });
}

document.getElementById('logout').addEventListener('click', async ()=>{ 
  await auth.signOut();
  window.location.href = 'index.html';
});

// ---- Inicialización después de auth ----
checkAuth().then(ok=>{
  if(ok) initAdmin();
});

function initAdmin(){
  setupScannerButtons();
  loadRecords(); // carga inicial con paginación
  document.getElementById('refreshList').addEventListener('click', ()=>loadRecords(currentPage));
  document.getElementById('exportCSV').addEventListener('click', exportCSV);
  document.getElementById('exportXLSX').addEventListener('click', exportXLSX);
  document.getElementById('csvFile').addEventListener('change', handleFileUpload);
}

// ---- Función para marcar entregado ----
async function markDeliveredByKey(key){
  await db.ref('registros/' + key).update({ delivered:true, deliveredAt: new Date().toISOString() });
}

// ---- Función para eliminar registro ----
async function deleteRecordByKey(key){
  if(!confirm('¿Seguro que quieres eliminar este registro?')) return;
  await db.ref('registros/' + key).remove();
  loadRecords(currentPage);
}

// ---- Escáner QR ----
function startScanner(){
  if(scannerRunning) return;

const readerDiv = document.getElementById('reader');
readerDiv.style.width = '100%';
readerDiv.style.maxWidth = '360px';  // tamaño máximo inicial
readerDiv.style.height = 'auto';
readerDiv.style.aspectRatio = '4/3';

// Ajuste para que el video generado se adapte
setTimeout(()=>{
  const video = readerDiv.querySelector('video');
  if(video){
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';
  }
}, 500); // espera que Html5Qrcode cree el video

  html5QrCode = new Html5Qrcode("reader");
  const config = { fps: 10, qrbox: 250 };

  html5QrCode.start(
    { facingMode: "environment" },
    config,
    async (decodedText)=>{
      if(!scannerRunning) return; // evita múltiples triggers
      scannerRunning = false;
      await stopScanner();

      const resultDiv = document.getElementById('scanResult');
      resultDiv.classList.remove('hidden');
      resultDiv.innerHTML = `<p>Escaneado: <strong>${decodedText}</strong></p><p>Buscando usuario...</p>`;

      const snap = await db.ref('registros').orderByChild('code').equalTo(decodedText).once('value');
      if(!snap.exists()){ 
        resultDiv.innerHTML += '<p style="color:#b02a6f">Usuario no encontrado</p>'; 
        return; 
      }

      const data = snap.val(); 
      const key = Object.keys(data)[0];
      await markDeliveredByKey(key);

      resultDiv.innerHTML += `<p style="color:green">Marcado como ENTREGADO: ${data[key].name}</p>`;
      loadRecords(currentPage);

      // Botón para escanear otro
      const btnRescan = document.createElement('button');
      btnRescan.textContent = 'Escanear otro';
      btnRescan.className = 'btn secondary';
      btnRescan.style.marginTop = '10px';
      btnRescan.onclick = startScanner;
      resultDiv.appendChild(btnRescan);
    },
    (errorMessage)=>{
      console.log("QR scan error:", errorMessage);
    }
  ).then(()=>scannerRunning=true)
   .catch(err=>{
    document.getElementById('scanResult').innerText = 'No se pudo iniciar el escáner: ' + err;
  });
}

async function stopScanner(){
  if(html5QrCode){
    await html5QrCode.stop();
    html5QrCode.clear();
    document.getElementById('reader').innerHTML = '';
    scannerRunning = false;
  }
}

function setupScannerButtons(){
  // Agregar botón de cerrar cámara
  const scannerSection = document.querySelector('section.card h2').parentNode;
  const btnStop = document.createElement('button');
  btnStop.textContent = 'Cerrar cámara';
  btnStop.className = 'btn secondary';
  btnStop.style.marginTop = '10px';
  btnStop.onclick = stopScanner;
  scannerSection.appendChild(btnStop);

  // Inicia escáner automáticamente
  startScanner();
}

// ---- Cargar registros con paginación ----
async function loadRecords(page=1){
  const container = document.getElementById('listContainer');
  container.innerHTML = '<p>Cargando...</p>';
  const snap = await db.ref('registros').once('value');
  const data = snap.val() || {};
  records = Object.entries(data).sort((a,b)=> (a[1].name||'').localeCompare(b[1].name||''));

  const totalPages = Math.ceil(records.length / pageSize);
  currentPage = Math.min(Math.max(1, page), totalPages);

  if(records.length===0){ container.innerHTML = '<p>No hay registros.</p>'; return; }

  const start = (currentPage - 1) * pageSize;
  const pageRecords = records.slice(start, start + pageSize);

  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  ['Nombre','ID','Código','Entregado','Acciones'].forEach(h=>{
    const th = document.createElement('th'); th.textContent=h; headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  pageRecords.forEach(([key,u])=>{
    const tr = document.createElement('tr');

    const tdName = document.createElement('td'); tdName.textContent = u.name||''; tdName.setAttribute('data-label','Nombre'); tr.appendChild(tdName);
    const tdID = document.createElement('td'); tdID.textContent = u.id||''; tdID.setAttribute('data-label','ID'); tr.appendChild(tdID);
    const tdCode = document.createElement('td'); tdCode.textContent = u.code||''; tdCode.setAttribute('data-label','Código'); tr.appendChild(tdCode);
    const tdStatus = document.createElement('td'); tdStatus.textContent = u.delivered ? 'Sí' : 'No'; tdStatus.setAttribute('data-label','Entregado'); tr.appendChild(tdStatus);

    const tdActions = document.createElement('td'); tdActions.setAttribute('data-label','Acciones');
    if(!u.delivered){
      const btnDeliver = document.createElement('button'); btnDeliver.textContent='Marcar entregado'; btnDeliver.className='btn secondary';
      btnDeliver.onclick = async ()=>{ await markDeliveredByKey(key); loadRecords(currentPage); };
      tdActions.appendChild(btnDeliver);
    }
    const btnDelete = document.createElement('button'); btnDelete.textContent='Eliminar'; btnDelete.className='btn secondary';
    btnDelete.onclick = ()=>deleteRecordByKey(key);
    tdActions.appendChild(btnDelete);
    tr.appendChild(tdActions);

    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  container.innerHTML = '';
  container.appendChild(table);

  // ---- Paginación ----
  const pagination = document.createElement('div');
  pagination.style.marginTop = '12px';
  pagination.style.display = 'flex';
  pagination.style.justifyContent = 'center';
  pagination.style.gap = '6px';

  if(currentPage>1){
    const prev = document.createElement('button'); prev.textContent='◀'; prev.className='btn secondary';
    prev.onclick = ()=>loadRecords(currentPage-1);
    pagination.appendChild(prev);
  }

  const pageText = document.createElement('span'); pageText.textContent = `Página ${currentPage} / ${totalPages}`;
  pagination.appendChild(pageText);

  if(currentPage<totalPages){
    const next = document.createElement('button'); next.textContent='▶'; next.className='btn secondary';
    next.onclick = ()=>loadRecords(currentPage+1);
    pagination.appendChild(next);
  }

  container.appendChild(pagination);
}

// ---- CSV export helper ----
function arrayToCSV(rows){
  return rows.map(r => r.map(v=> '"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n');
}

// ---- Export CSV ----
async function exportCSV(){
  const rows = [['name','id','code','delivered','deliveredAt','createdAt']];
  records.forEach(([_,u])=> rows.push([u.name||'', u.id||'', u.code||'', u.delivered ? 'SI' : 'NO', u.deliveredAt || '', u.createdAt || '']));
  const csv = arrayToCSV(rows);
  const blob = new Blob([csv], {type:'text/csv'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download='fvt_export.csv'; a.click(); URL.revokeObjectURL(a.href);
}

// ---- Export XLSX ----
async function exportXLSX(){
  const rows = [['name','id','code','delivered','deliveredAt','createdAt']];
  records.forEach(([_,u])=> rows.push([u.name||'', u.id||'', u.code||'', u.delivered ? 'SI' : 'NO', u.deliveredAt || '', u.createdAt || '']));
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Registros');
  const wbout = XLSX.write(wb, {bookType:'xlsx', type:'array'});
  const blob = new Blob([wbout], {type:'application/octet-stream'});
  const a = document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='fvt_export.xlsx'; a.click(); URL.revokeObjectURL(a.href);
}

// ---- Upload CSV/XLSX ----
function handleFileUpload(ev){
  const f = ev.target.files[0]; if(!f) return;
  const ext = f.name.split('.').pop().toLowerCase();
  if(ext === 'csv'){
    Papa.parse(f, {header:true, skipEmptyLines:true, complete: async (results)=>{
      await processRows(results.data);
    }});
  } else {
    const reader = new FileReader();
    reader.onload = async (e)=>{
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, {type:'array'});
      const first = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(first, {defval:''});
      await processRows(rows);
    };
    reader.readAsArrayBuffer(f);
  }
}

// ---- Procesar filas de CSV/XLSX ----
async function processRows(rows){
  let updated=0, notFound=0;
  for(const r of rows){
    const id = (r.id || r.ID || r.Id || '').toString().trim();
    const code = (r.code || r.CODE || r.Code || '').toString().trim();
    if(id){
      const snap = await db.ref('registros/' + id).once('value');
      if(snap.exists()){ await db.ref('registros/' + id).update({delivered:true, deliveredAt:new Date().toISOString()}); updated++; } else notFound++;
    } else if(code){
      const usersSnap = await db.ref('registros').orderByChild('code').equalTo(code).once('value');
      if(usersSnap.exists()){ const k = Object.keys(usersSnap.val())[0]; await db.ref('registros/' + k).update({delivered:true, deliveredAt:new Date().toISOString()}); updated++; } else notFound++;
    }
  }
  alert('Procesado. Marcados: '+updated+'; No encontrados: '+notFound);
  loadRecords(currentPage);
}
