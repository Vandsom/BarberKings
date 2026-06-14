
import { useState, useEffect, useCallback } from "react";

// ─── FIREBASE MOCK (replace with real Firebase SDK) ────────────────────────
// In production: import { initializeApp } from "firebase/app";
// import { getFirestore, ... } from "firebase/firestore";
// import { getAuth, ... } from "firebase/auth";

const FIREBASE_CONFIG = `
// firebase.js — paste your config here
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
`;

// ─── MOCK DATA ──────────────────────────────────────────────────────────────
const MOCK_SERVICES = [
  { id: "s1", name: "Corte Clássico", duration: 30, price: 45, icon: "✂️" },
  { id: "s2", name: "Barba Completa", duration: 30, price: 35, icon: "🪒" },
  { id: "s3", name: "Corte + Barba", duration: 60, price: 75, icon: "💈" },
  { id: "s4", name: "Degradê", duration: 45, price: 55, icon: "✨" },
  { id: "s5", name: "Pigmentação", duration: 90, price: 120, icon: "🎨" },
  { id: "s6", name: "Sobrancelha", duration: 15, price: 20, icon: "👁️" },
];

const MOCK_BARBERS = [
  { id: "b1", name: "Rafael Costa", rating: 4.9, cuts: 1240, avatar: "RC", color: "#C9A86C", specialty: "Degradê & Navalhado" },
  { id: "b2", name: "Diego Mendes", rating: 4.8, cuts: 980, avatar: "DM", color: "#6C9AC9", specialty: "Barba & Bigode" },
  { id: "b3", name: "Lucas Ferreira", rating: 4.7, cuts: 756, avatar: "LF", color: "#C96C6C", specialty: "Corte Clássico" },
];

const MOCK_SLOTS = ["09:00","09:30","10:00","10:30","11:00","11:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00","17:30"];
const BUSY_SLOTS = ["09:00","10:30","14:00","15:30"];

const MOCK_APPOINTMENTS = [
  { id: "a1", client: "Carlos Oliveira", service: "Corte + Barba", barber: "Rafael Costa", date: "2026-06-11", time: "09:00", status: "confirmed", price: 75, phone: "(11) 99999-0001" },
  { id: "a2", client: "Pedro Alves", service: "Degradê", barber: "Diego Mendes", date: "2026-06-11", time: "10:30", status: "confirmed", price: 55, phone: "(11) 99999-0002" },
  { id: "a3", client: "Marcos Lima", service: "Corte Clássico", barber: "Lucas Ferreira", date: "2026-06-11", time: "14:00", status: "pending", price: 45, phone: "(11) 99999-0003" },
  { id: "a4", client: "André Santos", service: "Barba Completa", barber: "Rafael Costa", date: "2026-06-12", time: "09:30", status: "confirmed", price: 35, phone: "(11) 99999-0004" },
  { id: "a5", client: "João Paulo", service: "Pigmentação", barber: "Diego Mendes", date: "2026-06-12", time: "11:00", status: "pending", price: 120, phone: "(11) 99999-0005" },
];

const STATS = {
  todayRevenue: 430,
  monthRevenue: 12480,
  todayClients: 8,
  monthClients: 218,
  occupancy: 78,
  avgTicket: 62,
};

