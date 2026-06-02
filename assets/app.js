/* ═══════════════════════════════════════════════════════════════════════════
   KORRTO CRM-ERP · App Logic
   Vanilla JS SPA: navigation, section rendering, Chart.js, toasts, gold path
   ═══════════════════════════════════════════════════════════════════════════ */

'use strict';

const D = window.KORRTO_DATA;

// ─── FORMAT HELPERS ──────────────────────────────────────────────────────────
const fmt = {
  money(v) {
    return new Intl.NumberFormat('ru-RU').format(v) + ' ₽';
  },
  moneyShort(v) {
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(1).replace('.0','') + ' млн ₽';
    if (v >= 1_000) return (v / 1_000).toFixed(0) + ' тыс ₽';
    return fmt.money(v);
  },
  date(s) {
    if (!s) return '—';
    const d = new Date(s);
    return d.toLocaleDateString('ru-RU', { day:'numeric', month:'short', year:'numeric' });
  },
  dateShort(s) {
    if (!s) return '—';
    const d = new Date(s);
    return d.toLocaleDateString('ru-RU', { day:'numeric', month:'short' });
  },
};

// ─── TOAST ────────────────────────────────────────────────────────────────────
function toast(msg, type = 'success', icon = null) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const icons = { success: '✓', error: '✕', info: '!' };
  el.innerHTML = `<span class="toast-icon">${icon || icons[type] || '✓'}</span><span>${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add('exit');
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

// ─── NAVIGATION ──────────────────────────────────────────────────────────────
let activeSection = 'dashboard';

function navigate(id, opts = {}) {
  // Hide all sections
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const section = document.getElementById(`sec-${id}`);
  const navItem = document.querySelector(`[data-nav="${id}"]`);

  if (!section) { console.warn('Section not found:', id); return; }

  section.classList.add('active');
  if (navItem) navItem.classList.add('active');
  activeSection = id;

  // Update topbar breadcrumb
  const breadcrumbs = {
    dashboard:   'Дашборд руководителя',
    funnel:      'Воронка продаж',
    deal:        'Карточка сделки',
    production:  'Производство',
    finance:     'Финансы',
    marketing:   'Маркетинг',
    clients:     'Клиенты',
  };
  document.getElementById('topbar-title').textContent = breadcrumbs[id] || id;

  // Section-specific inits
  if (id === 'dashboard' && !section.dataset.rendered) {
    renderDashboard();
    section.dataset.rendered = '1';
  }
  if (id === 'funnel' && !section.dataset.rendered) {
    renderFunnel();
    section.dataset.rendered = '1';
  }
  if (id === 'deal') {
    renderDeal(opts.dealId || 'd11');
  }
  if (id === 'production' && !section.dataset.rendered) {
    renderProduction();
    section.dataset.rendered = '1';
  }
  if (id === 'finance' && !section.dataset.rendered) {
    renderFinance();
    section.dataset.rendered = '1';
  }
  if (id === 'marketing' && !section.dataset.rendered) {
    renderMarketing();
    section.dataset.rendered = '1';
  }
  if (id === 'clients') {
    renderClients(opts.clientId || 'c01');
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// DATE FILTER COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

const DATE_PRESETS = [
  { id: 'today',   label: 'Сегодня' },
  { id: 'week',    label: 'Эта неделя' },
  { id: 'month',   label: 'Этот месяц' },
  { id: 'quarter', label: 'Этот квартал' },
  { id: 'custom',  label: 'Произвольный период…' },
];

// Per-section active preset state
const filterState = {
  dashboard: 'month', funnel: 'month', deal: 'month',
  production: 'month', finance: 'month', marketing: 'month', clients: 'month',
};

// KPI multipliers per preset (decorative re-calculation)
const PRESET_MULTIPLIERS = {
  today:   { revenue: 0.05, leads: 0.08, deals: 0.10 },
  week:    { revenue: 0.27, leads: 0.30, deals: 0.25 },
  month:   { revenue: 1.00, leads: 1.00, deals: 1.00 },
  quarter: { revenue: 2.85, leads: 2.70, deals: 2.60 },
  custom:  { revenue: 1.00, leads: 1.00, deals: 1.00 },
};

/**
 * Render a reusable date-filter dropdown into `container` el.
 * @param {HTMLElement} container - element to render into
 * @param {string} sectionId - key in filterState
 * @param {function} onApply - called with preset id when selection confirmed
 */
function renderDateFilter(container, sectionId, onApply) {
  const active = filterState[sectionId] || 'month';
  const activeLabel = DATE_PRESETS.find(p => p.id === active)?.label || 'Этот месяц';

  container.innerHTML = `
    <div class="date-filter" id="df-${sectionId}">
      <button class="date-filter-trigger" onclick="toggleDateFilter('${sectionId}', event)">
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4">
          <rect x="2" y="3" width="12" height="12" rx="1.5"/>
          <path d="M5 1v3M11 1v3M2 7h12"/>
        </svg>
        <span class="date-filter-label" id="df-label-${sectionId}">${activeLabel}</span>
        <svg class="date-filter-arrow" viewBox="0 0 8 8" fill="currentColor">
          <path d="M4 5.5L1 2.5h6L4 5.5z"/>
        </svg>
      </button>
    </div>
  `;
}

function toggleDateFilter(sectionId, e) {
  e.stopPropagation();
  const wrapper = document.getElementById(`df-${sectionId}`);
  const trigger = wrapper.querySelector('.date-filter-trigger');
  const existing = wrapper.querySelector('.date-filter-dropdown');

  // Close any other open dropdowns first
  document.querySelectorAll('.date-filter-dropdown').forEach(d => {
    if (d !== existing) {
      d.remove();
      d.closest('.date-filter')?.querySelector('.date-filter-trigger')?.classList.remove('open');
    }
  });

  if (existing) {
    existing.remove();
    trigger.classList.remove('open');
    return;
  }

  trigger.classList.add('open');
  const active = filterState[sectionId] || 'month';

  const dropdown = document.createElement('div');
  dropdown.className = 'date-filter-dropdown';
  dropdown.innerHTML = DATE_PRESETS.map(p => `
    <div class="date-filter-preset ${p.id === active ? 'active' : ''}"
         onclick="selectDatePreset('${sectionId}', '${p.id}', event)">
      <span>${p.label}</span>
      <span class="check-mark">✓</span>
    </div>
  `).join('') + `
    <div class="date-filter-custom" id="df-custom-${sectionId}" style="${active === 'custom' ? '' : 'display:none'}">
      <div class="date-filter-custom-row">
        <label>От</label>
        <input type="date" id="df-from-${sectionId}" value="2026-06-01"/>
      </div>
      <div class="date-filter-custom-row">
        <label>До</label>
        <input type="date" id="df-to-${sectionId}" value="2026-06-30"/>
      </div>
      <button class="date-filter-apply" onclick="applyCustomDate('${sectionId}', event)">Применить</button>
    </div>
  `;

  wrapper.appendChild(dropdown);

  // Close on outside click
  setTimeout(() => {
    document.addEventListener('click', function closeDF(ev) {
      if (!wrapper.contains(ev.target)) {
        dropdown.remove();
        trigger.classList.remove('open');
        document.removeEventListener('click', closeDF);
      }
    });
  }, 0);
}

function selectDatePreset(sectionId, presetId, e) {
  e.stopPropagation();
  filterState[sectionId] = presetId;

  // If custom — show date inputs, don't close yet
  const customBlock = document.getElementById(`df-custom-${sectionId}`);
  if (presetId === 'custom') {
    if (customBlock) customBlock.style.display = '';
    // Update active highlight
    document.querySelectorAll(`#df-${sectionId} .date-filter-preset`).forEach((el, i) => {
      el.classList.toggle('active', DATE_PRESETS[i].id === 'custom');
    });
    return;
  }
  if (customBlock) customBlock.style.display = 'none';

  const label = DATE_PRESETS.find(p => p.id === presetId)?.label || '';
  _applyDateFilter(sectionId, presetId, label);
}

