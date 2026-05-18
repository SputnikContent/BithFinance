// CDN de Supabase para conectar tu base de datos en la nube
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm'

// REEMPLAZA ESTOS DOS VALORES CON LOS QUE TE DA SUPABASE EN PANTALLA
const SUPABASE_URL = 'TU_SUPABASE_URL'
const SUPABASE_ANON_KEY = 'TU_SUPABASE_ANON_KEY'

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// Estado local de la billetera
let userData = {
    balances: { General: 0, Ahorros: 0, Inversiones: 0 },
    fixedExpenses: [],
    naturalExpenses: []
};
let currentUid = null;
let currentEmail = null;
let financeChart = null;

// Elementos del DOM
const authContainer = document.getElementById('auth-container');
const appContainer = document.getElementById('app-container');
const authBox = document.getElementById('auth-box');

const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');

const registerTriggers = document.querySelectorAll('.to-register-trigger');
const loginTriggers = document.querySelectorAll('.to-login-trigger');

// Animación de Paneles Login / Registro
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

// Autenticación con Supabase
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
        alert("Error de acceso: " + error.message);
    } else {
        checkSession();
    }
});

registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('register-email').value;
    const password = document.getElementById('register-password').value;
    
    // Registrar usuario en autenticación
    const { data, error } = await supabase.auth.signUp({ email, password })
    
    if (error) {
        alert("Error al registrarse: " + error.message);
        return;
    }

    if (data.user) {
        const uid = data.user.id;
        const initialData = {
            balances: { General: 0, Ahorros: 0, Inversiones: 0 },
            fixedExpenses: [],
            naturalExpenses: []
        };
        
        // Guardar su tabla inicial en la base de datos
        await supabase.from('user_data').insert([{ id: uid, email: email, data: initialData }]);
        alert("¡Registro exitoso! Revisa tu correo para confirmar o intenta iniciar sesión.");
        registerForm.reset();
    }
});

document.getElementById('logout-btn').addEventListener('click', async () => {
    await supabase.auth.signOut();
    checkSession();
});

// Revisar estado de sesión activa
async function checkSession() {
    const { data: { session } } = await supabase.auth.getSession()
    if (session) {
        currentUid = session.user.id;
        currentEmail = session.user.email;
        authContainer.classList.add('hidden');
        appContainer.classList.remove('hidden');
        await loadUserData();
    } else {
        currentUid = null;
        appContainer.classList.add('hidden');
        authContainer.classList.remove('hidden');
    }
}

// Cargar datos del usuario desde la nube
async function loadUserData() {
    const { data, error } = await supabase.from('user_data').select('data').eq('id', currentUid).single();
    if (data) {
        userData = data.data;
    }
    updateUI();
}

// Sincronizar datos con la nube al hacer movimientos
async function syncWithCloud() {
    if (currentUid) {
        await supabase.from('user_data').upsert({ id: currentUid, email: currentEmail, data: userData });
        updateUI();
    }
}

// Interfaz Gráfica (Dashboard y Donut Chart)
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

    if (financeChart) financeChart.destroy();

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

// Formularios Financieros
document.getElementById('form-income').addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = parseFloat(document.getElementById('inc-amount').value);
    const category = document.getElementById('inc-category').value;
    userData.balances[category] += amount;
    e.target.reset();
    await syncWithCloud();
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
    await syncWithCloud();
});

document.getElementById('form-natural').addEventListener('submit', async (e) => {
    e.preventDefault();
    const reason = document.getElementById('nat-reason').value;
    const amount = parseFloat(document.getElementById('nat-amount').value);
    userData.balances.General -= amount;
    userData.naturalExpenses.push({ reason, amount, date: new Date().toISOString() });
    e.target.reset();
    await syncWithCloud();
});

// Hotbar de Navegación Móvil (SPA)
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

// Escuchar cambios de sesión globales
supabase.auth.onAuthStateChange((event, session) => {
    checkSession();
});

// Inicializar la app
checkSession();