// ─── UTILS ──────────────────────────────────────────────────────────────────
const fmt = (n) => `R$ ${n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
const getFirstDay = (year, month) => new Date(year, month, 1).getDay();
const today = new Date();
const MONTHS = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const WEEKDAYS = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

// ─── DESIGN TOKENS ─────────────────────────────────────────────────────────
const T = {
  bg:        "#0D0D0D",
  surface:   "#161616",
  card:      "#1E1E1E",
  border:    "#2A2A2A",
  gold:      "#C9A86C",
  goldLight: "#E2C98A",
  goldDim:   "#8A6E3E",
  text:      "#F0EDE8",
  muted:     "#888580",
  success:   "#4CAF7D",
  warning:   "#E8A838",
  danger:    "#E85438",
  info:      "#4A90D9",
};

// ─── GLOBAL STYLES ──────────────────────────────────────────────────────────
const GlobalStyle = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=Inter:wght@300;400;500;600&display=swap');

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      background: ${T.bg};
      color: ${T.text};
      font-family: 'Inter', sans-serif;
      font-size: 14px;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }

    ::-webkit-scrollbar { width: 4px; height: 4px; }
    ::-webkit-scrollbar-track { background: ${T.bg}; }
    ::-webkit-scrollbar-thumb { background: ${T.border}; border-radius: 2px; }
    ::-webkit-scrollbar-thumb:hover { background: ${T.muted}; }

    .app-root { display: flex; min-height: 100vh; }

    /* ── Sidebar ── */
    .sidebar {
      width: 240px; min-height: 100vh; background: ${T.surface};
      border-right: 1px solid ${T.border}; display: flex; flex-direction: column;
      position: fixed; top: 0; left: 0; z-index: 100; transition: width .25s;
    }
    .sidebar-logo {
      padding: 28px 24px 20px;
      border-bottom: 1px solid ${T.border};
    }
    .sidebar-logo .logo-mark {
      font-family: 'Playfair Display', serif;
      font-size: 22px; font-weight: 700; color: ${T.gold};
      letter-spacing: .5px;
    }
    .sidebar-logo .logo-sub {
      font-size: 10px; color: ${T.muted}; text-transform: uppercase;
      letter-spacing: 2px; margin-top: 2px;
    }
    .sidebar-nav { flex: 1; padding: 16px 12px; overflow-y: auto; }
    .nav-section-label {
      font-size: 10px; text-transform: uppercase; letter-spacing: 1.5px;
      color: ${T.muted}; padding: 8px 12px 4px; margin-top: 8px;
    }
    .nav-item {
      display: flex; align-items: center; gap: 10px;
      padding: 10px 12px; border-radius: 8px; cursor: pointer;
      color: ${T.muted}; font-size: 13.5px; font-weight: 500;
      transition: all .15s; margin-bottom: 2px; border: none;
      background: none; width: 100%; text-align: left;
    }
    .nav-item:hover { background: rgba(201,168,108,.08); color: ${T.text}; }
    .nav-item.active {
      background: rgba(201,168,108,.12); color: ${T.gold};
    }
    .nav-item .nav-icon { font-size: 16px; width: 20px; text-align: center; }
    .sidebar-footer {
      padding: 16px 12px; border-top: 1px solid ${T.border};
    }
    .user-pill {
      display: flex; align-items: center; gap: 10px;
      padding: 8px 10px; border-radius: 8px; cursor: pointer;
      transition: background .15s;
    }
    .user-pill:hover { background: rgba(255,255,255,.05); }
    .user-avatar {
      width: 32px; height: 32px; border-radius: 50%;
      background: linear-gradient(135deg, ${T.gold}, ${T.goldDim});
      display: flex; align-items: center; justify-content: center;
      font-size: 12px; font-weight: 700; color: ${T.bg}; flex-shrink: 0;
    }
    .user-name { font-size: 13px; font-weight: 500; color: ${T.text}; }
    .user-role { font-size: 11px; color: ${T.muted}; }

    /* ── Main Content ── */
    .main-content { margin-left: 240px; flex: 1; min-height: 100vh; display: flex; flex-direction: column; }
    .topbar {
      height: 60px; background: ${T.surface}; border-bottom: 1px solid ${T.border};
      display: flex; align-items: center; justify-content: space-between;
      padding: 0 28px; position: sticky; top: 0; z-index: 50;
    }
    .topbar-title { font-family: 'Playfair Display', serif; font-size: 20px; font-weight: 600; color: ${T.text}; }
    .topbar-actions { display: flex; align-items: center; gap: 12px; }
    .page-body { padding: 28px; flex: 1; }

    /* ── Cards ── */
    .card {
      background: ${T.card}; border: 1px solid ${T.border};
      border-radius: 12px; padding: 20px;
    }
    .card-sm { padding: 16px; }
    .card-title {
      font-size: 12px; text-transform: uppercase; letter-spacing: 1.2px;
      color: ${T.muted}; font-weight: 600; margin-bottom: 4px;
    }
    .card-value {
      font-family: 'Playfair Display', serif;
      font-size: 28px; font-weight: 700; color: ${T.text};
    }
    .card-delta { font-size: 12px; color: ${T.success}; font-weight: 500; margin-top: 4px; }

    /* ── Stat Grid ── */
    .stat-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }

    /* ── Buttons ── */
    .btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 9px 16px; border-radius: 8px; border: none;
      font-size: 13px; font-weight: 600; cursor: pointer; transition: all .15s;
      font-family: 'Inter', sans-serif;
    }
    .btn-primary {
      background: ${T.gold}; color: ${T.bg};
    }
    .btn-primary:hover { background: ${T.goldLight}; }
    .btn-ghost {
      background: transparent; color: ${T.muted};
      border: 1px solid ${T.border};
    }
    .btn-ghost:hover { background: rgba(255,255,255,.05); color: ${T.text}; }
    .btn-danger { background: rgba(232,84,56,.15); color: ${T.danger}; }
    .btn-danger:hover { background: rgba(232,84,56,.25); }
    .btn-sm { padding: 6px 12px; font-size: 12px; }
    .btn-full { width: 100%; justify-content: center; }

    /* ── Badges ── */
    .badge {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 3px 8px; border-radius: 20px; font-size: 11px; font-weight: 600;
    }
    .badge-confirmed { background: rgba(76,175,125,.15); color: ${T.success}; }
    .badge-pending   { background: rgba(232,168,56,.15); color: ${T.warning}; }
    .badge-cancelled { background: rgba(232,84,56,.15);  color: ${T.danger};  }

    /* ── Table ── */
    .data-table { width: 100%; border-collapse: collapse; }
    .data-table th {
      text-align: left; font-size: 11px; text-transform: uppercase;
      letter-spacing: 1px; color: ${T.muted}; font-weight: 600;
      padding: 10px 14px; border-bottom: 1px solid ${T.border};
    }
    .data-table td {
      padding: 12px 14px; border-bottom: 1px solid rgba(42,42,42,.5);
      font-size: 13px; color: ${T.text};
    }
    .data-table tr:hover td { background: rgba(255,255,255,.02); }
    .data-table tr:last-child td { border-bottom: none; }

    /* ── Inputs ── */
    .input-group { margin-bottom: 16px; }
    .input-label {
      display: block; font-size: 12px; font-weight: 600;
      color: ${T.muted}; margin-bottom: 6px; text-transform: uppercase;
      letter-spacing: .8px;
    }
    .input-field {
      width: 100%; background: ${T.bg}; border: 1px solid ${T.border};
      border-radius: 8px; padding: 10px 14px; color: ${T.text};
      font-size: 13px; font-family: 'Inter', sans-serif; transition: border .15s;
      outline: none;
    }
    .input-field:focus { border-color: ${T.gold}; }
    .input-field::placeholder { color: ${T.muted}; }

    /* ── Calendar ── */
    .cal-grid { display: grid; grid-template-columns: repeat(7,1fr); gap: 4px; }
    .cal-header-cell {
      text-align: center; font-size: 11px; font-weight: 600;
      color: ${T.muted}; padding: 6px 0; text-transform: uppercase; letter-spacing: .8px;
    }
    .cal-cell {
      aspect-ratio: 1; display: flex; align-items: center; justify-content: center;
      border-radius: 8px; font-size: 13px; cursor: pointer; font-weight: 500;
      transition: all .15s; color: ${T.muted}; border: 1px solid transparent;
    }
    .cal-cell:hover { background: rgba(201,168,108,.12); color: ${T.text}; }
    .cal-cell.today { color: ${T.gold}; font-weight: 700; }
    .cal-cell.selected { background: ${T.gold}; color: ${T.bg}; font-weight: 700; }
    .cal-cell.has-appt::after {
      content: ''; width: 4px; height: 4px; border-radius: 50%;
      background: ${T.gold}; position: absolute; bottom: 4px;
    }
    .cal-cell.has-appt { position: relative; }
    .cal-cell.other-month { opacity: .3; pointer-events: none; }

    /* ── Slot Grid ── */
    .slot-grid { display: grid; grid-template-columns: repeat(4,1fr); gap: 8px; margin-top: 12px; }
    .slot {
      padding: 8px; border-radius: 8px; text-align: center;
      border: 1px solid ${T.border}; cursor: pointer; font-size: 13px;
      font-weight: 500; transition: all .15s; color: ${T.text};
      background: ${T.bg};
    }
    .slot:hover { border-color: ${T.gold}; color: ${T.gold}; }
    .slot.selected { background: ${T.gold}; color: ${T.bg}; border-color: ${T.gold}; font-weight: 700; }
    .slot.busy { background: rgba(42,42,42,.5); color: ${T.muted}; cursor: not-allowed; opacity: .5; text-decoration: line-through; }

    /* ── Barber Card ── */
    .barber-grid { display: grid; grid-template-columns: repeat(3,1fr); gap: 12px; }
    .barber-card {
      padding: 16px; border-radius: 10px; border: 1.5px solid ${T.border};
      cursor: pointer; transition: all .2s; text-align: center;
      background: ${T.bg};
    }
    .barber-card:hover { border-color: ${T.goldDim}; transform: translateY(-2px); }
    .barber-card.selected { border-color: ${T.gold}; background: rgba(201,168,108,.06); }
    .barber-avatar {
      width: 52px; height: 52px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      font-size: 17px; font-weight: 700; color: #fff;
      margin: 0 auto 10px;
    }
    .barber-name { font-size: 13px; font-weight: 600; color: ${T.text}; }
    .barber-spec { font-size: 11px; color: ${T.muted}; margin-top: 2px; }
    .barber-rating { font-size: 12px; color: ${T.gold}; margin-top: 6px; font-weight: 600; }

    /* ── Service Card ── */
    .service-grid { display: grid; grid-template-columns: repeat(2,1fr); gap: 10px; }
    .service-card {
      padding: 14px; border-radius: 10px; border: 1.5px solid ${T.border};
      cursor: pointer; transition: all .15s; display: flex; align-items: center;
      gap: 12px; background: ${T.bg};
    }
    .service-card:hover { border-color: ${T.goldDim}; }
    .service-card.selected { border-color: ${T.gold}; background: rgba(201,168,108,.06); }
    .service-icon { font-size: 22px; }
    .service-name { font-size: 13px; font-weight: 600; color: ${T.text}; }
    .service-meta { font-size: 11px; color: ${T.muted}; margin-top: 2px; }
    .service-price { font-size: 14px; font-weight: 700; color: ${T.gold}; margin-left: auto; }

    /* ── Stepper ── */
    .stepper { display: flex; align-items: center; margin-bottom: 28px; }
    .step-item {
      display: flex; align-items: center; gap: 8px;
    }
    .step-circle {
      width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center;
      justify-content: center; font-size: 12px; font-weight: 700;
      border: 2px solid ${T.border}; color: ${T.muted}; transition: all .2s;
    }
    .step-circle.active { border-color: ${T.gold}; color: ${T.gold}; }
    .step-circle.done { background: ${T.gold}; border-color: ${T.gold}; color: ${T.bg}; }
    .step-label { font-size: 12px; font-weight: 500; color: ${T.muted}; transition: all .2s; }
    .step-label.active { color: ${T.text}; }
    .step-divider { height: 1px; flex: 1; background: ${T.border}; margin: 0 12px; }

    /* ── Divider ── */
    .divider { height: 1px; background: ${T.border}; margin: 20px 0; }

    /* ── Two-col Layout ── */
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .three-col { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; }

    /* ── Chart Bars ── */
    .bar-chart { display: flex; align-items: flex-end; gap: 6px; height: 100px; }
    .bar-item { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .bar { border-radius: 4px 4px 0 0; width: 100%; background: ${T.gold}; transition: height .4s; min-height: 4px; }
    .bar-label { font-size: 9px; color: ${T.muted}; text-transform: uppercase; }

    /* ── Tabs ── */
    .tabs { display: flex; gap: 2px; background: ${T.bg}; border-radius: 8px; padding: 3px; border: 1px solid ${T.border}; width: fit-content; margin-bottom: 20px; }
    .tab { padding: 7px 16px; border-radius: 6px; font-size: 13px; font-weight: 500; cursor: pointer; color: ${T.muted}; transition: all .15s; border: none; background: none; font-family: 'Inter', sans-serif; }
    .tab.active { background: ${T.card}; color: ${T.text}; }

    /* ── Modal ── */
    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,.7);
      display: flex; align-items: center; justify-content: center;
      z-index: 200; backdrop-filter: blur(4px);
    }
    .modal {
      background: ${T.card}; border: 1px solid ${T.border};
      border-radius: 16px; padding: 28px; max-width: 460px; width: 90%;
      max-height: 90vh; overflow-y: auto;
    }
    .modal-title {
      font-family: 'Playfair Display', serif;
      font-size: 20px; font-weight: 700; color: ${T.text}; margin-bottom: 4px;
    }
    .modal-sub { font-size: 13px; color: ${T.muted}; margin-bottom: 24px; }

    /* ── Notification dot ── */
    .notif-dot {
      width: 8px; height: 8px; border-radius: 50%;
      background: ${T.gold}; display: inline-block; margin-left: 6px;
    }

    /* ── Gold line accent ── */
    .gold-line { width: 32px; height: 2px; background: ${T.gold}; margin-bottom: 12px; }

    /* ── Appointment Row ── */
    .appt-row {
      display: flex; align-items: center; gap: 14px;
      padding: 12px 0; border-bottom: 1px solid rgba(42,42,42,.5);
    }
    .appt-row:last-child { border-bottom: none; }
    .appt-time-tag {
      background: rgba(201,168,108,.1); color: ${T.gold};
      font-size: 12px; font-weight: 700; padding: 4px 10px;
      border-radius: 6px; white-space: nowrap; min-width: 56px; text-align: center;
    }
    .appt-client-name { font-size: 13px; font-weight: 600; color: ${T.text}; }
    .appt-meta { font-size: 12px; color: ${T.muted}; }

    /* ── Booking landing page ── */
    .booking-landing {
      min-height: 100vh; background: ${T.bg};
      display: flex; flex-direction: column;
    }
    .booking-hero {
      background: linear-gradient(135deg, #161616 0%, #1a1410 100%);
      border-bottom: 1px solid ${T.border};
      padding: 60px 24px 40px;
      text-align: center; position: relative; overflow: hidden;
    }
    .booking-hero::before {
      content: ''; position: absolute; inset: 0;
      background: radial-gradient(ellipse 60% 50% at 50% 0%, rgba(201,168,108,.08), transparent);
    }
    .hero-eyebrow { font-size: 11px; text-transform: uppercase; letter-spacing: 2.5px; color: ${T.gold}; font-weight: 600; margin-bottom: 12px; }
    .hero-title { font-family: 'Playfair Display', serif; font-size: 38px; font-weight: 700; color: ${T.text}; line-height: 1.2; }
    .hero-sub { font-size: 15px; color: ${T.muted}; margin-top: 10px; }

    /* ── Toast ── */
    .toast {
      position: fixed; bottom: 24px; right: 24px; z-index: 500;
      background: ${T.card}; border: 1px solid ${T.success};
      border-radius: 10px; padding: 14px 20px; display: flex; align-items: center; gap: 10px;
      box-shadow: 0 8px 32px rgba(0,0,0,.4); animation: slideIn .3s ease;
      min-width: 280px;
    }
    @keyframes slideIn { from { transform: translateX(120%); opacity:0; } to { transform: translateX(0); opacity:1; } }

    /* ── Responsive hints ── */
    @media (max-width: 1100px) {
      .sidebar { width: 60px; }
      .sidebar-logo .logo-sub, .nav-item span, .user-name, .user-role, .nav-section-label { display: none; }
      .sidebar-logo .logo-mark { font-size: 18px; }
      .main-content { margin-left: 60px; }
      .stat-grid { grid-template-columns: repeat(2,1fr); }
      .barber-grid { grid-template-columns: repeat(2,1fr); }
    }
    @media (max-width: 700px) {
      .sidebar { display: none; }
      .main-content { margin-left: 0; }
      .stat-grid { grid-template-columns: 1fr 1fr; }
      .two-col { grid-template-columns: 1fr; }
      .three-col { grid-template-columns: 1fr; }
      .service-grid { grid-template-columns: 1fr; }
    }

    /* ── Misc ── */
    .section-header {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 16px;
    }
    .section-title {
      font-family: 'Playfair Display', serif;
      font-size: 17px; font-weight: 600; color: ${T.text};
    }
    .tag {
      padding: 3px 10px; border-radius: 20px; font-size: 11px; font-weight: 600;
      background: rgba(201,168,108,.12); color: ${T.gold};
    }
    .empty-state {
      text-align: center; padding: 40px 20px;
    }
    .empty-state .empty-icon { font-size: 36px; margin-bottom: 12px; }
    .empty-state p { color: ${T.muted}; font-size: 13px; }
    .pill-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .pill {
      padding: 4px 12px; border-radius: 20px; font-size: 12px;
      background: rgba(255,255,255,.05); color: ${T.muted};
      border: 1px solid ${T.border}; cursor: pointer; transition: all .15s;
    }
    .pill:hover, .pill.active { background: rgba(201,168,108,.12); color: ${T.gold}; border-color: ${T.gold}; }
  `}</style>
);