function applyCustomDate(sectionId, e) {
  e.stopPropagation();
  const from = document.getElementById(`df-from-${sectionId}`)?.value;
  const to   = document.getElementById(`df-to-${sectionId}`)?.value;
  if (!from || !to) { toast('Укажите обе даты', 'error'); return; }
  const label = `${from.split('-').reverse().join('.')} — ${to.split('-').reverse().join('.')}`;
  _applyDateFilter(sectionId, 'custom', label);
}

function _applyDateFilter(sectionId, presetId, label) {
  // Update label in trigger
  const labelEl = document.getElementById(`df-label-${sectionId}`);
  if (labelEl) labelEl.textContent = label;

  // Close dropdown
  const wrapper = document.getElementById(`df-${sectionId}`);
  wrapper?.querySelector('.date-filter-dropdown')?.remove();
  wrapper?.querySelector('.date-filter-trigger')?.classList.remove('open');

  // Show toast
  toast(`Период: ${label}`, 'info', null);

  // Decorative data update per section
  _updateSectionData(sectionId, presetId);
}

function _updateSectionData(sectionId, presetId) {
  const m = PRESET_MULTIPLIERS[presetId] || PRESET_MULTIPLIERS.month;
  const fmt_m = v => new Intl.NumberFormat('ru-RU').format(Math.round(v)) + ' ₽';
  const fmt_short = v => {
    if (v >= 1_000_000) return (v/1_000_000).toFixed(1).replace('.0','') + ' млн ₽';
    if (v >= 1_000)     return (v/1_000).toFixed(0) + ' тыс ₽';
    return fmt_m(v);
  };

  if (sectionId === 'dashboard') {
    const kpiGrid = document.getElementById('dash-kpi');
    if (!kpiGrid) return;
    const rev = Math.round(1_690_000 * m.revenue);
    const exp = Math.round(1_275_000 * m.revenue);
    const leads = Math.max(1, Math.round(8 * m.leads));
    const debit = Math.round(1_690_000 * m.revenue);
    const tiles = kpiGrid.querySelectorAll('.kpi-tile');
    if (tiles[0]) tiles[0].querySelector('.kpi-value').textContent = fmt_short(rev);
    if (tiles[1]) tiles[1].querySelector('.kpi-value').textContent = fmt_short(exp);
    if (tiles[2]) tiles[2].querySelector('.kpi-value').textContent = String(leads);
    if (tiles[5]) tiles[5].querySelector('.kpi-value').textContent = fmt_short(debit);
  }

  if (sectionId === 'finance') {
    const tiles = document.querySelectorAll('#fin-kpi .kpi-tile');
    if (!tiles.length) return;
    const rec = Math.round(415_000 * m.revenue);
    const exp = Math.round(1_275_000 * m.revenue);
    const late = Math.round(415_000 * m.revenue);
    const debt = Math.round(1_690_000 * m.revenue);
    if (tiles[0]) tiles[0].querySelector('.kpi-value').textContent = fmt_short(rec);
    if (tiles[1]) tiles[1].querySelector('.kpi-value').textContent = fmt_short(exp);
    if (tiles[2]) tiles[2].querySelector('.kpi-value').textContent = fmt_short(late);
    if (tiles[3]) tiles[3].querySelector('.kpi-value').textContent = fmt_short(debt);
  }

  if (sectionId === 'funnel') {
    const stat = document.querySelector('#funnel-stats .funnel-stat:nth-child(1) .funnel-stat-val');
    if (stat) stat.textContent = String(Math.max(1, Math.round(12 * m.deals)));
  }

  if (sectionId === 'production') {
    const tiles = document.querySelectorAll('#prod-kpi .kpi-tile');
    if (!tiles.length) return;
    if (tiles[2]) tiles[2].querySelector('.kpi-value').textContent = String(Math.max(1, Math.round(220 * m.deals)));
  }

  if (sectionId === 'marketing') {
    // Re-filter table rows by toggling opacity as decorative effect
    const rows = document.querySelectorAll('#mkt-table tbody tr');
    rows.forEach((row, i) => {
      row.style.opacity = (presetId === 'today' && i > 2) ? '0.35' :
                          (presetId === 'week'  && i > 3) ? '0.45' : '1';
    });
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 1 — DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════

function renderDashboard() {
  // ─ Date filter
  const dfWrap = document.getElementById('df-wrap-dashboard');
  if (dfWrap) renderDateFilter(dfWrap, 'dashboard', () => {});

  // ─ KPI tiles
  const kpiData = [
    { label:'Выручка за июнь', value:'1 690 000 ₽', delta:'+12%', trend:'up', cls:'' },
    { label:'Ожидаемые оплаты', value:'1 275 000 ₽', delta:'+8%', trend:'up', cls:'' },
    { label:'Новые заявки', value:'8', delta:'+3 за неделю', trend:'up', cls:'' },
    { label:'Конверсия в оплату', value:'41%', delta:'-5%', trend:'down', cls:'danger' },
    { label:'Заказов в производстве', value:'3', delta:'2 в срок, 1 риск', trend:'', cls:'' },
    { label:'Дебиторка', value:'1 690 000 ₽', delta:'↑ 215 000 ₽', trend:'down', cls:'danger' },
  ];

  const kpiGrid = document.getElementById('dash-kpi');
  kpiGrid.innerHTML = kpiData.map(k => `
    <div class="kpi-tile ${k.cls}">
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value big">${k.value}</div>
      ${k.trend ? `<div class="kpi-delta ${k.trend}">${k.delta}</div>` : `<div style="margin-top:4px;font-size:11px;color:var(--mute)">${k.delta}</div>`}
    </div>
  `).join('');

  // ─ Charts
  setTimeout(() => {
    renderRevenueChart();
    renderFunnelChart();
    renderSourceChart();
  }, 80);

  // ─ Risk table
  const riskOrders = [
    { client:'Dodo Pizza', product:'Именные кители Spring 2026', deadline:'10.06.26', risk:'Риск просрочки 2 дня', issue:'Поставщик ткани задержал', cls:'danger' },
    { client:'White Rabbit Family', product:'SS26 комплекты зал+кухня', deadline:'15.06.26', risk:'Финальная оплата не получена', issue:'Отгрузка заблокирована', cls:'danger' },
    { client:'Тануки', product:'Осенний тираж 2026', deadline:'20.07.26', risk:'Нет макета вышивки', issue:'Производство не запущено', cls:'amber' },
  ];

  document.getElementById('dash-risk-table').innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Клиент</th><th>Изделие</th><th>Срок</th><th>Проблема</th><th>Статус</th>
        </tr>
      </thead>
      <tbody>
        ${riskOrders.map(r => `
          <tr class="risk-row" onclick="navigate('deal')">
            <td><strong>${r.client}</strong></td>
            <td>${r.product}</td>
            <td>${r.deadline}</td>
            <td><span class="risk-badge"><span class="status-dot ${r.cls}"></span>${r.risk}</span></td>
            <td><span class="badge ${r.cls === 'danger' ? 'red' : 'amber'}">${r.issue}</span></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderRevenueChart() {
  const ctx = document.getElementById('chart-revenue');
  if (!ctx || ctx._chartInst) return;
  const months = D.finances.monthly.map(m => m.month.split(' ')[0]);
  const revenues = D.finances.monthly.map(m => m.revenue / 1000);
  ctx._chartInst = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: months,
      datasets: [{
        label: 'Выручка, тыс ₽',
        data: revenues,
        backgroundColor: revenues.map((v,i) => i === revenues.length-1 ? 'rgba(200,16,46,0.2)' : 'rgba(27,26,23,0.12)'),
        borderColor: revenues.map((v,i) => i === revenues.length-1 ? 'rgb(200,16,46)' : 'rgb(27,26,23)'),
        borderWidth: 1.5,
        borderRadius: 2,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: {
        callbacks: { label: ctx => fmt.money(ctx.raw * 1000) }
      }},
      scales: {
        x: { grid: { display: false }, ticks: { font: { family: 'Manrope', size: 10 }, color: '#807A6E' } },
        y: { grid: { color: '#E5DFD3', lineWidth: 0.5 }, ticks: {
          font: { family: 'Manrope', size: 10 }, color: '#807A6E',
          callback: v => v >= 1000 ? (v/1000)+'млн' : v
        }}
      }
    }
  });
}

function renderFunnelChart() {
  const ctx = document.getElementById('chart-funnel');
  if (!ctx || ctx._chartInst) return;
  ctx._chartInst = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['Заявки', 'Квалиф.', 'КП', 'Переговоры', 'Оплата'],
      datasets: [{
        data: [208, 94, 61, 28, 18],
        backgroundColor: [
          'rgba(27,26,23,0.08)',
          'rgba(27,26,23,0.13)',
          'rgba(27,26,23,0.18)',
          'rgba(200,16,46,0.15)',
          'rgba(45,106,79,0.25)',
        ],
        borderColor: ['#D8D1C4','#D8D1C4','#D8D1C4','rgba(200,16,46,0.5)','rgba(45,106,79,0.5)'],
        borderWidth: 1,
        borderRadius: 2,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: '#E5DFD3', lineWidth: 0.5 }, ticks: { font: { family: 'Manrope', size: 10 }, color: '#807A6E' } },
        y: { grid: { display: false }, ticks: { font: { family: 'Manrope', size: 10 }, color: '#3A3833' } }
      }
    }
  });
}

function renderSourceChart() {
  const ctx = document.getElementById('chart-source');
  if (!ctx || ctx._chartInst) return;
  ctx._chartInst = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Сарафан', 'Повторные', 'SEO', 'Директ', 'Выставки'],
      datasets: [{
        data: [28, 37, 16, 12, 7],
        backgroundColor: ['#2D6A4F','#1B1A17','#C8102E','#C97D1E','#807A6E'],
        borderColor: '#FBF9F4',
        borderWidth: 3,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      cutout: '64%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { font: { family:'Manrope', size:9 }, color:'#807A6E', boxWidth: 8, padding: 8 }
        },
        tooltip: {
          callbacks: { label: ctx => `${ctx.label}: ${ctx.raw}%` }
        }
      }
    }
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 2 — ВОРОНКА
// ═══════════════════════════════════════════════════════════════════════════

function renderFunnel() {
  const dfWrap = document.getElementById('df-wrap-funnel');
  if (dfWrap) renderDateFilter(dfWrap, 'funnel', () => {});

  const stages = [
    { id:'new', name:'Новая заявка' },
    { id:'qualification', name:'Квалификация' },
    { id:'brief', name:'Сбор ТЗ' },
    { id:'proposal', name:'КП отправлено' },
    { id:'negotiation', name:'Согласование' },
    { id:'awaiting_advance', name:'Ожидаем аванс' },
    { id:'won', name:'Выиграно' },
  ];

  const totalAmount = D.deals.reduce((s,d) => s + d.amount, 0);
  const stagesMap = {};
  stages.forEach(s => stagesMap[s.id] = D.deals.filter(d => d.stage === s.id));

  document.getElementById('funnel-stats').innerHTML = `
    <div class="funnel-stat">
      <div class="funnel-stat-val">${D.deals.length}</div>
      <div class="funnel-stat-lbl">Всего сделок</div>
    </div>
    <div class="funnel-stat">
      <div class="funnel-stat-val">${fmt.moneyShort(totalAmount)}</div>
      <div class="funnel-stat-lbl">Общий объём</div>
    </div>
    <div class="funnel-stat">
      <div class="funnel-stat-val">${stagesMap['won'].length}</div>
      <div class="funnel-stat-lbl">Выиграно</div>
    </div>
    <div class="funnel-stat">
      <div class="funnel-stat-val">41%</div>
      <div class="funnel-stat-lbl">Конверсия</div>
    </div>
    <div class="funnel-stat">
      <div class="funnel-stat-val">18 дн.</div>
      <div class="funnel-stat-lbl">Средний цикл</div>
    </div>
  `;

  document.getElementById('funnel-board').innerHTML = stages.map(stage => {
    const deals = stagesMap[stage.id] || [];
    return `
      <div class="kanban-col">
        <div class="kanban-col-header">
          <span class="kanban-col-name">${stage.name}</span>
          <span class="kanban-col-count">${deals.length}</span>
        </div>
        ${deals.map(d => dealCardHTML(d)).join('')}
      </div>
    `;
  }).join('');
}

function dealCardHTML(d) {
  const isWon = d.stage === 'won';
  const isRisk = d.productionRisk;
  const cls = isWon ? 'won' : (isRisk ? 'risk' : '');
  const warning = d.proposalDays ? `<div class="deal-warning">КП без ответа ${d.proposalDays} дн.</div>` :
    (isRisk ? `<div class="deal-warning danger">Риск просрочки</div>` : '');
  return `
    <div class="deal-card ${cls}" style="color:${d.color}" onclick="navigate('deal',{dealId:'${d.id}'})">
      <div class="deal-client">${d.client}</div>
      <div class="deal-title">${d.title}</div>
      ${warning}
      <div class="deal-footer">
        <div class="deal-amount">${fmt.moneyShort(d.amount)}</div>
        <div class="deal-manager-avatar" title="${d.manager}">${d.managerInitials}</div>
      </div>
    </div>
  `;
}

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 3 — КАРТОЧКА СДЕЛКИ (White Rabbit — golden path)
// ═══════════════════════════════════════════════════════════════════════════

function renderDeal(dealId) {
  const deal = D.deals.find(d => d.id === dealId) || D.deals.find(d => d.id === 'd11');
  const client = D.clients.find(c => c.id === deal.clientId);
  const production = D.production.find(p => p.dealId === deal.id);
  const container = document.getElementById('sec-deal');

  const stageSteps = ['new','qualification','brief','proposal','negotiation','awaiting_advance','won'];
  const stageLabels = {
    new: 'Заявка',
    qualification: 'Квалиф.',
    brief: 'ТЗ',
    proposal: 'КП',
    negotiation: 'Согласование',
    awaiting_advance: 'Аванс',
    won: 'Производство',
  };

  // Extended process stepper for won deals
  const processSteps = [
    { id:'lead', label:'Заявка', done: true },
    { id:'brief', label:'ТЗ', done: true },
    { id:'calc', label:'Расчёт', done: true },
    { id:'proposal', label:'КП', done: true },
    { id:'advance', label:'Аванс', done: deal.id === 'd11' },
    { id:'production', label:'Производство', done: false, active: deal.stage === 'won' },
    { id:'shipping', label:'Отгрузка', done: false },
    { id:'payment', label:'Оплата', done: false },
  ];

  const stepperHTML = processSteps.map(step => `
    <div class="step ${step.done ? 'done' : ''} ${step.active ? 'active' : ''}">
      <div class="step-dot">
        ${step.done ? '<span class="step-check">✓</span>' :
          (step.active ? '<span class="step-active-dot"></span>' : '')}
      </div>
      <div class="step-label">${step.label}</div>
    </div>
  `).join('');

  // TZ block
  const tzHTML = `
    <div class="block-card">
      <div class="block-card-header">
        <span class="block-card-title">Техническое задание</span>
        <span class="badge green">Согласовано</span>
      </div>
      <div class="block-card-body">
        <div class="spec-row"><div class="spec-label">Количество комплектов</div><div class="spec-value">40 шт.</div></div>
        <div class="spec-row"><div class="spec-label">Тип изделия</div><div class="spec-value">Пошив под бренд, 2 вида (зал / кухня)</div></div>
        <div class="spec-row"><div class="spec-label">Ткань зала</div><div class="spec-value">Костюмная ткань Loro Piana (поставка клиента)</div></div>
        <div class="spec-row"><div class="spec-label">Ткань кухни</div><div class="spec-value">Рипстоп 65% полиэстер, белый, 240 г/м²</div></div>
        <div class="spec-row"><div class="spec-label">Логотип</div><div class="spec-value">Вышивка, подгрудная область, 45×12 мм</div></div>
        <div class="spec-row"><div class="spec-label">Цвет</div><div class="spec-value">Сливочный белый (зал) / Белый (кухня)</div></div>
        <div class="spec-row"><div class="spec-label">Размеры</div><div class="spec-value">XS—3XL, разбивка по сотруднику</div></div>
        <div class="spec-row"><div class="spec-label">Срок исполнения</div><div class="spec-value">15 июня 2026</div></div>
      </div>
    </div>
  `;

  // Proposals block
  const kpHTML = `
    <div class="block-card">
      <div class="block-card-header">
        <span class="block-card-title">Коммерческие предложения</span>
        <button class="btn btn-ghost" style="font-size:11px">+ КП v3</button>
      </div>
      <div class="block-card-body" style="padding:0">
        <table class="data-table">
          <thead><tr><th>Версия</th><th>Дата</th><th>Сумма</th><th>Статус</th></tr></thead>
          <tbody>
            <tr>
              <td><strong>КП v1</strong></td>
              <td>22.04.2026</td>
              <td><span class="font-display" style="font-size:14px">890 000 ₽</span></td>
              <td><span class="badge red">Отклонено (цена)</span></td>
            </tr>
            <tr>
              <td><strong>КП v2</strong></td>
              <td>28.04.2026</td>
              <td><span class="font-display" style="font-size:14px">830 000 ₽</span></td>
              <td><span class="badge green">Принято</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  // Payments
  const payHTML = `
    <div class="block-card">
      <div class="block-card-header">
        <span class="block-card-title">Оплаты</span>
        ${deal.id === 'd11' ? '<span class="badge amber">Ожидаем 50%</span>' : '<span class="badge green">Оплачено полностью</span>'}
      </div>
      <div class="block-card-body">
        <div class="payment-row">
          <span class="payment-label">Сумма договора</span>
          <span class="payment-value">${fmt.money(deal.amount)}</span>
        </div>
        <div class="payment-bar"><div class="payment-fill" style="width:${deal.id === 'd11' ? 50 : 100}%"></div></div>
        <div class="payment-row">
          <span class="payment-label">Аванс 50% получен</span>
          <span class="payment-value green">${fmt.money(deal.amount * 0.5)}</span>
        </div>
        <div class="payment-row">
          <span class="payment-label">Остаток к оплате</span>
          <span class="payment-value ${deal.id === 'd11' ? 'amber' : 'green'}">${deal.id === 'd11' ? fmt.money(deal.amount * 0.5) : '0 ₽'}</span>
        </div>
        ${deal.id === 'd11' ? `
          <div class="divider"></div>
          <div class="blocked-banner" style="margin:0;background:var(--red-pale);border:1px solid rgba(200,16,46,0.2)">
            <span class="bb-icon">⚠</span>
            <div class="bb-text">Отгрузка заблокирована <span>— ожидаем финальную оплату</span></div>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  // Communications
  const commHTML = `
    <div class="block-card">
      <div class="block-card-header">
        <span class="block-card-title">Коммуникации</span>
        <button class="btn btn-ghost" style="font-size:11px">+ Заметка</button>
      </div>
      <div class="block-card-body">
        <div class="comm-feed">
          <div class="comm-item">
            <div class="comm-avatar">ЕС</div>
            <div class="comm-content">
              <div class="comm-header">
                <span class="comm-author">Е. Смирнова</span>
                <span class="comm-time">02.06.26, 11:30</span>
                <span class="comm-type">Звонок</span>
              </div>
              <div class="comm-text">Подтвердили дату отгрузки 15.06. Клиент готов оплатить остаток после получения инвойса. Выставить счёт сегодня.</div>
            </div>
          </div>
          <div class="comm-item">
            <div class="comm-avatar client">МС</div>
            <div class="comm-content">
              <div class="comm-header">
                <span class="comm-author">М. Субботин (клиент)</span>
                <span class="comm-time">30.05.26, 17:00</span>
                <span class="comm-type">Email</span>
              </div>
              <div class="comm-text">Хотели бы скорректировать 5 размеров в партии зала. Прислали таблицу замен. Прошу уточнить, успевает ли производство внести правки.</div>
            </div>
          </div>
          <div class="comm-item">
            <div class="comm-avatar">ЕС</div>
            <div class="comm-content">
              <div class="comm-header">
                <span class="comm-author">Е. Смирнова</span>
                <span class="comm-time">28.05.26, 10:15</span>
                <span class="comm-type">Встреча</span>
              </div>
              <div class="comm-text">Проведена встреча с Субботиным. Согласовали финальный макет вышивки. Запустили в производство.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  // Tasks sidebar
  const tasksHTML = `
    <div class="block-card">
      <div class="block-card-header">
        <span class="block-card-title">Задачи</span>
        <button class="btn btn-ghost" onclick="toast('Задача добавлена','success')" style="font-size:11px">+ Задача</button>
      </div>
      <div class="block-card-body" style="padding:12px 16px">
        <div class="task-item">
          <div class="task-checkbox"></div>
          <div class="task-text">Выставить финальный счёт</div>
          <div class="task-due overdue">02.06</div>
        </div>
        <div class="task-item">
          <div class="task-checkbox"></div>
          <div class="task-text">Подтвердить размерную сетку у клиента</div>
          <div class="task-due overdue">01.06</div>
        </div>
        <div class="task-item">
          <div class="task-checkbox"></div>
          <div class="task-text">Проконтролировать вышивку ОТК</div>
          <div class="task-due">08.06</div>
        </div>
      </div>
    </div>
  `;

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
      <div class="back-btn" onclick="navigate('funnel')" style="margin-bottom:0">← Воронка продаж</div>
      <div id="df-wrap-deal"></div>
    </div>

    <div class="deal-detail-header">
      <div class="deal-detail-main">
        <div class="deal-detail-title">${deal.title}</div>
        <div class="deal-detail-client">
          <span style="width:8px;height:8px;border-radius:50%;background:${deal.color};display:inline-block"></span>
          ${deal.client}
          ${client ? `· Клиент с ${fmt.dateShort('2025-01-01')}` : ''}
        </div>
        <div class="deal-detail-meta">
          <span class="badge green">Выиграно</span>
          <span class="meta-item"><span class="meta-label">Ответственный:</span> ${deal.manager}</span>
          <span class="meta-item"><span class="meta-label">Источник:</span> ${deal.source}</span>
          <span class="meta-item"><span class="meta-label">Вероятность:</span> ${deal.probability}%</span>
        </div>
      </div>
      <div class="deal-actions">
        <div class="deal-amount-hero">
          ${fmt.money(deal.amount).replace(' ₽','')}<span class="currency"> ₽</span>
        </div>
        <div class="flex gap-8">
          <button class="btn btn-secondary" onclick="toast('КП v3 формируется… Отчёт будет в PDF','info','📄')">
            Сформировать КП
          </button>
          <button class="btn btn-primary" onclick="onLaunchProduction()">
            Запустить производство
          </button>
        </div>
      </div>
    </div>

    <div class="stepper">${stepperHTML}</div>

    <div class="deal-content-grid">
      <div class="deal-left">
        ${tzHTML}
        ${kpHTML}
        ${commHTML}
      </div>
      <div class="deal-right">
        ${payHTML}
        ${tasksHTML}
      </div>
    </div>
  `;

  // ─ Date filter for deal (rendered after innerHTML)
  const dfDeal = document.getElementById('df-wrap-deal');
  if (dfDeal) renderDateFilter(dfDeal, 'deal', () => {});
}

function onLaunchProduction() {
  toast('Производственный заказ создан. White Rabbit Family → этап «Пошив»','success','🏭');
  setTimeout(() => toast('Е. Смирнова уведомлена. Задача в ОТК — 08.06.2026','info'), 1200);
  setTimeout(() => navigate('production'), 2400);
}

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 4 — ПРОИЗВОДСТВО
// ═══════════════════════════════════════════════════════════════════════════

function renderProduction() {
  const dfWrap = document.getElementById('df-wrap-production');
  if (dfWrap) renderDateFilter(dfWrap, 'production', () => {});

  const prodKpiEl = document.getElementById('prod-kpi');
  prodKpiEl.innerHTML = `
    <div class="kpi-tile">
      <div class="kpi-label">В производстве</div>
      <div class="kpi-value">3</div>
      <div style="font-size:11px;color:var(--mute);margin-top:4px">заказа</div>
    </div>
    <div class="kpi-tile danger">
      <div class="kpi-label">Блокеров</div>
      <div class="kpi-value" style="color:var(--red)">2</div>
      <div style="font-size:11px;color:var(--red);margin-top:4px">требуют внимания</div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-label">Изделий в работе</div>
      <div class="kpi-value">220</div>
      <div style="font-size:11px;color:var(--mute);margin-top:4px">штук</div>
    </div>
    <div class="kpi-tile success">
      <div class="kpi-label">Завершено в мае</div>
      <div class="kpi-value" style="color:var(--green)">4</div>
      <div style="font-size:11px;color:var(--green);margin-top:4px">заказа</div>
    </div>
  `;

  // Kanban production board
  const stageNames = ['Раскрой','Пошив','Вышивка','ОТК','Упаковка','Отгрузка'];

  const boardHTML = stageNames.map(stageName => {
    const cards = [];
    D.production.forEach(order => {
      const stage = order.stages.find(s => s.name === stageName);
      if (!stage) return;
      const cls = stage.status === 'done' ? 'done' :
                  stage.status === 'active' ? 'active' : 'pending';
      const isBlocker = stage.blocker || (stage.status === 'active' && order.blocker && stageName === 'Пошив');
      cards.push({ order, stage, cls, isBlocker });
    });

    const headerCls = cards.some(c => c.cls === 'active') ? 'active' :
                      cards.every(c => c.cls === 'done') ? 'done' : 'pending';

    return `
      <div class="prod-col">
        <div class="prod-col-header ${headerCls}">${stageName}</div>
        ${cards.map(({ order, stage, cls, isBlocker }) => `
          <div class="prod-card ${isBlocker ? 'blocker' : ''}" onclick="navigate('deal',{dealId:'${order.dealId}'})">
            <div class="prod-card-client">${order.client}</div>
            <div class="prod-card-product">${order.product.substring(0, 36)}${order.product.length > 36 ? '…' : ''}</div>
            <div class="prod-card-meta">
              <strong>${order.totalQty} шт.</strong> · срок: ${fmt.dateShort(stage.dueDate || order.deadline)}
              ${stage.responsible ? ` · ${stage.responsible}` : ''}
            </div>
            ${stage.status === 'active' && stage.progress !== undefined ? `
              <div class="capacity-bar" style="margin-top:6px">
                <div class="capacity-fill ${stage.progress > 70 ? 'low' : 'mid'}" style="width:${stage.progress}%"></div>
              </div>
              <div style="font-size:10px;color:var(--mute);margin-top:2px">${stage.progress}% выполнено</div>
            ` : ''}
            ${isBlocker ? `<div class="prod-blocker-msg">⚠ ${order.blocker}</div>` : ''}
          </div>
        `).join('')}
        ${cards.length === 0 ? `<div style="padding:10px;font-size:11px;color:var(--mute);text-align:center">—</div>` : ''}
      </div>
    `;
  }).join('');

  document.getElementById('prod-board').innerHTML = boardHTML;

  // Capacity
  document.getElementById('prod-capacity').innerHTML = `
    <div class="section-header mb-16">
      <span class="section-title">Загрузка цеха</span>
    </div>
    <div class="capacity-grid">
      ${[
        { name:'Линия раскроя', pct: 35, cls:'low' },
        { name:'Пошивочный цех', pct: 78, cls:'mid' },
        { name:'Вышивальный цех', pct: 65, cls:'mid' },
        { name:'Отдел ОТК', pct: 40, cls:'low' },
        { name:'Упаковка', pct: 20, cls:'low' },
        { name:'Склад готовой продукции', pct: 55, cls:'low' },
      ].map(c => `
        <div class="capacity-item">
          <div class="capacity-name">${c.name}</div>
          <div class="capacity-bar">
            <div class="capacity-fill ${c.cls}" style="width:${c.pct}%"></div>
          </div>
          <div class="capacity-pct">${c.pct}% загружено</div>
        </div>
      `).join('')}
    </div>
  `;
}

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 5 — ФИНАНСЫ
// ═══════════════════════════════════════════════════════════════════════════

function renderFinance() {
  const dfWrap = document.getElementById('df-wrap-finance');
  if (dfWrap) renderDateFilter(dfWrap, 'finance', () => {});

  const finKpi = document.getElementById('fin-kpi');
  finKpi.innerHTML = `
    <div class="kpi-tile success">
      <div class="kpi-label">Получено в июне</div>
      <div class="kpi-value big" style="color:var(--green)">415 000 ₽</div>
      <div class="kpi-delta down">-82% к маю</div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-label">Ожидается в июне</div>
      <div class="kpi-value big">1 275 000 ₽</div>
      <div style="font-size:11px;color:var(--mute);margin-top:4px">2-3 сделки</div>
    </div>
    <div class="kpi-tile danger">
      <div class="kpi-label">Просрочено</div>
      <div class="kpi-value big" style="color:var(--red)">415 000 ₽</div>
      <div style="font-size:11px;color:var(--red);margin-top:4px">White Rabbit Family</div>
    </div>
    <div class="kpi-tile danger">
      <div class="kpi-label">Дебиторка</div>
      <div class="kpi-value big" style="color:var(--red)">1 690 000 ₽</div>
      <div class="kpi-delta down">+215 000 ₽</div>
    </div>
  `;

  document.getElementById('fin-blocked').innerHTML = `
    <div class="blocked-banner">
      <span class="bb-icon">⚠</span>
      <div class="bb-text">
        White Rabbit Family — готов к отгрузке
        <span> · ожидаем финальную оплату 415 000 ₽ · срок: 15.06.2026</span>
      </div>
      <div class="bb-action">
        <button class="btn btn-primary" onclick="toast('Напоминание отправлено клиенту','success','📨')">
          Напомнить
        </button>
      </div>
    </div>
  `;

  document.getElementById('fin-table').innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Клиент</th><th>Изделие</th><th>Сумма</th><th>Аванс</th><th>Остаток</th><th>Статус</th><th>Срок</th><th></th>
        </tr>
      </thead>
      <tbody>
        ${D.finances.orders.map(o => `
          <tr onclick="navigate('deal')">
            <td><strong>${o.client}</strong></td>
            <td>${o.product}</td>
            <td><span class="font-display" style="font-size:14px">${fmt.money(o.total)}</span></td>
            <td>
              ${o.advance > 0
                ? `<span class="badge green">${fmt.money(o.advance)}</span>`
                : `<span class="badge paper">—</span>`}
            </td>
            <td>
              ${o.balance > 0
                ? `<span class="font-display" style="font-size:13px;color:${o.blocked ? 'var(--red)' : 'var(--amber)'}">${fmt.money(o.balance)}</span>`
                : `<span style="color:var(--green);font-weight:600">✓</span>`}
            </td>
            <td>
              ${o.paymentStatus === 'full'
                ? '<span class="badge green">Оплачено</span>'
                : o.paymentStatus === 'partial'
                  ? '<span class="badge amber">Частично</span>'
                  : '<span class="badge paper">Ожидаем</span>'}
              ${o.blocked ? '<span class="badge red" style="margin-left:4px">Блок</span>' : ''}
            </td>
            <td>${o.paymentDue ? fmt.dateShort(o.paymentDue) : '—'}</td>
            <td>
              ${o.blocked
                ? `<button class="btn btn-primary" style="padding:5px 10px;font-size:10.5px" onclick="event.stopPropagation();toast('Напоминание отправлено','success','📨')">Напомнить</button>`
                : o.note ? `<span style="font-size:10px;color:var(--mute)">${o.note}</span>` : ''}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  setTimeout(() => renderFinanceChart(), 80);
}

function renderFinanceChart() {
  const ctx = document.getElementById('chart-finance');
  if (!ctx || ctx._chartInst) return;
  const months = D.finances.monthly.map(m => m.month.split(' ')[0]);
  const received = D.finances.monthly.map(m => m.received / 1000);
  const pending  = D.finances.monthly.map(m => m.pending / 1000);

  ctx._chartInst = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: months,
      datasets: [
        {
          label: 'Получено',
          data: received,
          backgroundColor: 'rgba(45,106,79,0.3)',
          borderColor: '#2D6A4F',
          borderWidth: 1.5,
          borderRadius: 2,
          stack: 'stack',
        },
        {
          label: 'Ожидается',
          data: pending,
          backgroundColor: 'rgba(201,125,30,0.25)',
          borderColor: '#C97D1E',
          borderWidth: 1.5,
          borderRadius: 2,
          stack: 'stack',
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { font: { family:'Manrope', size:10 }, color:'#807A6E', boxWidth: 10, padding: 12 }
        },
        tooltip: {
          callbacks: { label: ctx => `${ctx.dataset.label}: ${fmt.money(ctx.raw * 1000)}` }
        }
      },
      scales: {
        x: { grid: { display: false }, stacked: true, ticks: { font: { family:'Manrope', size:10 }, color:'#807A6E' } },
        y: { grid: { color:'#E5DFD3', lineWidth: 0.5 }, stacked: true, ticks: { font: { family:'Manrope', size:10 }, color:'#807A6E', callback: v => (v/1000)+'млн' } }
      }
    }
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 6 — МАРКЕТИНГ
// ═══════════════════════════════════════════════════════════════════════════

function renderMarketing() {
  const dfWrap = document.getElementById('df-wrap-marketing');
  if (dfWrap) renderDateFilter(dfWrap, 'marketing', () => {});

  const ch = D.marketing.channels;

  document.getElementById('mkt-table').innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Канал</th>
          <th>Лиды</th>
          <th>CPL</th>
          <th>Сделки</th>
          <th>Оплат</th>
          <th>Выручка</th>
          <th>Расход</th>
          <th>ROMI</th>
          <th>Конв. заявка→оплата</th>
          <th>Качество</th>
        </tr>
      </thead>
      <tbody>
        ${ch.map(c => `
          <tr>
            <td>
              <strong>${c.name}</strong>
              ${c.alert ? `<div style="font-size:10px;color:var(--amber);margin-top:2px;font-weight:600">⚠ ${c.alert}</div>` : ''}
            </td>
            <td>
              <span class="font-display" style="font-size:16px">${c.leads}</span>
              <span style="font-size:10px;color:var(--mute);margin-left:2px">${c.trend}</span>
            </td>
            <td>${c.cpl > 0 ? fmt.money(c.cpl) : '<span class="badge green">0 ₽</span>'}</td>
            <td>${c.deals}</td>
            <td>${c.payments}</td>
            <td><span class="font-display" style="font-size:14px">${fmt.moneyShort(c.revenue)}</span></td>
            <td>${c.spend > 0 ? fmt.moneyShort(c.spend) : '<span class="badge green">0 ₽</span>'}</td>
            <td>
              ${c.romi !== null
                ? `<span class="font-display" style="font-size:16px;color:${c.romi > 20 ? 'var(--green)' : c.romi > 10 ? 'var(--amber)' : 'var(--red)'}">${c.romi}x</span>`
                : '<span style="color:var(--green);font-weight:600">∞</span>'}
            </td>
            <td>
              <div style="font-size:12px;font-weight:600;color:${c.convDealToPayment >= 70 ? 'var(--green)' : c.convDealToPayment >= 40 ? 'var(--amber)' : 'var(--red)'}">
                ${c.convDealToPayment.toFixed(1)}%
              </div>
            </td>
            <td>
              <div class="channel-quality">
                <div class="quality-dot ${c.quality}"></div>
                <span class="quality-label ${c.quality}">${c.quality === 'best' ? 'Лучший' : c.quality === 'high' ? 'Хороший' : 'Слабый'}</span>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  setTimeout(() => {
    renderMktLeadsChart();
    renderMktRomiChart();
  }, 80);
}

function renderMktLeadsChart() {
  const ctx = document.getElementById('chart-mkt-leads');
  if (!ctx || ctx._chartInst) return;
  const ch = D.marketing.channels;
  ctx._chartInst = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ch.map(c => c.name.split('/')[0].trim()),
      datasets: [
        {
          label: 'Лиды',
          data: ch.map(c => c.leads),
          backgroundColor: 'rgba(27,26,23,0.1)',
          borderColor: '#26241F',
          borderWidth: 1.5,
          borderRadius: 2,
        },
        {
          label: 'Оплаты',
          data: ch.map(c => c.payments),
          backgroundColor: 'rgba(45,106,79,0.35)',
          borderColor: '#2D6A4F',
          borderWidth: 1.5,
          borderRadius: 2,
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { font: { family:'Manrope', size:10 }, color:'#807A6E', boxWidth:10, padding:10 }
        }
      },
      scales: {
        x: { grid: { display:false }, ticks: { font: { family:'Manrope', size:10 }, color:'#807A6E' } },
        y: { grid: { color:'#E5DFD3', lineWidth:0.5 }, ticks: { font: { family:'Manrope', size:10 }, color:'#807A6E' } }
      }
    }
  });
}

function renderMktRomiChart() {
  const ctx = document.getElementById('chart-mkt-romi');
  if (!ctx || ctx._chartInst) return;
  const paid = D.marketing.channels.filter(c => c.romi !== null);
  ctx._chartInst = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: paid.map(c => c.name.split('/')[0].trim()),
      datasets: [{
        label: 'ROMI (x)',
        data: paid.map(c => c.romi),
        backgroundColor: paid.map(c =>
          c.romi > 20 ? 'rgba(45,106,79,0.35)' :
          c.romi > 10 ? 'rgba(201,125,30,0.35)' :
          'rgba(200,16,46,0.25)'
        ),
        borderColor: paid.map(c =>
          c.romi > 20 ? '#2D6A4F' : c.romi > 10 ? '#C97D1E' : '#C8102E'
        ),
        borderWidth: 1.5,
        borderRadius: 2,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display:false } },
      scales: {
        x: { grid:{ display:false }, ticks: { font:{family:'Manrope',size:10}, color:'#807A6E' } },
        y: { grid:{ color:'#E5DFD3', lineWidth:0.5 }, ticks: { font:{family:'Manrope',size:10}, color:'#807A6E' } }
      }
    }
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 7 — КЛИЕНТЫ
// ═══════════════════════════════════════════════════════════════════════════

let activeClientId = 'c01';

function renderClients(clientId) {
  activeClientId = clientId || 'c01';

  const dfWrap = document.getElementById('df-wrap-clients');
  if (dfWrap) renderDateFilter(dfWrap, 'clients', () => {});

  const listEl   = document.getElementById('client-list');
  const detailEl = document.getElementById('client-detail');

  listEl.innerHTML = D.clients.map(c => `
    <div class="client-list-item ${c.id === activeClientId ? 'active' : ''}"
         onclick="selectClient('${c.id}')">
      <div class="client-logo-badge" style="background:${c.color}">${c.logo}</div>
      <div class="client-list-info">
        <div class="cli-name">${c.name}</div>
        <div class="cli-seg">${c.segment}</div>
      </div>
      <div class="client-list-ltv">
        ${c.ltv > 0 ? fmt.moneyShort(c.ltv) : '<span style="color:var(--mute);font-size:10px">лид</span>'}
      </div>
    </div>
  `).join('');

  renderClientDetail(activeClientId);
}

function selectClient(id) {
  activeClientId = id;
  document.querySelectorAll('.client-list-item').forEach(el => el.classList.remove('active'));
  document.querySelector(`.client-list-item[onclick*="${id}"]`)?.classList.add('active');
  renderClientDetail(id);
}

function renderClientDetail(id) {
  const c = D.clients.find(cl => cl.id === id);
  const detailEl = document.getElementById('client-detail');
  if (!c) return;

  const statusBadge = {
    active: '<span class="badge green">Активный</span>',
    new:    '<span class="badge amber">Новый</span>',
    lead:   '<span class="badge paper">Лид</span>',
  };

  const ordersHTML = c.orders.length > 0 ? `
    <div class="block-card">
      <div class="block-card-header">
        <span class="block-card-title">История заказов</span>
        <span style="font-size:11px;color:var(--mute)">${c.orders.length} заказов · LTV ${fmt.money(c.ltv)}</span>
      </div>
      <div class="block-card-body" style="padding:0">
        <table class="data-table">
          <thead>
            <tr><th>Дата</th><th>Изделие</th><th>Кол-во</th><th>Сумма</th><th>Статус</th></tr>
          </thead>
          <tbody>
            ${c.orders.map(o => `
              <tr onclick="navigate('deal')">
                <td>${fmt.dateShort(o.date)}</td>
                <td>${o.product}</td>
                <td>${o.qty} шт.</td>
                <td><span class="font-display" style="font-size:14px">${fmt.money(o.amount)}</span></td>
                <td>
                  ${o.status === 'completed'
                    ? '<span class="badge green">Выполнен</span>'
                    : o.status === 'in_production'
                      ? '<span class="badge amber">В производстве</span>'
                      : '<span class="badge paper">Переговоры</span>'}
                  ${o.productionRisk ? '<span class="badge red" style="margin-left:4px">Риск</span>' : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  ` : `
    <div class="card" style="padding:24px;text-align:center;color:var(--mute);font-size:13px">
      Заказов пока нет — лид на стадии квалификации
    </div>
  `;

  const triggerHTML = c.nextTrigger ? `
    <div class="trigger-block mb-16">
      <span>🔔</span>
      <span>Триггер повторного заказа: <strong>${fmt.date(c.nextTrigger)}</strong> — ${c.triggerNote || 'плановая смена формы'}</span>
    </div>
  ` : '';

  detailEl.innerHTML = `
    <div class="client-detail-header">
      <div class="client-detail-logo" style="background:${c.color}">${c.logo}</div>
      <div style="flex:1">
        <div class="client-detail-name">${c.name}</div>
        <div class="client-detail-sub">
          ${statusBadge[c.status] || ''}
          <span>${c.segment}</span>
          <span>·</span>
          <span>${c.city}</span>
          <span>·</span>
          <span>Клиент с ${c.since}</span>
        </div>
        <div class="client-stats-row">
          <div class="client-stat">
            <div class="client-stat-val font-display">${c.ordersCount}</div>
            <div class="client-stat-lbl">Заказов</div>
          </div>
          <div class="client-stat">
            <div class="client-stat-val font-display">${c.ltv > 0 ? fmt.moneyShort(c.ltv) : '—'}</div>
            <div class="client-stat-lbl">LTV</div>
          </div>
          <div class="client-stat">
            <div class="client-stat-val font-display">${c.ltv > 0 && c.ordersCount > 0 ? fmt.moneyShort(Math.round(c.ltv / c.ordersCount)) : '—'}</div>
            <div class="client-stat-lbl">Ср. чек</div>
          </div>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end">
        <div style="text-align:right">
          <div style="font-size:10px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--mute)">Контакт</div>
          <div style="font-size:13px;font-weight:600;color:var(--ink);margin-top:2px">${c.contact}</div>
          <div style="font-size:11.5px;color:var(--mute);margin-top:1px">${c.phone}</div>
          <div style="font-size:11.5px;color:var(--mute)">${c.email}</div>
        </div>
        <button class="btn btn-primary" onclick="toast('Открываем новую сделку с ${c.name}','success')">
          + Новая сделка
        </button>
      </div>
    </div>
    ${triggerHTML}
    ${ordersHTML}
  `;
}

// ═══════════════════════════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  // Bind nav items
  document.querySelectorAll('.nav-item[data-nav]').forEach(el => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });

  // Dashboard signal clicks (golden path)
  document.addEventListener('click', e => {
    const signal = e.target.closest('.signal-item[data-target]');
    if (signal) {
      const target = signal.dataset.target;
      const opts = signal.dataset.opts ? JSON.parse(signal.dataset.opts) : {};
      navigate(target, opts);
    }
  });

  // Start on dashboard
  navigate('dashboard');
});
