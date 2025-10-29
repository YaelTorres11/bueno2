// registro.js - registro publico, bloqueo de IDs duplicados y QR con descarga
if(!firebaseConfig || Object.keys(firebaseConfig).length===0) console.warn('Agrega firebaseConfig en js/firebase-config.js');
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

function makeCode(id, name){
  // deterministic code: hash of id+name + random suffix for uniqueness
  const base = (id + '|' + name).toUpperCase();
  let hash = 0;
  for(let i=0;i<base.length;i++) hash = ((hash<<5)-hash) + base.charCodeAt(i);
  hash = Math.abs(hash);
  const suffix = Math.floor(Math.random()*9000)+1000;
  return (''+hash).slice(0,6) + '' + suffix;
}

document.getElementById('regForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const name = document.getElementById('fullName').value.trim();
  const id = document.getElementById('userId').value.trim();
  if(!name || !id){ alert('Completa los campos'); return; }
  // check duplicate
  const snap = await db.ref('registros/' + id).once('value');
  if(snap.exists()){ alert('⚠️ Este ID ya fue registrado. Si crees que es un error, contacta al administrador.'); return; }
  const code = makeCode(id,name);
  const payload = { name, id, code, delivered:false, createdAt: new Date().toISOString() };
  try{
    await db.ref('registros/' + id).set(payload);
    // show QR and allow download
    document.getElementById('result').classList.remove('hidden');
    document.getElementById('codeValue').textContent = code;
    document.getElementById('qrcode').innerHTML = '';
    new QRCode(document.getElementById('qrcode'), {text: code, width:200, height:200});
    // try auto-download after a small delay if canvas present
    setTimeout(()=>{
      const canvas = document.querySelector('#qrcode canvas');
      if(canvas){
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a'); a.href = url; a.download = id + '_FVT_QR.png'; a.click();
        document.getElementById('noteCapture').textContent = 'Se descargó la imagen del QR. También puedes tomar captura.';
      } else {
        document.getElementById('noteCapture').textContent = 'Toma captura del QR o presiona "Descargar imagen del QR".';
      }
    },600);
  }catch(err){ alert('Error guardando: ' + err.message); }
});

document.getElementById('downloadQR').addEventListener('click', ()=>{
  const canvas = document.querySelector('#qrcode canvas');
  if(canvas){
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a'); a.href = url; a.download = 'QR_FVT.png'; a.click();
  } else {
    alert('El QR aún no está listo para descargarse. Intenta refrescar la página.');
  }
});

document.getElementById('okHome').addEventListener('click', ()=> window.location.href = 'index.html');
