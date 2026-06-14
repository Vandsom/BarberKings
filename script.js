// ============================================
// CONFIG & FIREBASE INIT
// ============================================
const ADMIN_PHONE = "5511999999999"; // Substitua pelo número real do admin (DDI+DDD+Número)
const BOOKING_SLOTS = ["08:00","08:30","09:00","09:30","10:00","10:30","11:00","11:30","12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00","17:30","18:00","18:30","19:00","19:30"];

// Firebase SDK — Configuração do projeto BarberKing
const firebaseConfig = {
    apiKey: "AIzaSyA86kVtWxDeFWVASgWp-WEWxMXZgfDMou4",
    authDomain: "barberkings-76496.firebaseapp.com",
    databaseURL: "https://barberkings-76496-default-rtdb.firebaseio.com",
    projectId: "barberkings-76496",
    storageBucket: "barberkings-76496.firebasestorage.app",
    messagingSenderId: "589030319647",
    appId: "1:589030319647:web:fa06d5540b1dc4225b572a"
};

const firebaseApp = firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

const appointmentsCollection = db.collection('appointments');
const barbersCollection     = db.collection('barbers');
const servicesCollection    = db.collection('services');
const locksCollection       = db.collection('locks');
const settingsCollection    = db.collection('settings');

// ============================================
// STATE
// ============================================
let state = {
    view: 'client',
    adminPage: 'dashboard',
    isChartExpanded: false,
    dashboardDate: null,
    appointments: [],
    barbers: [],
    services: [],
    locks: [],
    workingHours: {}, // { "Mon": { active: true, open: "09:00", close: "18:00" }, ... }
    bookingStep: 0,
    selectedBarber: null,
    selectedService: null,
    selectedDate: null,
    selectedTime: null,
    selectedPaymentMethod: null,
    clientName: '',
    clientPhone: '',
    clientSearchPhone: '',
    clientSearchResults: null
};

// ============================================
// UTILITIES
// ============================================
const fmt = (n) => `R$ ${Number(n).toFixed(2).replace(".", ",")}`;
const fmtDate = (d) => d && d.includes('-') ? d.split('-').reverse().join('/') : d;

