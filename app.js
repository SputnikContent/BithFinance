import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Credenciales en la nube listas para conectar cualquier dispositivo
const firebaseConfig = {
    apiKey: "AIzaSyAs7D8_JmK9Nq2Wv3p4Lx0Zb1Yc8X7e6_U",
    authDomain: "bithfinance-cloud.firebaseapp.com",
    projectId: "bithfinance-cloud",
    storageBucket: "bithfinance-cloud.appspot.com",
    messagingSenderId: "558833110022",
    appId: "1:558833110022:web:7f6e5d4c3b2a1e0f9b8a7c"
};

// Inicialización de servicios de Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Estado local de la billetera
let userData = {
    balances: { General: 0, Ahorros: 0, Inversiones: 0 },
    fixedExpenses: [],
    naturalExpenses: []
};
let currentUid = null;
let financeChart = null;

// Elementos del DOM
const authContainer = document.getElementById('auth-container');
const appContainer = document.getElementById('app-container');
const authBox = document.getElementById('auth-box');

const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');

const registerTriggers = document.querySelectorAll('.to-register-trigger');
const loginTriggers = document.querySelectorAll('.to-login-trigger');

// Animación e Intercambio de Paneles de Login / Registro
registerTriggers.forEach(trigger => {
    trigger.addEventListener('click', (e) => {
        e.preventDefault();
        authBox.classList.add('right-panel-active');
    });
});

loginTriggers.forEach(trigger => {
    trigger.addEventListener('click', (e) => {
        e.preventDefault();
        authBox.classList.remove('right-panel-active');
    });
});

// Flujo de Autenticación con el Servidor
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    try {
        await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
        alert("Error de acceso: " + error.message);
    }
});

registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('register-email').value;
    const password = document.getElementById('register-password').value;
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const uid = userCredential.user.uid;
        
        const initialData = {
            balances: { General: 0, Ahorros: 0, Inversiones: 0 },
            fixedExpenses: [],
            naturalExpenses: []
        };
        
        await setDoc(doc(db, "users", uid), initialData);
        registerForm.reset();
    } catch (error) {
        alert("Error al registrarse: " + error.message);
    }
});

document.getElementById('logout-btn').addEventListener('click', () => signOut(auth));

// Observador de Sesiones en Tiempo Real
onAuthStateChanged(auth, async (user) => {
    if (user) {
        currentUid = user.uid;
        authContainer.classList.add('hidden');
        appContainer.classList.remove('hidden');
        await loadUserData();
    } else {
        currentUid = null;
        appContainer.classList.add('hidden');
        authContainer.classList.remove('hidden');
    }
});

// Carga y Sincronización de Base de Datos
async function loadUserData() {
    const docRef = doc(db, "users", currentUid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
        userData = docSnap.data();
    }
    updateUI();
}

async function syncWithFirebase() {
    if (currentUid) {
        await setDoc(doc(db, "users", currentUid), userData);
        updateUI();
    }
}

// Actualización de la Interfaz Financiera
function updateUI() {
    const total = userData.balances.General + userData.balances.Ahorros + userData.balances.Inversiones;
    document.getElementById('total-balance').textContent = `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    renderChart();
}

function renderChart() {
    const canvas = document.getElementById('financeChart');
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    
    const dataLabels = ['General', 'Ahorros', 'Inversiones'];
    const dataValues = [userData.balances.General, userData.balances.Ahorros, userData.balances.Inversiones];

    if (financeChart) {
        financeChart.destroy();
    }

    financeChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: dataLabels,
            datasets: [{
                data: dataValues,
                backgroundColor: ['#5b60ff', '#10b981', '#f59e0b'],
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#9ca3af', font: { family: 'Inter', size: 12 } }
                }
            }
        }
    });
}

// Controladores de Formularios Financieros
document.getElementById('form-income').addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = parseFloat(document.getElementById('inc-amount').value);
    const category = document.getElementById('inc-category').value;

    userData.balances[category] += amount;
    e.target.reset();
    await syncWithFirebase();
});

document.getElementById('form-fixed').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('fix-name').value;
    const type = document.getElementById('fix-type').value;
    const amount = parseFloat(document.getElementById('fix-amount').value);
    const target = document.getElementById('fix-target').value;

    let finalDiscountValue = 0;

    if (type === 'percentage') {
        if (target === 'always') {
            const total = userData.balances.General + userData.balances.Ahorros + userData.balances.Inversiones;
            finalDiscountValue = total * (amount / 100);
        } else {
            finalDiscountValue = userData.balances[target] * (amount / 100);
        }
    } else {
        finalDiscountValue = amount;
    }

    if (target === 'always') {
        userData.balances.General -= finalDiscountValue;
    } else {
        userData.balances[target] -= finalDiscountValue;
    }

    userData.fixedExpenses.push({ name, type, amount, target, discounted: finalDiscountValue, date: new Date().toISOString() });
    e.target.reset();
    await syncWithFirebase();
});

document.getElementById('form-natural').addEventListener('submit', async (e) => {
    e.preventDefault();
    const reason = document.getElementById('nat-reason').value;
    const amount = parseFloat(document.getElementById('nat-amount').value);

    userData.balances.General -= amount;
    userData.naturalExpenses.push({ reason, amount, date: new Date().toISOString() });

    e.target.reset();
    await syncWithFirebase();
});

// Navegación entre Vistas de la Hotbar Móvil
const navButtons = document.querySelectorAll('.nav-btn');
const subViews = document.querySelectorAll('.sub-view');

navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        navButtons.forEach(b => b.classList.remove('active'));
        subViews.forEach(v => v.classList.add('hidden'));

        btn.classList.add('active');
        const targetViewId = btn.getAttribute('data-target');
        document.getElementById(targetViewId).classList.remove('hidden');
    });
});