// ─── COMPONENTS ─────────────────────────────────────────────────────────────

function Toast({ msg, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 3500); return () => clearTimeout(t); }, []);
  return (
    <div className="toast">
      <span style={{ fontSize: 18 }}>✅</span>
      <span style={{ fontSize: 13, fontWeight: 500 }}>{msg}</span>
    </div>
  );
}

function StatCard({ label, value, delta, icon, accent }) {
  return (
    <div className="card card-sm">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div className="card-title">{label}</div>
          <div className="card-value" style={{ fontSize: 24 }}>{value}</div>
          {delta && <div className="card-delta">↑ {delta}</div>}
        </div>
        <div style={{ fontSize: 24, opacity: .7 }}>{icon}</div>
      </div>
    </div>
  );
}

function MiniCalendar({ year, month, selected, onSelect, appointments }) {
  const days = getDaysInMonth(year, month);
  const firstDay = getFirstDay(year, month);
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push({ day: null });
  for (let d = 1; d <= days; d++) cells.push({ day: d });

  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  return (
    <div>
      <div className="cal-grid">
        {WEEKDAYS.map(w => <div key={w} className="cal-header-cell">{w}</div>)}
        {cells.map((c, i) => {
          if (!c.day) return <div key={i} />;
          const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`;
          const hasAppt = appointments.some(a => a.date === dateStr);
          const isToday = dateStr === todayStr;
          const isSel = dateStr === selected;
          return (
            <div
              key={i}
              className={`cal-cell${isToday ? " today" : ""}${isSel ? " selected" : ""}${hasAppt ? " has-appt" : ""}`}
              onClick={() => onSelect(dateStr)}
            >{c.day}</div>
          );
        })}
      </div>
    </div>
  );
}

function BarChart({ data }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="bar-chart">
      {data.map((d, i) => (
        <div key={i} className="bar-item">
          <div className="bar" style={{ height: `${(d.value / max) * 80}px`, opacity: i === data.length - 1 ? 1 : .6 }} />
          <div className="bar-label">{d.label}</div>
        </div>
      ))}
    </div>
  );
}

// ─── ADMIN PAGES ─────────────────────────────────────────────────────────────

function AdminDashboard({ appointments }) {
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const todayAppts = appointments.filter(a => a.date === todayStr);
  const weekData = [
    { label: "Seg", value: 6 }, { label: "Ter", value: 8 }, { label: "Qua", value: 5 },
    { label: "Qui", value: 9 }, { label: "Sex", value: 11 }, { label: "Sáb", value: 14 }, { label: "Dom", value: 3 },
  ];

  return (
    <div>
      <div className="stat-grid">
        <StatCard label="Receita hoje" value={fmt(STATS.todayRevenue)} delta="12% vs ontem" icon="💰" />
        <StatCard label="Clientes hoje" value={STATS.todayClients} delta="2 a mais" icon="👥" />
        <StatCard label="Receita mensal" value={fmt(STATS.monthRevenue)} delta="18% vs mês ant." icon="📈" />
        <StatCard label="Clientes mês" value={STATS.monthClients} icon="✂️" />
        <StatCard label="Ocupação" value={`${STATS.occupancy}%`} icon="⏱️" />
        <StatCard label="Ticket médio" value={fmt(STATS.avgTicket)} delta="R$ 4 acima" icon="🏷️" />
      </div>

      <div className="two-col">
        <div className="card">
          <div className="section-header">
            <span className="section-title">Agenda de hoje</span>
            <span className="tag">{todayAppts.length} agendamentos</span>
          </div>
          {todayAppts.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📅</div>
              <p>Nenhum agendamento hoje</p>
            </div>
          ) : todayAppts.map(a => (
            <div key={a.id} className="appt-row">
              <div className="appt-time-tag">{a.time}</div>
              <div style={{ flex: 1 }}>
                <div className="appt-client-name">{a.client}</div>
                <div className="appt-meta">{a.service} · {a.barber}</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: T.gold }}>{fmt(a.price)}</span>
                <span className={`badge badge-${a.status}`}>{a.status === "confirmed" ? "Confirmado" : "Pendente"}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="section-header">
            <span className="section-title">Atendimentos por dia</span>
            <span style={{ fontSize: 12, color: T.muted }}>Esta semana</span>
          </div>
          <BarChart data={weekData} />
          <div className="divider" />
          <div className="section-header" style={{ marginBottom: 0 }}>
            <span className="section-title">Top serviços</span>
          </div>
          {[
            { name: "Corte + Barba", pct: 38 }, { name: "Degradê", pct: 27 },
            { name: "Corte Clássico", pct: 20 }, { name: "Barba Completa", pct: 15 },
          ].map(s => (
            <div key={s.name} style={{ marginTop: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 12 }}>{s.name}</span>
                <span style={{ fontSize: 12, color: T.gold, fontWeight: 600 }}>{s.pct}%</span>
              </div>
              <div style={{ height: 4, borderRadius: 2, background: T.border }}>
                <div style={{ height: "100%", borderRadius: 2, background: T.gold, width: `${s.pct}%`, opacity: .8 }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AdminAppointments({ appointments, setAppointments, onToast }) {
  const [tab, setTab] = useState("all");
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [selDate, setSelDate] = useState(null);

  const filtered = appointments.filter(a => {
    if (tab === "confirmed") return a.status === "confirmed";
    if (tab === "pending") return a.status === "pending";
    if (selDate) return a.date === selDate;
    return true;
  });

  const cancel = (id) => {
    setAppointments(prev => prev.map(a => a.id === id ? { ...a, status: "cancelled" } : a));
    onToast("Agendamento cancelado.");
  };
  const confirm = (id) => {
    setAppointments(prev => prev.map(a => a.id === id ? { ...a, status: "confirmed" } : a));
    onToast("Agendamento confirmado!");
  };

  return (
    <div className="two-col" style={{ gridTemplateColumns: "280px 1fr" }}>
      <div>
        <div className="card">
          <div className="section-header" style={{ marginBottom: 12 }}>
            <span className="section-title" style={{ fontSize: 15 }}>{MONTHS[calMonth]} {calYear}</span>
            <div style={{ display: "flex", gap: 4 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => { if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); } else setCalMonth(m => m - 1); }}>‹</button>
              <button className="btn btn-ghost btn-sm" onClick={() => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); } else setCalMonth(m => m + 1); }}>›</button>
            </div>
          </div>
          <MiniCalendar year={calYear} month={calMonth} selected={selDate} onSelect={d => setSelDate(d === selDate ? null : d)} appointments={appointments} />
          {selDate && (
            <div style={{ marginTop: 12, padding: "8px 12px", background: "rgba(201,168,108,.08)", borderRadius: 8, fontSize: 12, color: T.gold }}>
              📅 Filtrado: {selDate} · <button onClick={() => setSelDate(null)} style={{ background: "none", border: "none", color: T.muted, cursor: "pointer", fontSize: 11 }}>Limpar</button>
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="tabs">
          {[["all","Todos"],["confirmed","Confirmados"],["pending","Pendentes"]].map(([v, l]) => (
            <button key={v} className={`tab${tab === v ? " active" : ""}`} onClick={() => setTab(v)}>{l}</button>
          ))}
        </div>
        <div className="card" style={{ padding: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Cliente</th><th>Serviço</th><th>Barbeiro</th><th>Data / Hora</th><th>Valor</th><th>Status</th><th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7}><div className="empty-state"><div className="empty-icon">📋</div><p>Nenhum agendamento encontrado</p></div></td></tr>
              ) : filtered.map(a => (
                <tr key={a.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{a.client}</div>
                    <div style={{ fontSize: 11, color: T.muted }}>{a.phone}</div>
                  </td>
                  <td>{a.service}</td>
                  <td>{a.barber}</td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{a.date}</div>
                    <div style={{ color: T.gold, fontSize: 12, fontWeight: 700 }}>{a.time}</div>
                  </td>
                  <td style={{ fontWeight: 700, color: T.gold }}>{fmt(a.price)}</td>
                  <td><span className={`badge badge-${a.status}`}>{a.status === "confirmed" ? "✓ Confirmado" : a.status === "pending" ? "⏳ Pendente" : "✗ Cancelado"}</span></td>
                  <td>
                    <div style={{ display: "flex", gap: 4 }}>
                      {a.status === "pending" && <button className="btn btn-sm" style={{ background: "rgba(76,175,125,.15)", color: T.success }} onClick={() => confirm(a.id)}>Confirmar</button>}
                      {a.status !== "cancelled" && <button className="btn btn-danger btn-sm" onClick={() => cancel(a.id)}>Cancelar</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminBarbers() {
  return (
    <div>
      <div className="section-header">
        <span className="section-title">Equipe</span>
        <button className="btn btn-primary btn-sm">+ Novo Barbeiro</button>
      </div>
      <div className="barber-grid">
        {MOCK_BARBERS.map(b => (
          <div key={b.id} className="card">
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
              <div className="barber-avatar" style={{ background: b.color, width: 48, height: 48, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, color: "#fff" }}>{b.avatar}</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{b.name}</div>
                <div style={{ color: T.muted, fontSize: 12 }}>{b.specialty}</div>
              </div>
            </div>
            <div className="divider" style={{ margin: "0 0 14px" }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div><div className="card-title">Avaliação</div><div style={{ fontSize: 18, fontWeight: 700, color: T.gold }}>⭐ {b.rating}</div></div>
              <div><div className="card-title">Cortes</div><div style={{ fontSize: 18, fontWeight: 700 }}>{b.cuts.toLocaleString()}</div></div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button className="btn btn-ghost btn-sm" style={{ flex: 1 }}>Ver agenda</button>
              <button className="btn btn-ghost btn-sm" style={{ flex: 1 }}>Editar</button>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 24 }}>
        <div className="section-header"><span className="section-title">Serviços oferecidos</span><button className="btn btn-primary btn-sm">+ Novo Serviço</button></div>
        <div className="card" style={{ padding: 0 }}>
          <table className="data-table">
            <thead><tr><th>Serviço</th><th>Duração</th><th>Preço</th><th>Ações</th></tr></thead>
            <tbody>
              {MOCK_SERVICES.map(s => (
                <tr key={s.id}>
                  <td><span style={{ marginRight: 8 }}>{s.icon}</span><strong>{s.name}</strong></td>
                  <td>{s.duration} min</td>
                  <td style={{ fontWeight: 700, color: T.gold }}>{fmt(s.price)}</td>
                  <td><button className="btn btn-ghost btn-sm">Editar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminFinancial() {
  const monthData = [
    { label: "Jan", value: 9200 }, { label: "Fev", value: 8400 }, { label: "Mar", value: 10100 },
    { label: "Abr", value: 9800 }, { label: "Mai", value: 11200 }, { label: "Jun", value: 12480 },
  ];
  return (
    <div>
      <div className="stat-grid" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        <StatCard label="Receita mensal" value={fmt(12480)} delta="18% ↑" icon="💰" />
        <StatCard label="Despesas" value={fmt(4200)} icon="📤" />
        <StatCard label="Lucro líquido" value={fmt(8280)} delta="22% ↑" icon="📊" />
        <StatCard label="Projeção" value={fmt(14000)} icon="🎯" />
      </div>
      <div className="two-col">
        <div className="card">
          <div className="section-title" style={{ marginBottom: 16 }}>Receita por mês</div>
          <BarChart data={monthData} />
        </div>
        <div className="card">
          <div className="section-title" style={{ marginBottom: 16 }}>Receita por barbeiro</div>
          {MOCK_BARBERS.map((b, i) => {
            const vals = [4800, 4200, 3480];
            return (
              <div key={b.id} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                  <span style={{ fontSize: 13 }}>{b.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: T.gold }}>{fmt(vals[i])}</span>
                </div>
                <div style={{ height: 5, borderRadius: 3, background: T.border }}>
                  <div style={{ height: "100%", borderRadius: 3, background: b.color, width: `${[85, 74, 62][i]}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AdminSettings() {
  return (
    <div>
      <div className="two-col">
        <div>
          <div className="card">
            <div className="section-title" style={{ marginBottom: 16 }}>Dados da Barbearia</div>
            <div className="input-group"><label className="input-label">Nome</label><input className="input-field" defaultValue="BarberKing Studio" /></div>
            <div className="input-group"><label className="input-label">Telefone</label><input className="input-field" defaultValue="(11) 3456-7890" /></div>
            <div className="input-group"><label className="input-label">Endereço</label><input className="input-field" defaultValue="Rua Augusta, 1500 – Consolação, SP" /></div>
            <div className="input-group"><label className="input-label">Instagram</label><input className="input-field" defaultValue="@barberking.studio" /></div>
            <button className="btn btn-primary">Salvar alterações</button>
          </div>
        </div>
        <div>
          <div className="card">
            <div className="section-title" style={{ marginBottom: 16 }}>Horário de Funcionamento</div>
            {[["Segunda","09:00","20:00"],["Terça","09:00","20:00"],["Quarta","09:00","20:00"],["Quinta","09:00","20:00"],["Sexta","09:00","20:00"],["Sábado","09:00","18:00"],["Domingo","—","—"]].map(([d, o, c]) => (
              <div key={d} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${T.border}` }}>
                <span style={{ fontSize: 13, fontWeight: 500, width: 80 }}>{d}</span>
                <div style={{ display: "flex", gap: 8 }}>
                  <input className="input-field" defaultValue={o} style={{ width: 70, textAlign: "center", padding: "6px 8px" }} />
                  <span style={{ color: T.muted, lineHeight: "36px" }}>—</span>
                  <input className="input-field" defaultValue={c} style={{ width: 70, textAlign: "center", padding: "6px 8px" }} disabled={d === "Domingo"} />
                </div>
              </div>
            ))}
            <button className="btn btn-primary" style={{ marginTop: 16 }}>Salvar horários</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── BOOKING FLOW ────────────────────────────────────────────────────────────

function BookingPage({ onToast, appointments, setAppointments }) {
  const [step, setStep] = useState(0); // 0=service, 1=barber, 2=datetime, 3=info, 4=done
  const [service, setService] = useState(null);
  const [barber, setBarber] = useState(null);
  const [date, setDate] = useState(null);
  const [slot, setSlot] = useState(null);
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [form, setForm] = useState({ name: "", phone: "", email: "" });

  const STEPS = ["Serviço", "Barbeiro", "Data & Hora", "Seus dados"];

  const canNext = [
    !!service, !!barber, !!(date && slot), !!(form.name && form.phone)
  ];

  const submit = () => {
    const newAppt = {
      id: `a${Date.now()}`,
      client: form.name,
      service: service.name,
      barber: barber.name,
      date, time: slot,
      status: "confirmed",
      price: service.price,
      phone: form.phone,
    };
    setAppointments(prev => [newAppt, ...prev]);
    setStep(4);
    onToast("Agendamento confirmado! ✂️");
  };

  const reset = () => { setStep(0); setService(null); setBarber(null); setDate(null); setSlot(null); setForm({ name: "", phone: "", email: "" }); };

  return (
    <div className="booking-landing">
      <div className="booking-hero">
        <div className="hero-eyebrow">💈 Agende agora</div>
        <div className="hero-title">BarberKing Studio</div>
        <div className="hero-sub">Rua Augusta, 1500 · Seg–Sex 9h–20h · Sáb 9h–18h</div>
      </div>

      <div style={{ maxWidth: 640, margin: "0 auto", padding: "32px 20px", flex: 1 }}>
        {step < 4 && (
          <div className="stepper">
            {STEPS.map((s, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", flex: i < STEPS.length - 1 ? 1 : undefined }}>
                <div className="step-item">
                  <div className={`step-circle${i < step ? " done" : i === step ? " active" : ""}`}>
                    {i < step ? "✓" : i + 1}
                  </div>
                  <span className={`step-label${i === step ? " active" : ""}`}>{s}</span>
                </div>
                {i < STEPS.length - 1 && <div className="step-divider" />}
              </div>
            ))}
          </div>
        )}

        {step === 0 && (
          <div>
            <div className="gold-line" />
            <div className="section-title" style={{ marginBottom: 16 }}>Escolha o serviço</div>
            <div className="service-grid">
              {MOCK_SERVICES.map(s => (
                <div key={s.id} className={`service-card${service?.id === s.id ? " selected" : ""}`} onClick={() => setService(s)}>
                  <div className="service-icon">{s.icon}</div>
                  <div>
                    <div className="service-name">{s.name}</div>
                    <div className="service-meta">{s.duration} min</div>
                  </div>
                  <div className="service-price">{fmt(s.price)}</div>
                </div>
              ))}
            </div>
            <button className="btn btn-primary btn-full" style={{ marginTop: 20 }} disabled={!canNext[0]} onClick={() => setStep(1)}>
              Continuar →
            </button>
          </div>
        )}

        {step === 1 && (
          <div>
            <div className="gold-line" />
            <div className="section-title" style={{ marginBottom: 4 }}>Escolha o barbeiro</div>
            <div style={{ color: T.muted, fontSize: 13, marginBottom: 16 }}>ou deixe para nós escolhermos</div>
            <div className="barber-grid">
              {MOCK_BARBERS.map(b => (
                <div key={b.id} className={`barber-card${barber?.id === b.id ? " selected" : ""}`} onClick={() => setBarber(b)}>
                  <div className="barber-avatar" style={{ background: b.color }}>{b.avatar}</div>
                  <div className="barber-name">{b.name}</div>
                  <div className="barber-spec">{b.specialty}</div>
                  <div className="barber-rating">⭐ {b.rating}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setStep(0)}>← Voltar</button>
              <button className="btn btn-primary" style={{ flex: 2 }} disabled={!canNext[1]} onClick={() => setStep(2)}>Continuar →</button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="gold-line" />
            <div className="section-title" style={{ marginBottom: 16 }}>Escolha data e horário</div>
            <div className="card" style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <span style={{ fontWeight: 600 }}>{MONTHS[calMonth]} {calYear}</span>
                <div style={{ display: "flex", gap: 4 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => { if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); } else setCalMonth(m => m - 1); }}>‹</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); } else setCalMonth(m => m + 1); }}>›</button>
                </div>
              </div>
              <MiniCalendar year={calYear} month={calMonth} selected={date} onSelect={setDate} appointments={appointments} />
            </div>
            {date && (
              <div className="card">
                <div style={{ fontSize: 12, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".8px" }}>Horários disponíveis</div>
                <div style={{ fontSize: 13, color: T.gold, marginBottom: 12 }}>{date}</div>
                <div className="slot-grid">
                  {MOCK_SLOTS.map(s => (
                    <div key={s} className={`slot${BUSY_SLOTS.includes(s) ? " busy" : ""}${slot === s ? " selected" : ""}`}
                      onClick={() => !BUSY_SLOTS.includes(s) && setSlot(s)}>{s}</div>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setStep(1)}>← Voltar</button>
              <button className="btn btn-primary" style={{ flex: 2 }} disabled={!canNext[2]} onClick={() => setStep(3)}>Continuar →</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <div className="gold-line" />
            <div className="section-title" style={{ marginBottom: 4 }}>Seus dados</div>
            <div style={{ color: T.muted, fontSize: 13, marginBottom: 20 }}>Para confirmar seu agendamento</div>
            <div className="card" style={{ marginBottom: 16, background: "rgba(201,168,108,.06)", borderColor: T.goldDim }}>
              <div style={{ fontSize: 12, color: T.muted, marginBottom: 8, textTransform: "uppercase", letterSpacing: ".8px" }}>Resumo</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {[["Serviço", `${service?.icon} ${service?.name}`], ["Barbeiro", barber?.name], ["Data", date], ["Horário", slot], ["Duração", `${service?.duration} min`], ["Valor", fmt(service?.price || 0)]].map(([l, v]) => (
                  <div key={l}><div style={{ fontSize: 11, color: T.muted }}>{l}</div><div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{v}</div></div>
                ))}
              </div>
            </div>
            <div className="input-group"><label className="input-label">Nome completo *</label><input className="input-field" placeholder="João da Silva" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} /></div>
            <div className="input-group"><label className="input-label">WhatsApp *</label><input className="input-field" placeholder="(11) 99999-9999" value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} /></div>
            <div className="input-group"><label className="input-label">E-mail</label><input className="input-field" placeholder="joao@email.com" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} /></div>
            <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setStep(2)}>← Voltar</button>
              <button className="btn btn-primary" style={{ flex: 2 }} disabled={!canNext[3]} onClick={submit}>Confirmar agendamento ✓</button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div style={{ textAlign: "center", padding: "40px 0" }}>
            <div style={{ fontSize: 56, marginBottom: 16 }}>✅</div>
            <div className="gold-line" style={{ margin: "0 auto 16px" }} />
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, fontWeight: 700, color: T.text, marginBottom: 8 }}>
              Agendado com sucesso!
            </div>
            <div style={{ color: T.muted, fontSize: 14, marginBottom: 24, lineHeight: 1.8 }}>
              {form.name}, seu horário está confirmado.<br />
              <strong style={{ color: T.gold }}>{service?.name}</strong> com <strong style={{ color: T.gold }}>{barber?.name}</strong><br />
              {date} às {slot}
            </div>
            <div style={{ background: "rgba(201,168,108,.08)", border: `1px solid ${T.goldDim}`, borderRadius: 10, padding: 16, marginBottom: 24, fontSize: 13, color: T.muted }}>
              📱 Você receberá uma confirmação no WhatsApp <strong style={{ color: T.text }}>{form.phone}</strong>
            </div>
            <button className="btn btn-primary" onClick={reset}>Fazer novo agendamento</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── CLIENT AREA ─────────────────────────────────────────────────────────────

function ClientArea({ appointments, onBook }) {
  const [phone, setPhone] = useState("");
  const [searched, setSearched] = useState(false);
  const [myAppts, setMyAppts] = useState([]);

  const search = () => {
    setMyAppts(appointments.filter(a => a.phone === phone));
    setSearched(true);
  };

  return (
    <div style={{ maxWidth: 520, margin: "0 auto", padding: "40px 20px" }}>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: 2.5, color: T.gold, marginBottom: 10 }}>💈 BarberKing Studio</div>
        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 700 }}>Meus Agendamentos</div>
        <div style={{ color: T.muted, marginTop: 6, fontSize: 13 }}>Consulte seus agendamentos pelo WhatsApp</div>
      </div>

      <div className="card">
        <div className="input-group">
          <label className="input-label">Número do WhatsApp</label>
          <input className="input-field" placeholder="(11) 99999-9999" value={phone} onChange={e => setPhone(e.target.value)} onKeyDown={e => e.key === "Enter" && search()} />
        </div>
        <button className="btn btn-primary btn-full" onClick={search}>Buscar agendamentos</button>
      </div>

      {searched && (
        <div style={{ marginTop: 20 }}>
          {myAppts.length === 0 ? (
            <div className="card empty-state">
              <div className="empty-icon">🔍</div>
              <p>Nenhum agendamento encontrado para este número.</p>
            </div>
          ) : (
            <div>
              <div style={{ fontSize: 12, color: T.muted, marginBottom: 10 }}>
                {myAppts.length} agendamento{myAppts.length > 1 ? "s" : ""} encontrado{myAppts.length > 1 ? "s" : ""}
              </div>
              {myAppts.map(a => (
                <div key={a.id} className="card" style={{ marginBottom: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                    <span className={`badge badge-${a.status}`}>{a.status === "confirmed" ? "✓ Confirmado" : "⏳ Pendente"}</span>
                    <span style={{ fontWeight: 700, color: T.gold }}>{fmt(a.price)}</span>
                  </div>
                  <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, fontWeight: 600, marginBottom: 4 }}>{a.service}</div>
                  <div style={{ color: T.muted, fontSize: 13 }}>
                    ✂️ {a.barber} · 📅 {a.date} · ⏰ {a.time}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ textAlign: "center", marginTop: 24 }}>
        <button className="btn btn-primary btn-full" onClick={onBook}>
          ✂️ Fazer novo agendamento
        </button>
      </div>
    </div>
  );
}

// ─── SIDEBAR ─────────────────────────────────────────────────────────────────

const ADMIN_MENU = [
  { id: "dashboard", icon: "⬛", label: "Dashboard" },
  { id: "appointments", icon: "📅", label: "Agendamentos" },
  { id: "barbers", icon: "✂️", label: "Equipe & Serviços" },
  { id: "financial", icon: "💰", label: "Financeiro" },
  { id: "settings", icon: "⚙️", label: "Configurações" },
];

function Sidebar({ page, setPage }) {
  return (
    <nav className="sidebar">
      <div className="sidebar-logo">
        <div className="logo-mark">✦ BarberKing</div>
        <div className="logo-sub">Admin</div>
      </div>
      <div className="sidebar-nav">
        {ADMIN_MENU.map(item => (
          <button key={item.id} className={`nav-item${page === item.id ? " active" : ""}`} onClick={() => setPage(item.id)}>
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>
      <div className="sidebar-footer">
        <div className="user-pill">
          <div className="user-avatar">AD</div>
          <div>
            <div className="user-name">Admin</div>
            <div className="user-role">Proprietário</div>
          </div>
        </div>
      </div>
    </nav>
  );
}

// ─── APP ROOT ────────────────────────────────────────────────────────────────

const PAGE_TITLES = {
  dashboard: "Dashboard", appointments: "Agendamentos",
  barbers: "Equipe & Serviços", financial: "Financeiro", settings: "Configurações",
};

export default function App() {
  const [view, setView] = useState("admin"); // "admin" | "booking" | "client"
  const [adminPage, setAdminPage] = useState("dashboard");
  const [appointments, setAppointments] = useState(MOCK_APPOINTMENTS);
  const [toast, setToast] = useState(null);

  const onToast = useCallback((msg) => setToast(msg), []);

  // ── CLIENT / BOOKING VIEWS ──
  if (view === "booking") return (
    <>
      <GlobalStyle />
      <div style={{ position: "fixed", top: 16, left: 16, zIndex: 300 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => setView("client")}>← Área do cliente</button>
      </div>
      <BookingPage onToast={onToast} appointments={appointments} setAppointments={setAppointments} />
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </>
  );

  if (view === "client") return (
    <>
      <GlobalStyle />
      <div style={{ minHeight: "100vh", background: T.bg }}>
        <div style={{ background: T.surface, borderBottom: `1px solid ${T.border}`, padding: "0 24px", height: 56, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 18, color: T.gold }}>✦ BarberKing</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setView("booking")}>✂️ Agendar</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setView("admin")}>Área Admin</button>
          </div>
        </div>
        <ClientArea appointments={appointments} onBook={() => setView("booking")} />
      </div>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </>
  );

  // ── ADMIN VIEW ──
  return (
    <>
      <GlobalStyle />
      <div className="app-root">
        <Sidebar page={adminPage} setPage={setAdminPage} />
        <div className="main-content">
          <div className="topbar">
            <span className="topbar-title">{PAGE_TITLES[adminPage]}</span>
            <div className="topbar-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => setView("client")}>👤 Área do cliente</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setView("booking")}>✂️ Novo agendamento</button>
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: `linear-gradient(135deg, ${T.gold}, ${T.goldDim})`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: T.bg, cursor: "pointer" }}>AD</div>
            </div>
          </div>
          <div className="page-body">
            {adminPage === "dashboard" && <AdminDashboard appointments={appointments} />}
            {adminPage === "appointments" && <AdminAppointments appointments={appointments} setAppointments={setAppointments} onToast={onToast} />}
            {adminPage === "barbers" && <AdminBarbers />}
            {adminPage === "financial" && <AdminFinancial />}
            {adminPage === "settings" && <AdminSettings />}
          </div>
        </div>
      </div>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </>
  );
}