const animateValue = (id, start, end, duration, isCurrency = true) => {
    const obj = document.getElementById(id);
    if (!obj) return;
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        const easedProgress = progress * (2 - progress); // easeOutQuad
        const val = start + (easedProgress * (end - start));
        obj.innerHTML = isCurrency ? fmt(val) : Math.floor(val);
        if (progress < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
};

const isInsideBreak = (time, breaksStr) => {
    if (!breaksStr) return false;
    return breaksStr.split(',').some(range => {
        const [start, end] = range.trim().split('-');
        return start && end && time >= start && time < end;
    });
};

window.maskPhone = (v) => {
    v = v.replace(/\D/g, ""); // Remove tudo que não é dígito
    if (v.length > 11) v = v.slice(0, 11); // Limita a 11 dígitos
    v = v.replace(/^(\d{2})(\d)/g, "($1) $2"); // Coloca parênteses no DDD
    v = v.replace(/(\d)(\d{4})$/, "$1-$2"); // Coloca o hífen antes dos últimos 4 dígitos
    return v;
};

function getBusySlotsForBarber(barberId, date) {
    if (!barberId || !date) return [];
    const occupied = new Set();

    state.appointments
        .filter(a => a.barberId === barberId && a.date === date && a.status !== 'cancelled')
        .forEach(a => {
            const service = state.services.find(s => s.id === a.serviceId);
            const duration = service ? service.duration : 30;
            const slotsNeeded = Math.ceil(duration / 30);
            const startIndex = BOOKING_SLOTS.indexOf(a.time);
            
            if (startIndex !== -1) {
                for (let i = 0; i < slotsNeeded; i++) {
                    if (BOOKING_SLOTS[startIndex + i]) occupied.add(BOOKING_SLOTS[startIndex + i]);
                }
            }
        });
    
    state.locks
        .filter(l => (l.barberId === barberId || l.barberId === 'all') && l.date === date)
        .forEach(l => occupied.add(l.time));

    return Array.from(occupied);
}

function getAvailableSlotsForDate(barberId, serviceId, date) {
    const service = state.services.find(s => s.id === serviceId);
    const duration = service ? service.duration : 30;
    const slotsNeeded = Math.ceil(duration / 30);
    
    const dayName = new Date(date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' });
    const schedule = state.workingHours[dayName];
    if (!schedule || !schedule.active) return [];

    const busySlots = getBusySlotsForBarber(barberId, date);
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const nowTime = now.getHours().toString().padStart(2,'0') + ':' + now.getMinutes().toString().padStart(2,'0');

    return BOOKING_SLOTS.filter((slot, idx) => {
        const isPast = date === todayStr && slot < nowTime;
        if (isPast) return false;

        for (let i = 0; i < slotsNeeded; i++) {
            const futureSlot = BOOKING_SLOTS[idx + i];
            if (!futureSlot || 
                futureSlot < schedule.open || 
                futureSlot >= schedule.close || 
                busySlots.includes(futureSlot) || 
                isInsideBreak(futureSlot, schedule.breaks)) {
                return false;
            }
        }
        return true;
    });
}

function showToast(msg, isError = false) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `bg-dark-card border ${isError ? 'border-red-500/50' : 'border-green-500/50'} rounded-xl px-5 py-3.5 flex items-center gap-3 shadow-2xl animate-fade-in`;
    toast.innerHTML = `<span>${isError ? '❌' : '✅'}</span><span>${msg}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

function sendWhatsAppConfirmation(appointmentData) {
    const message = `Olá! Novo agendamento confirmado:\n\n📌 *Cliente:* ${appointmentData.client}\n📞 *WhatsApp:* ${appointmentData.phone}\n✂️ *Serviço:* ${appointmentData.service}\n👤 *Barbeiro:* ${appointmentData.barber}\n📅 *Data:* ${fmtDate(appointmentData.date)}\n⏰ *Hora:* ${appointmentData.time}\n💳 *Pagamento:* ${appointmentData.paymentMethod}\n💰 *Valor:* ${fmt(appointmentData.price)}`;
    const encoded = encodeURIComponent(message);
    window.open(`https://wa.me/${ADMIN_PHONE}?text=${encoded}`, '_blank');
}

// ============================================
// FIRESTORE LOADERS
// ============================================
async function loadAppointmentsFromFirestore() {
    try {
        const snapshot = await appointmentsCollection.orderBy('date', 'desc').get().catch(() => appointmentsCollection.get());
        state.appointments = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
        console.error("Erro ao carregar agendamentos:", error.code, error.message, error);
    }
}

async function loadBarbersFromFirestore() {
    try {
        const snapshot = await barbersCollection.get();
        state.barbers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
        console.error("Erro ao carregar barbeiros:", error);
    }
}

async function loadServicesFromFirestore() {
    try {
        const snapshot = await servicesCollection.get();
        state.services = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
        console.error("Erro ao carregar serviços:", error);
    }
}

async function loadLocksFromFirestore() {
    try {
        const snapshot = await locksCollection.where('date', '>=', new Date().toISOString().split('T')[0]).get();
        state.locks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (e) { console.error("Erro ao carregar bloqueios:", e); }
}

async function loadSettingsFromFirestore() {
    try {
        const doc = await settingsCollection.doc('schedule').get();
        if (doc.exists) {
            state.workingHours = doc.data();
        } else {
            // Default schedule if none exists
            state.workingHours = {
                "Mon": { active: true, open: "09:00", close: "19:00", breaks: "12:00-13:30" },
                "Tue": { active: true, open: "09:00", close: "19:00", breaks: "12:00-13:30" },
                "Wed": { active: true, open: "09:00", close: "19:00", breaks: "12:00-13:30" },
                "Thu": { active: true, open: "09:00", close: "19:00", breaks: "12:00-13:30" },
                "Fri": { active: true, open: "09:00", close: "19:00", breaks: "12:00-13:30" },
                "Sat": { active: true, open: "09:00", close: "17:00", breaks: "12:00-13:00" },
                "Sun": { active: false, open: "00:00", close: "00:00", breaks: "" }
            };
        }
    } catch (e) { console.error("Erro ao carregar configurações:", e); }
}

// ============================================
// RENDER — MAIN
// ============================================
function render() {
    const appEl = document.getElementById('app-root');
    if (!appEl) return;
    appEl.innerHTML = '';
    if (state.view === 'admin') {
        renderAdminView(appEl);
    } else if (state.view === 'booking') {
        renderBookingView(appEl);
    } else {
        renderClientView(appEl);
    }
}

// ============================================
// RENDER — ADMIN SHELL
// ============================================
function renderAdminView(container) {
    const sidebarHtml = document.getElementById('tpl-sidebar')?.innerHTML || '';
    container.innerHTML = `
        <div class="flex w-full min-h-screen">
            ${sidebarHtml}
            <div class="flex-1 flex flex-col md:ml-60 min-h-screen">
                <div class="h-16 bg-dark-surface border-b border-dark-border flex items-center justify-between px-4 md:px-8 sticky top-0 z-40">
                    <div class="flex items-center gap-3">
                        <button class="md:hidden text-gold p-1" onclick="toggleSidebar()">
                            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
                            </svg>
                        </button>
                        <span class="font-playfair text-lg md:text-xl font-semibold text-white" id="page-title">Dashboard</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <button class="btn btn-ghost !px-3 !py-1.5 text-xs" onclick="window.location.href='index.html'">Ver Site</button>
                        <button class="btn btn-primary !px-3 !py-1.5 text-xs" onclick="window.location.href='index.html?action=book'">Novo Agendamento</button>
                    </div>
                </div>
                <div class="p-4 md:p-8 flex-1 overflow-y-auto" id="admin-content"></div>
            </div>
        </div>
        <!-- Admin Modal -->
        <div id="admin-modal" class="hidden fixed inset-0 bg-black/70 backdrop-blur-sm z-[200] flex items-center justify-center p-4" onclick="handleModalBackdropClick(event)">
            <div id="admin-modal-content" class="bg-dark-card border border-dark-border rounded-2xl w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto"></div>
        </div>
    `;
    renderAdminMenu();
    renderAdminPage();
}

function renderAdminMenu() {
    const menu = document.getElementById('sidebar-menu');
    if (!menu) return;
    const items = [
        { id: 'dashboard',    label: 'Dashboard',     icon: '📊' },
        { id: 'appointments', label: 'Agendamentos',  icon: '📅' },
        { id: 'barbers',      label: 'Barbeiros',     icon: '✂️' },
        { id: 'services',     label: 'Serviços',      icon: '🛠️' },
        { id: 'settings',     label: 'Configurações', icon: '⚙️' },
    ];
    menu.innerHTML = items.map(item => `
        <button class="flex items-center gap-3 w-full px-3 py-2.5 mb-1 rounded-lg text-[13.5px] font-medium transition-all duration-150
            ${state.adminPage === item.id ? 'bg-gold/10 text-gold' : 'text-muted hover:bg-gold/5 hover:text-white'}"
            onclick="setAdminPage('${item.id}')">
            <span>${item.icon}</span><span>${item.label}</span>
        </button>
    `).join('');
}

function renderAdminPage() {
    const content = document.getElementById('admin-content');
    const title   = document.getElementById('page-title');
    if (!content || !title) return;
    const pages = { 
        dashboard: renderDashboardPage, 
        appointments: renderAppointmentsPage, 
        barbers: renderBarbersPage, 
        services: renderServicesPage,
        settings: renderSettingsPage
    };
    (pages[state.adminPage] || renderDashboardPage)(content, title);
}

// ============================================
// ADMIN PAGE — DASHBOARD
// ============================================
function renderDashboardPage(content, title) {
    title.innerText = 'Dashboard';

    const realToday = new Date().toISOString().split('T')[0];
    const viewDate = state.dashboardDate || realToday;
    const isToday = viewDate === realToday;
    const dateLabel = isToday ? 'Hoje' : fmtDate(viewDate);

    // Filtros para a data selecionada
    const completedInDate = state.appointments.filter(a => a.date === viewDate && a.status === 'completed');
    const pixInDate = completedInDate.filter(a => a.paymentMethod === 'PIX').reduce((s, a) => s + (Number(a.price) || 0), 0);
    const cashInDate = completedInDate.filter(a => a.paymentMethod === 'Dinheiro').reduce((s, a) => s + (Number(a.price) || 0), 0);
    const totalInDate = pixInDate + cashInDate;

    const pending   = state.appointments.filter(a => a.status === 'pending');

    // Lógica para o Gráfico de Movimento (últimos 7 dias)
    const last7Days = [...Array(7)].map((_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - i);
        return d.toISOString().split('T')[0];
    }).reverse();

    const movementData = last7Days.map(date => {
        const count = state.appointments.filter(a => a.date === date && a.status !== 'cancelled').length;
        return { date: date.split('-').slice(1).reverse().join('/'), count };
    });
    const maxCount = Math.max(...movementData.map(d => d.count), 1);

    content.innerHTML = `
        <!-- Filtro de Data -->
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-center gap-3">
                <label class="text-xs text-muted uppercase font-bold">Visualizar data:</label>
                <input type="date" class="input-field !py-1.5 !px-3 text-sm w-44" 
                    value="${viewDate}" 
                    onchange="changeDashboardDate(this.value)">
            </div>
            ${!isToday ? `
                <button class="btn btn-ghost !px-3 !py-1.5 text-xs" onclick="changeDashboardDate('')">Voltar para Hoje</button>
            ` : ''}
        </div>

        <!-- Stats Financeiros -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div class="card"><div class="text-[10px] uppercase tracking-wider text-muted mb-1">Pix (${dateLabel})</div><div id="stat-pix" class="text-xl font-bold text-blue-400">${fmt(0)}</div></div>
            <div class="card"><div class="text-[10px] uppercase tracking-wider text-muted mb-1">Dinheiro (${dateLabel})</div><div id="stat-cash" class="text-xl font-bold text-green-400">${fmt(0)}</div></div>
            <div class="card border-gold/50 bg-gold/5"><div class="text-[10px] uppercase tracking-wider text-gold mb-1 font-bold">Total (${dateLabel})</div><div id="stat-total" class="text-2xl font-bold text-white">${fmt(0)}</div></div>
            <div class="card"><div class="text-[10px] uppercase tracking-wider text-muted mb-1">Pendentes</div><div id="stat-pending" class="text-2xl font-bold text-yellow-400">0</div></div>
        </div>

        <!-- Gráfico de Movimento -->
        <div class="card mb-8">
            <div class="flex items-center justify-between mb-2">
                <h3 class="font-playfair text-lg flex items-center gap-2">📊 Movimento de Atendimentos <span class="text-xs text-muted font-sans">(Últimos 7 dias)</span></h3>
                <button class="btn btn-ghost !px-3 !py-1 text-[10px] uppercase tracking-wider" onclick="toggleMovementChart()">
                    ${state.isChartExpanded ? 'Recolher ↑' : 'Expandir ↓'}
                </button>
            </div>
            
            <div class="transition-all duration-500 ease-in-out overflow-hidden ${state.isChartExpanded ? 'max-h-[300px] opacity-100 mt-4' : 'max-h-0 opacity-0'}">
                <div class="flex items-end justify-between gap-2 h-40 pt-4 px-2">
                    ${movementData.map(d => `
                        <div class="flex-1 flex flex-col items-center gap-2 group relative">
                            <div class="absolute -top-6 text-[10px] text-gold font-bold opacity-0 group-hover:opacity-100 transition-opacity">${d.count}</div>
                            <div class="w-full bg-gold/10 rounded-t-md transition-all duration-700 hover:bg-gold/30 border-x border-t border-transparent hover:border-gold/30" style="height: ${(d.count / maxCount) * 100}%"></div>
                            <div class="text-[10px] text-muted whitespace-nowrap">${d.date}</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>

        <div class="card">
            <h3 class="font-playfair text-lg mb-4">Agendamentos Recentes</h3>
            ${state.appointments.length === 0
                ? `<p class="text-muted text-sm text-center py-8">Nenhum agendamento ainda.</p>`
                : `
                <div class="hidden md:block overflow-x-auto">
                    <table class="w-full text-left border-collapse">
                        <thead><tr class="text-[10px] uppercase text-muted border-b border-dark-border">
                            <th class="pb-3 pr-4">Cliente</th><th class="pb-3 pr-4">Serviço</th><th class="pb-3 pr-4">Barbeiro</th><th class="pb-3 pr-4">Data/Hora</th><th class="pb-3">Status</th>
                        </tr></thead>
                        <tbody>
                            ${state.appointments.slice(0,10).map(a => `
                                <tr class="border-b border-dark-border/50 hover:bg-white/5 transition-colors">
                                    <td class="py-3 pr-4 text-sm">${a.client}</td>
                                    <td class="py-3 pr-4 text-sm">${a.service}</td>
                                    <td class="py-3 pr-4 text-sm text-muted">${a.barber}</td>
                                    <td class="py-3 pr-4 text-sm font-bold text-gold">${fmtDate(a.date)} ${a.time}</td>
                                    <td class="py-3"><span class="badge badge-${a.status}">${a.status === 'completed' ? 'Concluído' : a.status}</span></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
                <div class="md:hidden space-y-3">
                    ${state.appointments.slice(0,5).map(a => `
                        <div class="bg-dark-bg/40 border border-dark-border/50 rounded-lg p-3">
                            <div class="flex justify-between items-start mb-1">
                                <div class="text-sm font-bold text-white">${a.client}</div>
                                <span class="badge badge-${a.status}">${a.status}</span>
                            </div>
                            <div class="text-xs text-muted">${a.service} • ${a.barber} • ${fmtDate(a.date)} ${a.time}</div>
                        </div>
                    `).join('')}
                </div>
                `
            }
        </div>
    `;

    // Disparar animações após o conteúdo ser injetado no DOM
    requestAnimationFrame(() => {
        animateValue('stat-pix', 0, pixInDate, 1200);
        animateValue('stat-cash', 0, cashInDate, 1200);
        animateValue('stat-total', 0, totalInDate, 1200);
        animateValue('stat-pending', 0, pending.length, 1200, false);
    });
}

// ============================================
// ADMIN PAGE — APPOINTMENTS
// ============================================
function renderAppointmentsPage(content, title) {
    title.innerText = 'Agendamentos';
    content.innerHTML = `
        <div class="flex flex-col gap-6">
            <div class="card">
                <div class="flex items-center justify-between mb-6">
                    <h3 class="font-playfair text-lg">Bloquear Horário Manualmente</h3>
                    <button class="btn btn-primary btn-sm" onclick="openLockModal()">Bloquear Horário</button>
                </div>
                <p class="text-xs text-muted">Use esta função para trancar horários em que você não estará disponível.</p>
            </div>

            <div class="card">
                <div class="flex items-center justify-between mb-6">
                    <h3 class="font-playfair text-lg">Todos os Agendamentos</h3>
                    <span class="text-xs text-muted">${state.appointments.length} total</span>
                </div>
            ${state.appointments.length === 0
                ? `<p class="text-muted text-sm text-center py-12">Nenhum agendamento encontrado.</p>`
                : `<div class="space-y-3">
                    ${state.appointments.map(a => `
                        <div class="bg-dark-bg/40 border border-dark-border/50 rounded-xl p-4">
                            <div class="flex flex-wrap justify-between items-start gap-2 mb-3">
                                <div>
                                    <div class="text-sm font-bold text-white">${a.client}</div>
                                    <div class="text-xs text-muted">${a.phone || '—'}</div>
                                </div>
                                <span class="badge badge-${a.status}">${a.status === 'confirmed' ? '✓ Confirmado' : a.status === 'pending' ? '⏳ Pendente' : '✗ Cancelado'}</span>
                            </div>
                            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-3 border-t border-dark-border/20">
                                <div><span class="text-muted block mb-0.5">Serviço</span>${a.service}</div>
                                <div><span class="text-muted block mb-0.5">Barbeiro</span>${a.barber}</div>
                                <div><span class="text-muted block mb-0.5">Data/Hora</span>${fmtDate(a.date)} ${a.time}</div>
                                <div><span class="text-muted block mb-0.5">Valor</span><span class="text-gold font-bold">${fmt(a.price || 0)}</span></div>
                            </div>
                            <div class="mt-3 flex justify-end gap-2">
                                ${a.status === 'confirmed' ? `
                                    <button class="btn btn-primary !px-3 !py-1.5 text-xs" onclick="openCompleteAppointmentModal('${a.id}')">Concluir</button>
                                ` : ''}
                                ${a.status !== 'cancelled' && a.status !== 'completed' ? `
                                    <button class="btn btn-ghost !text-red-500 !border-red-500/30 !px-3 !py-1.5 text-xs" onclick="adminCancelAppointment('${a.id}')">Cancelar</button>
                                ` : ''}
                                </div>
                        </div>
                    `).join('')}
                </div>`
            }
            </div>
        </div>
    `;
}

// ============================================
// ADMIN PAGE — BARBEIROS (CRUD)
// ============================================
function renderBarbersPage(content, title) {
    title.innerText = 'Barbeiros';
    content.innerHTML = `
        <div class="flex items-center justify-between mb-6">
            <div>
                <h2 class="font-playfair text-xl text-white">Gerenciar Barbeiros</h2>
                <p class="text-muted text-xs mt-1">${state.barbers.length} barbeiro(s) cadastrado(s)</p>
            </div>
            <button class="btn btn-primary" onclick="openBarberModal()">+ Adicionar Barbeiro</button>
        </div>
        ${state.barbers.length === 0
            ? `<div class="card text-center py-16">
                <div class="text-5xl mb-4">✂️</div>
                <p class="text-white font-semibold mb-1">Nenhum barbeiro cadastrado</p>
                <p class="text-muted text-xs">Clique em "Adicionar Barbeiro" para começar.</p>
               </div>`
            : `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                ${state.barbers.map(b => `
                    <div class="card flex items-center gap-4 group hover:border-gold/40 transition-colors">
                        <div style="background:${b.color || '#C9A86C'}" class="w-14 h-14 rounded-full flex items-center justify-center font-bold text-white text-lg shadow-lg flex-shrink-0">${b.avatar || b.name.substring(0,2).toUpperCase()}</div>
                        <div class="flex-1 min-w-0">
                            <div class="font-bold text-white truncate">${b.name}</div>
                            <div class="text-xs text-muted truncate mt-0.5">${b.specialty || 'Barbeiro'}</div>
                        </div>
                        <button class="btn btn-ghost !px-2 !py-1 !text-red-500 !border-red-500/20 opacity-0 group-hover:opacity-100 transition-opacity text-xs flex-shrink-0" onclick="deleteBarber('${b.id}')">🗑️</button>
                    </div>
                `).join('')}
               </div>`
        }
    `;
}

// ============================================
// ADMIN PAGE — SERVIÇOS (CRUD)
// ============================================
function renderServicesPage(content, title) {
    title.innerText = 'Serviços';
    content.innerHTML = `
        <div class="flex items-center justify-between mb-6">
            <div>
                <h2 class="font-playfair text-xl text-white">Gerenciar Serviços</h2>
                <p class="text-muted text-xs mt-1">${state.services.length} serviço(s) cadastrado(s)</p>
            </div>
            <button class="btn btn-primary" onclick="openServiceModal()">+ Adicionar Serviço</button>
        </div>
        ${state.services.length === 0
            ? `<div class="card text-center py-16">
                <div class="text-5xl mb-4">🛠️</div>
                <p class="text-white font-semibold mb-1">Nenhum serviço cadastrado</p>
                <p class="text-muted text-xs">Clique em "Adicionar Serviço" para começar.</p>
               </div>`
            : `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                ${state.services.map(s => `
                    <div class="card group hover:border-gold/40 transition-colors">
                        <div class="flex items-start justify-between mb-3">
                            <div class="text-3xl">${s.icon || '✂️'}</div>
                            <button class="btn btn-ghost !px-2 !py-1 !text-red-500 !border-red-500/20 opacity-0 group-hover:opacity-100 transition-opacity text-xs" onclick="deleteService('${s.id}')">🗑️</button>
                        </div>
                        <div class="font-bold text-white mb-1">${s.name}</div>
                        <div class="flex items-center justify-between mt-4 pt-3 border-t border-dark-border/30">
                            <span class="text-gold font-bold text-lg">${fmt(s.price || 0)}</span>
                            <span class="text-xs text-muted bg-dark-bg px-2 py-1 rounded-md">⏱ ${s.duration || 30} min</span>
                        </div>
                    </div>
                `).join('')}
               </div>`
        }
    `;
}

// ============================================
// ADMIN PAGE — CONFIGURAÇÕES (Agenda Semanal)
// ============================================
function renderSettingsPage(content, title) {
    title.innerText = 'Configurações da Agenda';
    const daysMap = { "Mon": "Seg", "Tue": "Ter", "Wed": "Qua", "Thu": "Qui", "Fri": "Sex", "Sat": "Sáb", "Sun": "Dom" };
    
    content.innerHTML = `
        <div class="card max-w-2xl">
            <h3 class="font-playfair text-lg mb-6">Horário de Funcionamento Semanal</h3>
            <div class="space-y-4">
                ${Object.keys(daysMap).map(dayKey => {
                    const day = state.workingHours[dayKey] || { active: false, open: "09:00", close: "18:00", breaks: "" };
                    return `
                    <div class="flex flex-wrap items-center justify-between gap-4 p-3 border-b border-dark-border/30 last:border-0">
                        <div class="flex items-center gap-3 w-32">
                            <input type="checkbox" id="check-${dayKey}" ${day.active ? 'checked' : ''} class="w-4 h-4 accent-gold">
                            <span class="text-sm font-medium text-white">${daysMap[dayKey]}</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <span class="text-[10px] text-muted uppercase">Turno:</span>
                            <input type="time" id="open-${dayKey}" value="${day.open}" class="input-field !py-1 !px-2 text-xs w-24">
                            <span class="text-muted">-</span>
                            <input type="time" id="close-${dayKey}" value="${day.close}" class="input-field !py-1 !px-2 text-xs w-24">
                        </div>
                        <div class="flex items-center gap-2">
                            <span class="text-[10px] text-muted uppercase">Pausas:</span>
                            <input type="text" id="breaks-${dayKey}" value="${day.breaks || ''}" 
                                class="input-field !py-1 !px-2 text-xs w-40" placeholder="12:00-13:00, 16:00-16:30">
                        </div>
                    </div>
                    `;
                }).join('')}
            </div>
            <div class="mt-8">
                <button class="btn btn-primary w-full justify-center" onclick="saveWorkingHours()">Salvar Agenda Semanal</button>
            </div>
        </div>
    `;
}

window.saveWorkingHours = async () => {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const newHours = {};
    days.forEach(d => {
        newHours[d] = {
            active: document.getElementById(`check-${d}`).checked,
            open: document.getElementById(`open-${d}`).value,
            close: document.getElementById(`close-${d}`).value,
            breaks: document.getElementById(`breaks-${d}`).value
        };
    });
    try {
        await settingsCollection.doc('schedule').set(newHours);
        state.workingHours = newHours;
        showToast("Agenda semanal atualizada!");
    } catch (e) { showToast("Erro ao salvar agenda.", true); }
};

// ============================================
// MODAL — BLOQUEIO DE HORÁRIO
// ============================================
window.openLockModal = () => {
    const modal = document.getElementById('admin-modal');
    const content = document.getElementById('admin-modal-content');
    content.innerHTML = `
        <div class="p-6">
            <h3 class="font-playfair text-xl text-white mb-4">Trancar Horário</h3>
            <div class="space-y-4">
                <div>
                    <label class="text-[10px] uppercase text-muted mb-1 block">Data</label>
                    <input type="date" id="lock-date" class="input-field" value="${new Date().toISOString().split('T')[0]}">
                </div>
                <div>
                    <label class="text-[10px] uppercase text-muted mb-1 block">Horário</label>
                    <select id="lock-time" class="input-field">
                        ${BOOKING_SLOTS.map(s => `<option value="${s}">${s}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="text-[10px] uppercase text-muted mb-1 block">Barbeiro</label>
                    <select id="lock-barber" class="input-field">
                        <option value="all">Todos os Barbeiros</option>
                        ${state.barbers.map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                    </select>
                </div>
            </div>
            <div class="flex gap-3 mt-8">
                <button class="btn btn-ghost flex-1 justify-center" onclick="closeModal()">Cancelar</button>
                <button class="btn btn-primary flex-[2] justify-center" onclick="saveLock()">Bloquear Horário</button>
            </div>
        </div>
    `;
    modal.classList.remove('hidden');
};

window.saveLock = async () => {
    const date = document.getElementById('lock-date').value;
    const time = document.getElementById('lock-time').value;
    const barberId = document.getElementById('lock-barber').value;

    if (!date || !time) return;

    try {
        const newLock = { date, time, barberId, createdAt: firebase.firestore.FieldValue.serverTimestamp() };
        const ref = await locksCollection.add(newLock);
        state.locks.push({ id: ref.id, ...newLock });
        closeModal();
        showToast("Horário bloqueado com sucesso!");
        if (state.adminPage === 'appointments') renderAdminPage();
    } catch (e) { showToast("Erro ao bloquear horário.", true); }
};

// ============================================
// MODAL — BARBEIRO
// ============================================
function openBarberModal() {
    const modal   = document.getElementById('admin-modal');
    const content = document.getElementById('admin-modal-content');
    const colors  = ['#C9A86C','#6C9AC9','#C96C6C','#6CC9A8','#9A6CC9'];
    content.innerHTML = `
        <div class="p-6">
            <div class="flex items-center justify-between mb-6">
                <h3 class="font-playfair text-xl text-white">Novo Barbeiro</h3>
                <button class="text-muted hover:text-white text-xl leading-none" onclick="closeModal()">✕</button>
            </div>
            <div class="space-y-4">
                <div>
                    <label class="text-[10px] uppercase tracking-widest text-muted mb-2 block">Nome Completo *</label>
                    <input type="text" id="barber-name" class="input-field" placeholder="Ex: Rafael Costa">
                </div>
                <div>
                    <label class="text-[10px] uppercase tracking-widest text-muted mb-2 block">Especialidade</label>
                    <input type="text" id="barber-specialty" class="input-field" placeholder="Ex: Corte Clássico, Barba">
                </div>
                <div>
                    <label class="text-[10px] uppercase tracking-widest text-muted mb-2 block">Cor do Avatar</label>
                    <div class="flex gap-3 flex-wrap mt-1">
                        ${colors.map((c, i) => `
                            <button type="button" class="avatar-color-btn w-9 h-9 rounded-full border-2 transition-all hover:scale-110"
                                style="background:${c}; border-color:${i === 0 ? 'white' : 'transparent'}"
                                data-color="${c}" onclick="selectAvatarColor('${c}')"></button>
                        `).join('')}
                    </div>
                    <input type="hidden" id="barber-color" value="${colors[0]}">
                </div>
            </div>
            <div class="flex gap-3 mt-8">
                <button class="btn btn-ghost flex-1 justify-center" onclick="closeModal()">Cancelar</button>
                <button class="btn btn-primary flex-[2] justify-center" onclick="saveBarber()">Salvar Barbeiro</button>
            </div>
        </div>
    `;
    modal.classList.remove('hidden');
}

// ============================================
// MODAL — SERVIÇO
// ============================================
function openServiceModal() {
    const modal   = document.getElementById('admin-modal');
    const content = document.getElementById('admin-modal-content');
    const icons   = ['✂️','🪒','💈','💇','🧔','⚡','🌟','💎'];
    content.innerHTML = `
        <div class="p-6">
            <div class="flex items-center justify-between mb-6">
                <h3 class="font-playfair text-xl text-white">Novo Serviço</h3>
                <button class="text-muted hover:text-white text-xl leading-none" onclick="closeModal()">✕</button>
            </div>
            <div class="space-y-4">
                <div>
                    <label class="text-[10px] uppercase tracking-widest text-muted mb-2 block">Nome do Serviço *</label>
                    <input type="text" id="service-name" class="input-field" placeholder="Ex: Corte Clássico">
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <label class="text-[10px] uppercase tracking-widest text-muted mb-2 block">Preço (R$) *</label>
                        <input type="number" id="service-price" class="input-field" placeholder="45" min="0" step="0.01">
                    </div>
                    <div>
                        <label class="text-[10px] uppercase tracking-widest text-muted mb-2 block">Duração (min)</label>
                        <input type="number" id="service-duration" class="input-field" placeholder="30" min="5">
                    </div>
                </div>
                <div>
                    <label class="text-[10px] uppercase tracking-widest text-muted mb-2 block">Ícone</label>
                    <div class="flex gap-2 flex-wrap mt-1">
                        ${icons.map((e, i) => `
                            <button type="button" class="icon-btn w-10 h-10 rounded-lg border text-xl flex items-center justify-center transition-all hover:scale-110
                                ${i === 0 ? 'border-gold bg-gold/10' : 'border-dark-border'}"
                                data-icon="${e}" onclick="selectServiceIcon('${e}')">${e}</button>
                        `).join('')}
                    </div>
                    <input type="hidden" id="service-icon" value="${icons[0]}">
                </div>
            </div>
            <div class="flex gap-3 mt-8">
                <button class="btn btn-ghost flex-1 justify-center" onclick="closeModal()">Cancelar</button>
                <button class="btn btn-primary flex-[2] justify-center" onclick="saveService()">Salvar Serviço</button>
            </div>
        </div>
    `;
    modal.classList.remove('hidden');
}

window.handleModalBackdropClick = (e) => {
    if (e.target === document.getElementById('admin-modal')) closeModal();
};
window.closeModal = () => document.getElementById('admin-modal')?.classList.add('hidden');

window.selectAvatarColor = (color) => {
    document.getElementById('barber-color').value = color;
    document.querySelectorAll('.avatar-color-btn').forEach(btn => {
        btn.style.borderColor = btn.dataset.color === color ? 'white' : 'transparent';
    });
};

window.selectServiceIcon = (icon) => {
    document.getElementById('service-icon').value = icon;
    document.querySelectorAll('.icon-btn').forEach(btn => {
        const sel = btn.dataset.icon === icon;
        btn.classList.toggle('border-gold', sel);
        btn.classList.toggle('bg-gold/10', sel);
        btn.classList.toggle('border-dark-border', !sel);
    });
};

// ============================================
// ADMIN CRUD HANDLERS
// ============================================
window.saveBarber = async () => {
    const name      = document.getElementById('barber-name').value.trim();
    const specialty = document.getElementById('barber-specialty').value.trim();
    const color     = document.getElementById('barber-color').value;
    if (!name) { showToast('Por favor, insira o nome do barbeiro.', true); return; }
    const avatar = name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
    const data   = { name, specialty, color, avatar };
    try {
        const ref = await barbersCollection.add(data);
        state.barbers.push({ id: ref.id, ...data });
        closeModal();
        showToast(`Barbeiro ${name} adicionado!`);
        renderAdminPage();
    } catch (e) {
        console.error(e);
        showToast('Erro ao salvar barbeiro.', true);
    }
};

window.saveService = async () => {
    const name     = document.getElementById('service-name').value.trim();
    const price    = parseFloat(document.getElementById('service-price').value);
    const duration = parseInt(document.getElementById('service-duration').value) || 30;
    const icon     = document.getElementById('service-icon').value;
    if (!name)            { showToast('Por favor, insira o nome do serviço.', true); return; }
    if (isNaN(price) || price < 0) { showToast('Por favor, insira um preço válido.', true); return; }
    const data = { name, price, duration, icon };
    try {
        const ref = await servicesCollection.add(data);
        state.services.push({ id: ref.id, ...data });
        closeModal();
        showToast(`Serviço "${name}" adicionado!`);
        renderAdminPage();
    } catch (e) {
        console.error(e);
        showToast('Erro ao salvar serviço.', true);
    }
};

window.deleteBarber = async (id) => {
    if (!confirm('Excluir este barbeiro?')) return;
    try {
        await barbersCollection.doc(id).delete();
        state.barbers = state.barbers.filter(b => b.id !== id);
        showToast('Barbeiro excluído.');
        renderAdminPage();
    } catch (e) { showToast('Erro ao excluir barbeiro.', true); }
};

window.deleteService = async (id) => {
    if (!confirm('Excluir este serviço?')) return;
    try {
        await servicesCollection.doc(id).delete();
        state.services = state.services.filter(s => s.id !== id);
        showToast('Serviço excluído.');
        renderAdminPage();
    } catch (e) { showToast('Erro ao excluir serviço.', true); }
};

window.adminCancelAppointment = async (id) => {
    if (!confirm('Cancelar este agendamento?')) return;
    try {
        await appointmentsCollection.doc(id).update({ status: 'cancelled' });
        state.appointments = state.appointments.map(a => a.id === id ? { ...a, status: 'cancelled' } : a);
        showToast('Agendamento cancelado.');
        renderAdminPage();
    } catch (e) { showToast('Erro ao cancelar agendamento.', true); }
};

window.openCompleteAppointmentModal = (id) => {
    const modal = document.getElementById('admin-modal');
    const content = document.getElementById('admin-modal-content');
    const appt = state.appointments.find(a => a.id === id);
    
    content.innerHTML = `
        <div class="p-6">
            <h3 class="font-playfair text-xl text-white mb-2">Concluir Atendimento</h3>
            <p class="text-muted text-sm mb-6">Selecione a forma de pagamento presencial para o cliente <b>${appt.client}</b>.</p>
            
            <div class="grid grid-cols-2 gap-4 mb-8">
                <button class="btn btn-ghost flex-col py-6 gap-3 hover:border-gold/50" onclick="adminCompleteAppointment('${id}', 'PIX')">
                    <span class="text-3xl">💠</span>
                    <span>PIX</span>
                </button>
                <button class="btn btn-ghost flex-col py-6 gap-3 hover:border-gold/50" onclick="adminCompleteAppointment('${id}', 'Dinheiro')">
                    <span class="text-3xl">💵</span>
                    <span>Dinheiro</span>
                </button>
            </div>
            
            <button class="btn btn-ghost w-full justify-center" onclick="closeModal()">Voltar</button>
        </div>
    `;
    modal.classList.remove('hidden');
};

window.adminCompleteAppointment = async (id, method) => {
    try {
        await appointmentsCollection.doc(id).update({ 
            status: 'completed', 
            paymentMethod: method 
        });
        state.appointments = state.appointments.map(a => a.id === id ? { ...a, status: 'completed', paymentMethod: method } : a);
        closeModal();
        showToast(`Atendimento concluído via ${method}!`);
        renderAdminPage();
    } catch (e) { showToast('Erro ao concluir atendimento.', true); }
};

window.suggestNextAvailable = () => {
    const startDate = state.selectedDate || new Date().toISOString().split('T')[0];
    let current = new Date(startDate + 'T00:00:00');
    
    // Busca nos próximos 30 dias
    for (let i = 1; i <= 30; i++) {
        current.setDate(current.getDate() + 1);
        const dateStr = current.toISOString().split('T')[0];
        
        const available = getAvailableSlotsForDate(state.selectedBarber.id, state.selectedService.id, dateStr);
        
        if (available.length > 0) {
            state.selectedDate = dateStr;
            state.selectedTime = available[0];
            showToast(`Sugerimos o dia ${fmtDate(dateStr)} às ${available[0]}`);
            renderBookingStep();
            return;
        }
    }
    showToast("Não encontramos horários disponíveis nos próximos 30 dias.", true);
};

// ============================================
// RENDER — BOOKING (Cliente)
// ============================================
function renderBookingView(container) {
    container.innerHTML = `
        <div class="min-h-screen bg-dark-bg">
            <div class="bg-gradient-to-br from-dark-surface to-dark-bg border-b border-dark-border py-12 px-6 text-center">
                <div class="text-gold text-[10px] uppercase tracking-[3px] font-bold mb-3">💈 Agende Agora</div>
                <h1 class="font-playfair text-3xl md:text-4xl text-white">BarberKing Studio</h1>
            </div>
            <div class="max-w-2xl mx-auto p-6" id="booking-flow"></div>
        </div>
    `;
    renderBookingStep();
}

function renderBookingStep() {
    const flow = document.getElementById('booking-flow');
    if (!flow) return;

    const stepLabels = ['Barbeiro', 'Serviço', 'Data & Hora', 'Confirmação'];
    const stepIndicator = `
        <div class="flex items-start justify-center gap-1 mb-10">
            ${stepLabels.map((s, i) => `
                <div class="flex items-center gap-1">
                    <div class="flex flex-col items-center">
                        <div class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300
                            ${state.bookingStep === i ? 'bg-gold text-dark-bg shadow-[0_0_15px_rgba(201,168,108,0.5)]' : state.bookingStep > i ? 'bg-green-500 text-white' : 'bg-dark-border text-muted'}">
                            ${state.bookingStep > i ? '✓' : i + 1}
                        </div>
                        <span class="text-[9px] mt-1.5 hidden sm:block ${state.bookingStep === i ? 'text-gold font-semibold' : 'text-muted'}">${s}</span>
                    </div>
                    ${i < stepLabels.length - 1 ? `<div class="w-8 sm:w-12 h-px mt-[-14px] sm:mt-[-14px] ${state.bookingStep > i ? 'bg-green-500' : 'bg-dark-border'} mx-1"></div>` : ''}
                </div>
            `).join('')}
        </div>
    `;

    // ── STEP 0: Escolher Barbeiro ──
    if (state.bookingStep === 0) {
        flow.innerHTML = stepIndicator + `
            <h2 class="text-xl font-semibold mb-6">Escolha o Barbeiro</h2>
            ${state.barbers.length === 0
                ? `<div class="card text-center py-16">
                    <div class="text-4xl mb-4">✂️</div>
                    <p class="text-white font-semibold mb-1">Nenhum barbeiro disponível</p>
                    <p class="text-muted text-xs">Por favor, tente novamente mais tarde.</p>
                   </div>`
                : `<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    ${state.barbers.map(b => `
                        <div class="card cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:border-gold/50 flex items-center gap-4
                            ${state.selectedBarber?.id === b.id ? 'border-gold bg-gold/5' : ''}"
                            onclick="selectBarber('${b.id}')">
                            <div style="background:${b.color || '#C9A86C'}" class="w-14 h-14 rounded-full flex items-center justify-center font-bold text-white text-lg shadow-lg flex-shrink-0">${b.avatar || b.name.substring(0,2).toUpperCase()}</div>
                            <div class="flex-1">
                                <div class="font-bold text-white">${b.name}</div>
                                <div class="text-xs text-muted mt-0.5">${b.specialty || 'Barbeiro'}</div>
                                ${state.selectedBarber?.id === b.id ? '<div class="text-xs text-gold mt-1.5 font-semibold">✓ Selecionado</div>' : ''}
                            </div>
                        </div>
                    `).join('')}
                   </div>`
            }
            <button class="btn btn-primary w-full mt-8 py-3 justify-center" ${!state.selectedBarber ? 'disabled' : ''} onclick="nextStep()">Continuar →</button>
        `;

    // ── STEP 1: Escolher Serviço ──
    } else if (state.bookingStep === 1) {
        flow.innerHTML = stepIndicator + `
            <h2 class="text-xl font-semibold mb-6">Escolha o Serviço</h2>
            ${state.services.length === 0
                ? `<div class="card text-center py-16">
                    <div class="text-4xl mb-4">🛠️</div>
                    <p class="text-white font-semibold mb-1">Nenhum serviço disponível</p>
                    <p class="text-muted text-xs">Por favor, tente novamente mais tarde.</p>
                   </div>`
                : `<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    ${state.services.map(s => `
                        <div class="card cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:border-gold/50
                            ${state.selectedService?.id === s.id ? 'border-gold bg-gold/5' : ''}"
                            onclick="selectService('${s.id}')">
                            <div class="flex items-start justify-between mb-3">
                                <div class="text-3xl">${s.icon || '✂️'}</div>
                                ${state.selectedService?.id === s.id ? '<div class="text-gold font-bold">✓</div>' : ''}
                            </div>
                            <div class="font-bold text-white mb-1">${s.name}</div>
                            <div class="flex items-center justify-between mt-4 pt-3 border-t border-dark-border/30">
                                <span class="text-gold font-bold text-lg">${fmt(s.price || 0)}</span>
                                <span class="text-xs text-muted bg-dark-bg px-2 py-1 rounded-md">⏱ ${s.duration || 30} min</span>
                            </div>
                        </div>
                    `).join('')}
                   </div>`
            }
            <div class="flex gap-4 mt-8">
                <button class="btn btn-ghost flex-1 justify-center" onclick="prevStep()">← Voltar</button>
                <button class="btn btn-primary flex-[2] justify-center" ${!state.selectedService ? 'disabled' : ''} onclick="nextStep()">Continuar →</button>
            </div>
        `;

    // ── STEP 2: Data & Hora ──
    } else if (state.bookingStep === 2) {
        const availableSlots = state.selectedDate ? getAvailableSlotsForDate(state.selectedBarber?.id, state.selectedService?.id, state.selectedDate) : [];
        const dayName = state.selectedDate ? new Date(state.selectedDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' }) : null;
        const schedule = dayName ? state.workingHours[dayName] : null;
        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];
        const nowTime = now.getHours().toString().padStart(2,'0') + ':' + now.getMinutes().toString().padStart(2,'0');

        flow.innerHTML = stepIndicator + `
            <h2 class="text-xl font-semibold mb-6">Data e Horário</h2>
            <div class="card mb-4">
                <div class="text-[10px] uppercase tracking-widest text-muted mb-2">1. Selecione o Dia</div>
                <input type="date" class="input-field" value="${state.selectedDate || ''}" onchange="selectDate(this.value)" min="${todayStr}">
            </div>
            ${state.selectedDate && schedule && schedule.active && availableSlots.length > 0
                ? `<div class="card">
                    <div class="text-[10px] uppercase tracking-widest text-muted mb-4">2. Horários disponíveis — ${state.selectedBarber?.name}</div>
                    <div class="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        ${BOOKING_SLOTS.map(slot => {
                            const isAvailable = availableSlots.includes(slot);
                            const isSel = state.selectedTime === slot;
                            return `<div class="slot ${!isAvailable ? 'busy' : ''} ${isSel ? 'selected' : ''}" 
                                         ${isAvailable ? `onclick="selectTime('${slot}')"` : ''}>${slot}</div>`;
                        }).join('')}
                    </div>
                   </div>`
                : state.selectedDate 
                ? `<div class="card text-center py-10">
                    <p class="text-red-400 text-sm mb-4">Lamento, não há horários disponíveis para este dia.</p>
                    <button class="btn btn-ghost text-xs text-gold border-gold/30" onclick="suggestNextAvailable()">
                        🔍 Buscar próxima data disponível
                    </button>
                   </div>`
                : `<div class="card text-center py-10 text-muted text-sm">Selecione uma data acima.</div>`
            }
            <div class="flex gap-4 mt-8">
                <button class="btn btn-ghost flex-1 justify-center" onclick="prevStep()">← Voltar</button>
                <button class="btn btn-primary flex-[2] justify-center" ${!(state.selectedDate && state.selectedTime) ? 'disabled' : ''} onclick="nextStep()">Continuar →</button>
            </div>
        `;

    // ── STEP 3: Confirmação ──
    } else if (state.bookingStep === 3) {
        flow.innerHTML = stepIndicator + `
            <h2 class="text-xl font-semibold mb-6">Confirmação e Pagamento</h2>
            <div class="card mb-5">
                <h3 class="font-playfair text-lg text-white mb-5">Resumo do Agendamento</h3>
                <div class="space-y-3 text-sm">
                    <div class="flex items-center gap-3 pb-3 border-b border-dark-border/40">
                        <div style="background:${state.selectedBarber?.color || '#C9A86C'}" class="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0">${state.selectedBarber?.avatar || '?'}</div>
                        <div><div class="text-[10px] text-muted uppercase">Barbeiro</div><div class="text-white font-semibold">${state.selectedBarber?.name}</div></div>
                    </div>
                    <div class="flex items-center gap-3 pb-3 border-b border-dark-border/40">
                        <div class="text-2xl">${state.selectedService?.icon || '✂️'}</div>
                        <div><div class="text-[10px] text-muted uppercase">Serviço</div><div class="text-white font-semibold">${state.selectedService?.name}</div></div>
                    </div>
                    <div class="flex justify-between pb-3 border-b border-dark-border/40">
                        <div class="text-muted">Data / Hora</div>
                        <div class="text-gold font-bold">${fmtDate(state.selectedDate)} às ${state.selectedTime}</div>
                    </div>
                    <div class="flex justify-between pt-1">
                        <div class="text-lg font-bold text-white">Total</div>
                        <div class="text-xl font-bold text-gold">${fmt(state.selectedService?.price || 0)}</div>
                    </div>
                </div>
            </div>
            <div class="card mb-5">
                <h3 class="text-[10px] font-bold mb-4 text-muted uppercase tracking-widest">Seus Dados</h3>
                <div class="space-y-3">
                    <div>
                        <label class="text-[10px] text-muted uppercase tracking-widest mb-1 block">Nome Completo *</label>
                        <input type="text" id="booking-client-name" class="input-field" placeholder="Seu nome completo" value="${state.clientName || ''}">
                    </div>
                    <div>
                        <label class="text-[10px] text-muted uppercase tracking-widest mb-1 block">WhatsApp *</label>
                        <input type="text" id="booking-client-phone" class="input-field" placeholder="(11) 99999-9999" 
                            value="${state.clientPhone || ''}" oninput="this.value = maskPhone(this.value)">
                    </div>
                </div>
            </div>
            <div class="flex gap-4">
                <button class="btn btn-ghost flex-1 justify-center" onclick="prevStep()">← Voltar</button>
                <button class="btn btn-primary flex-[2] justify-center" onclick="confirmBooking()">✅ Confirmar Agendamento</button>
            </div>
        `;

    // ── STEP 4: Sucesso ──
    } else {
        flow.innerHTML = `
            <div class="text-center py-16">
                <div class="text-6xl mb-6">✅</div>
                <h2 class="font-playfair text-3xl text-white mb-2">Agendado com sucesso!</h2>
                <p class="text-muted mb-1">Seu horário foi reservado e confirmado.</p>
                <p class="text-xs text-muted mb-10">Uma mensagem foi enviada via WhatsApp para confirmação.</p>
                <div class="flex flex-col sm:flex-row gap-3 justify-center">
                    <button class="btn btn-ghost px-8" onclick="setView('client')">Ver Meus Agendamentos</button>
                    <button class="btn btn-primary px-8" onclick="resetBooking()">Agendar Novamente</button>
                </div>
            </div>
        `;
    }
}

// ============================================
// RENDER — CLIENTE (consulta)
// ============================================
function renderClientView(container) {
    const results = state.clientSearchResults;
    container.innerHTML = `
        <div class="min-h-screen bg-dark-bg p-6">
            <div class="max-w-xl mx-auto">
                <div class="text-center mb-10">
                    <div class="text-gold text-[10px] uppercase tracking-[3px] font-bold mb-3">💈 BarberKing Studio</div>
                    <h1 class="font-playfair text-3xl text-white mb-2">Meus Agendamentos</h1>
                    <p class="text-muted text-sm">Consulte seus horários pelo número de WhatsApp</p>
                </div>
                <div class="card mb-8">
                    <div class="space-y-4">
                        <div>
                            <label class="text-[10px] uppercase tracking-widest text-muted mb-2 block font-semibold">Número do WhatsApp</label>
                            <input type="text" class="input-field" placeholder="(11) 99999-9999"
                                value="${state.clientSearchPhone}"
                                oninput="this.value = maskPhone(this.value); updateClientSearchPhone(this.value)"
                                onkeydown="if(event.key==='Enter') searchClientAppointments()">
                        </div>
                        <button class="btn btn-primary w-full justify-center py-3" onclick="searchClientAppointments()">
                            🔍 Buscar Agendamentos
                        </button>
                    </div>
                </div>
                <div id="client-results-container">
                    ${results !== null ? `
                        <div class="space-y-4">
                            <div class="text-xs text-muted mb-2 uppercase tracking-tighter">${results.length} agendamento(s) encontrado(s)</div>
                            ${results.length === 0
                                ? `<div class="card text-center py-10"><p class="text-muted text-sm">Nenhum agendamento encontrado para este número.</p></div>`
                                : results.map(a => `
                                    <div class="card hover:border-gold/30 transition-colors">
                                        <div class="flex justify-between items-start mb-4">
                                            <span class="badge badge-${a.status}">
                                                ${a.status === 'confirmed' ? '✓ Confirmado' : a.status === 'pending' ? '⏳ Pendente' : '✗ Cancelado'}
                                            </span>
                                            <span class="text-gold font-bold">${fmt(a.price || 0)}</span>
                                        </div>
                                        <h3 class="font-playfair text-lg text-white mb-1">${a.service}</h3>
                                        <p class="text-xs text-muted">✂️ ${a.barber} • 📅 ${fmtDate(a.date)} • ⏰ ${a.time}</p>
                                        ${a.status !== 'cancelled' ? `
                                            <div class="mt-4 pt-3 border-t border-dark-border/20">
                                                <button class="btn btn-ghost !text-red-500 !border-red-500/30 hover:!bg-red-500/10 w-full justify-center text-xs"
                                                    onclick="cancelAppointment('${a.id}')">Cancelar Agendamento</button>
                                            </div>
                                        ` : ''}
                                    </div>
                                `).join('')
                            }
                        </div>
                    ` : ''}
                </div>
                <div class="mt-10 flex flex-col gap-3">
                    <button class="btn btn-primary w-full justify-center py-3" onclick="setView('booking')">✂️ Novo Agendamento</button>
                    <button class="btn btn-ghost w-full justify-center" onclick="window.location.href='admin.html'">Acesso Administrativo</button>
                </div>
            </div>
        </div>
    `;
}

// ============================================
// HANDLERS GLOBAIS
// ============================================
window.setView = (view) => {
    if (view === 'admin' && !window.location.pathname.includes('admin.html')) {
        window.location.href = 'admin.html'; return;
    }
    if ((view === 'client' || view === 'booking') && window.location.pathname.includes('admin.html')) {
        window.location.href = 'index.html'; return;
    }
    state.view = view;
    state.bookingStep = 0;
    state.clientSearchResults = null;
    state.clientSearchPhone = '';
    render();
};

window.changeDashboardDate = (date) => {
    state.dashboardDate = date;
    renderAdminPage();
};

window.toggleMovementChart = () => {
    state.isChartExpanded = !state.isChartExpanded;
    renderAdminPage();
};

window.resetBooking = () => {
    state.bookingStep = 0;
    state.selectedBarber = null;
    state.selectedService = null;
    state.selectedDate = null;
    state.selectedTime = null;
    state.selectedPaymentMethod = null;
    state.clientName = '';
    state.clientPhone = '';
    renderBookingStep();
};

window.setAdminPage = (page) => {
    state.adminPage = page;
    renderAdminMenu();
    renderAdminPage();
    const sidebar = document.getElementById('sidebar');
    if (sidebar && !sidebar.classList.contains('-translate-x-full')) toggleSidebar();
};

window.toggleSidebar = () => {
    const sidebar  = document.getElementById('sidebar');
    const overlay  = document.getElementById('sidebar-overlay');
    if (!sidebar || !overlay) return;
    const hidden = sidebar.classList.contains('-translate-x-full');
    if (hidden) {
        overlay.classList.remove('hidden');
        setTimeout(() => { sidebar.classList.remove('-translate-x-full'); overlay.classList.remove('opacity-0'); }, 10);
    } else {
        sidebar.classList.add('-translate-x-full');
        overlay.classList.add('opacity-0');
        setTimeout(() => overlay.classList.add('hidden'), 300);
    }
};

window.updateClientSearchPhone = (val) => { state.clientSearchPhone = val; };

window.searchClientAppointments = () => {
    const phone = state.clientSearchPhone.trim().replace(/\D/g, '');
    state.clientSearchResults = state.appointments.filter(a =>
        (a.phone || '').replace(/\D/g, '') === phone
    );
    renderClientView(document.getElementById('app-root'));
};

window.cancelAppointment = async (id) => {
    if (!confirm("Tem certeza que deseja cancelar este agendamento?")) return;
    try {
        await appointmentsCollection.doc(id).update({ status: 'cancelled' });
        state.appointments = state.appointments.map(a => a.id === id ? { ...a, status: 'cancelled' } : a);
        showToast("Agendamento cancelado com sucesso.");
        window.searchClientAppointments();
    } catch (e) {
        showToast("Erro ao cancelar agendamento.", true);
    }
};

window.selectBarber = (id) => {
    state.selectedBarber = state.barbers.find(b => b.id === id);
    renderBookingStep();
};

window.selectService = (id) => {
    state.selectedService = state.services.find(s => s.id === id);
    renderBookingStep();
};

window.selectDate = (date) => {
    state.selectedDate = date;
    state.selectedTime = null;
    renderBookingStep();
};

window.selectTime = (time) => { state.selectedTime = time; renderBookingStep(); };

window.selectPaymentMethod = (method) => { state.selectedPaymentMethod = method; renderBookingStep(); };

window.nextStep = () => { state.bookingStep++; renderBookingStep(); };
window.prevStep = () => { state.bookingStep--; renderBookingStep(); };

window.confirmBooking = async () => {
    const clientName  = document.getElementById('booking-client-name')?.value.trim();
    const clientPhone = document.getElementById('booking-client-phone')?.value.trim();
    if (!clientName)  { showToast('Por favor, insira seu nome completo.', true); return; }
    if (!clientPhone) { showToast('Por favor, insira seu WhatsApp.', true); return; }
    state.clientName  = clientName;
    state.clientPhone = clientPhone;

    const newAppt = {
        client:        clientName,
        phone:         clientPhone.replace(/\D/g, ''),
        service:       state.selectedService.name,
        serviceId:     state.selectedService.id,
        barber:        state.selectedBarber.name,
        barberId:      state.selectedBarber.id,
        date:          state.selectedDate,
        time:          state.selectedTime,
        status:        'confirmed',
        price:         state.selectedService.price,
        createdAt:     firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
        const ref = await appointmentsCollection.add(newAppt);
        state.appointments.push({ id: ref.id, ...newAppt });
        showToast("Agendamento realizado com sucesso!");
        sendWhatsAppConfirmation(newAppt);
        state.bookingStep = 4;
        renderBookingStep();
    } catch (e) {
        console.error("Erro ao agendar:", e.code, e.message, e);
        showToast(`Erro ao realizar agendamento: ${e.message || 'Verifique o console para mais detalhes.'}`, true);
    }
};

// ============================================
// INIT
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await Promise.all([
            loadAppointmentsFromFirestore(),
            loadBarbersFromFirestore(),
            loadServicesFromFirestore(),
            loadLocksFromFirestore(),
            loadSettingsFromFirestore()
        ]);
    } catch (e) {
        console.error("Erro na inicialização:", e);
    }

    const isAdmin   = window.location.pathname.includes('admin.html');
    const urlParams = new URLSearchParams(window.location.search);

    if (isAdmin) {
        state.view = 'admin';
    } else if (urlParams.get('action') === 'book') {
        state.view = 'booking';
    } else {
        state.view = 'client';
    }

    render();
});