// login.js - Admin login + quick-register redirect
if(!firebaseConfig || Object.keys(firebaseConfig).length===0){
  console.warn('Agrega firebaseConfig en js/firebase-config.js');
}
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

// Auto-create admin account (only if firebase project matches and it doesn't exist)
// Credentials provided by you: administrador10@gmail.com / 1234administrador10
const ADMIN_EMAIL = 'administrador10@gmail.com';
const ADMIN_PASS = '1234administrador10';

async function ensureAdmin(){
  try{
    // Try sign in first
    await auth.signInWithEmailAndPassword(ADMIN_EMAIL, ADMIN_PASS);
    const uid = auth.currentUser.uid;
    await db.ref('roles/' + uid).set('admin');
    await auth.signOut();
  }catch(err){
    // If sign-in failed, try to create user (ignore if exists)
    try{
      const userCred = await auth.createUserWithEmailAndPassword(ADMIN_EMAIL, ADMIN_PASS);
      const uid = userCred.user.uid;
      await db.ref('roles/' + uid).set('admin');
      await auth.signOut();
    }catch(e){
      // ignore create errors (usually means user exists but different project)
      console.log('No se pudo crear o loguear admin automáticamente:', e.message);
    }
  }
}

// Run ensureAdmin on load (will only work after you paste firebaseConfig)
ensureAdmin();

document.getElementById('adminLogin').addEventListener('click', async ()=>{
  const email = document.getElementById('adminEmail').value.trim();
  const pass = document.getElementById('adminPass').value.trim();
  if(!email || !pass){ alert('Ingresa correo y contraseña'); return; }
  try{
    const user = await auth.signInWithEmailAndPassword(email, pass);
    // check role
    const uid = user.user.uid;
    const roleSnap = await db.ref('roles/' + uid).once('value');
    if(!roleSnap.exists() || roleSnap.val() !== 'admin'){
      alert('No tienes permisos de administrador.');
      await auth.signOut();
      return;
    }
    // redirect to admin panel
    window.location.href = 'admin.html';
  }catch(err){
    alert('Error al iniciar sesión: ' + err.message);
  }
});

document.getElementById('goRegister').addEventListener('click', ()=>{
  window.location.href = 'registro.html';
});
