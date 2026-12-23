/* ==========================================================================
   HUB DDPM — Controlador Principal da Interface
   Login & Senha • Painel de Formações • Agenda Inteligente DDPM
   ========================================================================== */
(function (global) {
  'use strict';

  const Hub = global.HubDDPM;
  const { escapeHtml, formatNumber, formatMonthLabel, formatDateBR } = Hub.utils;
  const { AUDIENCE_KEYS, AUDIENCE_META, AXIS_META, GERENCIAS } = Hub.constants;
  const SESSION_KEY = 'hub_ddpm_gte_session_v2';

  const MONTHS_OPTIONS = [
    ['01', 'Janeiro'], ['02', 'Fevereiro'], ['03', 'Março'], ['04', 'Abril'],
    ['05', 'Maio'], ['06', 'Junho'], ['07', 'Julho'], ['08', 'Agosto'],
    ['09', 'Setembro'], ['10', 'Outubro'], ['11', 'Novembro'], ['12', 'Dezembro']
  ];
  const BIMESTERS_OPTIONS = [
    ['1', '1º Bimestre (Jan–Fev)'], ['2', '2º Bimestre (Mar–Abr)'], ['3', '3º Bimestre (Mai–Jun)'],
    ['4', '4º Bimestre (Jul–Ago)'], ['5', '5º Bimestre (Set–Out)'], ['6', '6º Bimestre (Nov–Dez)']
  ];
  const TRIMESTERS_OPTIONS = [
    ['1', '1º Trimestre (Jan–Mar)'], ['2', '2º Trimestre (Abr–Jun)'],
    ['3', '3º Trimestre (Jul–Set)'], ['4', '4º Trimestre (Out–Dez)']
  ];
  const SEMESTERS_OPTIONS = [
    ['1', '1º Semestre (Jan–Jun)'], ['2', '2º Semestre (Jul–Dez)']
  ];

  const todayIso = new Date().toISOString().slice(0, 10);

  const state = {
    records: [],
    attendance: [],
    agendaEvents: [],
    activeModule: 'painel', // painel | agenda
    view: 'consolidado', // consolidado | ddpm_pedagogica | gte_te
    period: {
      type: 'todos',
      year: String(new Date().getFullYear()),
      month: String(new Date().getMonth() + 1).padStart(2, '0'),
      bimester: '1',
      trimester: '1',
      semester: '1',
      startDate: '',
      endDate: ''
    },
    agendaFilter: {
      month: todayIso.slice(0, 7),
      selectedDate: '',
      space: 'todos',
      ddz: 'todas',
      gerencia: 'todas',
      busca: ''
    },
    equipe: 'todas',
    busca: '',
    settings: Hub.store.loadSettings(),
    pendingImport: null,
    pendingAttendance: null,
    deferredInstallPrompt: null,
    session: null
  };

  /* ------------------------- Helpers de UI ------------------------- */
  function $(id) {
    return document.getElementById(id);
  }

  function getHubConfig() {
    return global.HUB_CONFIG || {
      APPS_SCRIPT_URL: '',
      ALLOW_LOCAL_DEMO: true,
      DEFAULT_DDPM_EMAIL: 'ddpm@rede.edu.br',
      SPACES: [],
      DDZS: []
    };
  }

  function getEffectiveServerUrl() {
    return String(state.settings.sheetsUrl || getHubConfig().APPS_SCRIPT_URL || '').trim();
  }

  function getEffectiveToken() {
    if (state.session && state.session.sessionToken) return state.session.sessionToken;
    return String(state.settings.sheetsToken || '').trim();
  }

  function showToast(message, type) {
    const stack = $('toastStack');
    if (!stack) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type ? `toast-${type}` : ''}`;
    toast.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button type="button" aria-label="Fechar aviso" style="font-weight:700;opacity:0.7;">✕</button>
    `;
    toast.querySelector('button').addEventListener('click', () => toast.remove());
    stack.appendChild(toast);
    setTimeout(() => {
      if (toast.isConnected) toast.remove();
    }, 5400);
  }

  function openDialog(id) {
    const dlg = $(id);
    if (!dlg) return;
    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  function closeDialog(id) {
    const dlg = $(id);
    if (!dlg) return;
    if (typeof dlg.close === 'function') {
      dlg.close();
    } else {
      dlg.removeAttribute('open');
    }
  }

  function setSidebarOpen(isOpen) {
    document.body.classList.toggle('sidebar-open', Boolean(isOpen));
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    state.settings = Hub.store.saveSettings({ theme: next });

    const labelText = next === 'dark' ? 'Claro' : 'Escuro';
    [
      ['themeIconSun', 'themeIconMoon', 'themeLabel'],
      ['loginThemeIconSun', 'loginThemeIconMoon', 'loginThemeLabel']
    ].forEach(([sunId, moonId, lblId]) => {
      const sun = $(sunId);
      const moon = $(moonId);
      const lbl = $(lblId);
      if (sun && moon) {
        sun.classList.toggle('hidden', next === 'dark');
        moon.classList.toggle('hidden', next !== 'dark');
      }
      if (lbl) lbl.textContent = labelText;
    });
  }

  function formatPct(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
    return `${Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }

  function mapGerenciaCodeToId(code) {
    const up = String(code || '').toUpperCase().trim();
    if (up === 'GTE' || up === 'GTE_TE') return 'gte';
    if (up === 'DDPM' || up === 'DDPM_DIRECAO' || up === 'CONSOLIDADO') return 'ddpm_direcao';
    return 'gfc';
  }

  function getGerenciaById(id) {
    return (GERENCIAS || []).find((g) => g.id === id) || null;
  }

  function getGerenciaCode(gerId) {
    if (gerId === 'gte') return 'GTE';
    if (gerId === 'ddpm_direcao') return 'DDPM';
    return 'GFC';
  }

  /* ------------------- Sessão & Tela de Login ------------------- */
  function saveSession(session) {
    state.session = session || null;
    try {
      if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const ger = parsed && getGerenciaById(parsed.gerenciaId);
      if (!ger || !ger.enabled) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function updateLoginScreenState() {
    const url = getEffectiveServerUrl();
    const statusEl = $('loginServerStatus');
    if (statusEl) {
      statusEl.textContent = url
        ? '● Servidor Google conectado'
        : '○ Servidor Google não configurado (use ⚙ ou Demo)';
      statusEl.style.color = url ? 'var(--ok-text)' : 'var(--text-muted)';
    }

    const demoBox = $('localDemoBox');
    if (demoBox) {
      demoBox.hidden = getHubConfig().ALLOW_LOCAL_DEMO === false;
    }

    if (state.settings.googleClientEmailHint && $('loginEmail') && !$('loginEmail').value) {
      $('loginEmail').value = state.settings.googleClientEmailHint;
    }
  }

  function setLoginFeedback(msg) {
    const el = $('loginFeedback');
    if (!el) return;
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function applyGerenciaScopeUI() {
    const ger = state.session ? getGerenciaById(state.session.gerenciaId) : null;
    const allowed = ger ? ger.allowedViews : ['consolidado', 'ddpm_pedagogica', 'gte_te'];

    document.querySelectorAll('[data-view-btn]').forEach((btn) => {
      const btnView = btn.getAttribute('data-view-btn');
      btn.classList.toggle('hidden', !allowed.includes(btnView));
    });

    const tabsWrap = document.querySelector('.segmented');
    if (tabsWrap) {
      tabsWrap.classList.toggle('hidden', allowed.length <= 1);
    }

    // Na sidebar, se a gerência só tem 1 visão e estamos no painel, deixa limpo
    const sideViews = $('sidebarViewsGroup');
    if (sideViews) {
      sideViews.classList.toggle('hidden', state.activeModule !== 'painel' || allowed.length <= 1);
    }
  }

  function enterSession(sessionInfo) {
    const ger = getGerenciaById(sessionInfo.gerenciaId);
    if (!ger || !ger.enabled) return;

    saveSession({
      gerenciaId: ger.id,
      gerenciaCode: getGerenciaCode(ger.id),
      mode: sessionInfo.mode || 'local',
      email: sessionInfo.email || '',
      nome: sessionInfo.nome || '',
      sessionToken: sessionInfo.sessionToken || '',
      enteredAt: new Date().toISOString()
    });

    state.view = ger.view;
    state.equipe = 'todas';
    state.activeModule = 'painel';

    $('loginScreen').hidden = true;
    $('appShell').hidden = false;
    setLoginFeedback('');
    const pwd = $('loginPassword');
    if (pwd) pwd.value = '';

    switchModule('painel');
  }

  function lockAndLogout() {
    saveSession(null);
    setSidebarOpen(false);
    $('appShell').hidden = true;
    $('loginScreen').hidden = false;
    state.busca = '';
    const searchInput = $('filterSearch');
    if (searchInput) searchInput.value = '';
    updateLoginScreenState();
    showToast('Sessão encerrada com segurança.', 'ok');
  }

  /* ------------------- Alternância de Módulos ------------------- */
  function switchModule(modName) {
    state.activeModule = modName === 'agenda' ? 'agenda' : 'painel';
    const isAgenda = state.activeModule === 'agenda';

    $('modulePainel').hidden = isAgenda;
    $('moduleAgenda').hidden = !isAgenda;

    $('btnModulePainel').classList.toggle('is-active', !isAgenda);
    $('btnModulePainel').setAttribute('aria-pressed', !isAgenda ? 'true' : 'false');
    $('btnModuleAgenda').classList.toggle('is-active', isAgenda);
    $('btnModuleAgenda').setAttribute('aria-pressed', isAgenda ? 'true' : 'false');

    $('btnTopNew').textContent = isAgenda ? '+ Agendar Sala / Lab' : '+ Nova Formação';
    $('btnPrintReport').hidden = isAgenda;

    applyGerenciaScopeUI();
    setSidebarOpen(false);
    renderAll();
  }

  /* ------------------------- Renderização do Painel ------------------------- */
  function renderViewHeader() {
    const isAgenda = state.activeModule === 'agenda';
    document.documentElement.setAttribute('data-view', isAgenda ? 'consolidado' : state.view);

    // Atualiza logo oficial conforme o contexto ativo (DDPM / GFC / GTE)
    const sideLogo = $('sidebarBrandLogo');
    if (sideLogo) {
      if (isAgenda || state.view === 'consolidado') {
        sideLogo.src = './assets/img/DDPM.png';
        sideLogo.alt = 'Logo DDPM';
      } else if (state.view === 'ddpm_pedagogica') {
        sideLogo.src = './assets/img/GFC.png';
        sideLogo.alt = 'Logo GFC';
      } else {
        sideLogo.src = './assets/img/logo_gte.png';
        sideLogo.alt = 'Logo GTE';
      }
    }

    if (isAgenda) {
      $('pageTitle').textContent = 'Agenda Inteligente DDPM';
      $('pageSubtitle').textContent = 'Agendamento de salas e laboratórios para toda a DDPM com prevenção de conflitos e envio por e-mail / Google Agenda.';
    } else {
      const titles = {
        consolidado: {
          title: 'Direção DDPM — Consolidado',
          sub: 'Soma institucional das formações da GFC (pedagógicas) com a GTE (Tecnologia Educacional).'
        },
        ddpm_pedagogica: {
          title: 'GFC • Formação Pedagógica',
          sub: 'Gerência de Formação Continuada e demais equipes pedagógicas da DDPM (exceto TE/GTE).'
        },
        gte_te: {
          title: 'GTE • Tecnologia Educacional (TE)',
          sub: 'Gerência de Tecnologia Educacional — formações em cultura digital, EFEX, STEAM, robótica e inovação.'
        }
      };
      const meta = titles[state.view] || titles.consolidado;
      $('pageTitle').textContent = meta.title;
      $('pageSubtitle').textContent = meta.sub;
    }

    document.querySelectorAll('[data-view-btn]').forEach((btn) => {
      const isMatch = btn.getAttribute('data-view-btn') === state.view;
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    const periodScope = Hub.store.filterRecords(state.records, { period: state.period });
    $('navCountConsolidado').textContent = String(periodScope.length);
    $('navCountDdpm').textContent = String(periodScope.filter((r) => r.eixo === 'ddpm_pedagogica').length);
    $('navCountGte').textContent = String(periodScope.filter((r) => r.eixo === 'gte_te').length);

    const activeAgendaCount = state.agendaEvents.filter((e) => e.status !== 'cancelado').length;
    $('navCountAgenda').textContent = String(activeAgendaCount);

    const accessBadge = $('accessModeBadge');
    const ger = state.session ? getGerenciaById(state.session.gerenciaId) : null;
    const gerPrefix = ger ? `${ger.sigla} • ` : '';
    const userLabel = state.session && (state.session.nome || state.session.email);

    if (state.session && state.session.mode === 'google') {
      accessBadge.textContent = `${gerPrefix}${userLabel || 'Google Credenciado'}`;
      accessBadge.className = 'badge badge-gte';
    } else if (state.session) {
      accessBadge.textContent = `${gerPrefix}Demo Local`;
      accessBadge.className = 'badge badge-hub';
    } else {
      accessBadge.textContent = 'Modo Local';
      accessBadge.className = 'badge';
    }

    const hasDemo = state.records.some((r) => r.origem === 'demo');
    $('demoBanner').classList.toggle('hidden', !hasDemo || isAgenda);

    const engineName = Hub.store.getStorageEngine() === 'indexeddb' ? 'IndexedDB (Local)' : 'localStorage (Local)';
    $('storageEngineLabel').textContent = `Armazenamento: ${engineName}`;
  }

  function renderPeriodControls() {
    const type = state.period.type;
    $('filterPeriodType').value = type;

    const years = Hub.store.getAvailableYears(state.records);
    if (!years.includes(state.period.year)) state.period.year = years[0];

    const showYear = ['mensal', 'bimestral', 'trimestral', 'semestral', 'anual'].includes(type);
    const showSub = ['mensal', 'bimestral', 'trimestral', 'semestral'].includes(type);
    const showCustom = type === 'personalizado';

    $('filterYearWrap').classList.toggle('hidden', !showYear);
    $('filterSubWrap').classList.toggle('hidden', !showSub);
    $('filterStartWrap').classList.toggle('hidden', !showCustom);
    $('filterEndWrap').classList.toggle('hidden', !showCustom);

    if (showYear) {
      $('filterYear').innerHTML = years.map((y) => `<option value="${escapeHtml(y)}">${escapeHtml(y)}</option>`).join('');
      $('filterYear').value = state.period.year;
    }

    if (showSub) {
      const configMap = {
        mensal: { label: 'Mês', options: MONTHS_OPTIONS, current: state.period.month },
        bimestral: { label: 'Bimestre', options: BIMESTERS_OPTIONS, current: state.period.bimester },
        trimestral: { label: 'Trimestre', options: TRIMESTERS_OPTIONS, current: state.period.trimester },
        semestral: { label: 'Semestre', options: SEMESTERS_OPTIONS, current: state.period.semester }
      };
      const cfg = configMap[type];
      $('filterSubLabel').textContent = cfg.label;
      $('filterSub').innerHTML = cfg.options
        .map(([val, lbl]) => `<option value="${val}">${escapeHtml(lbl)}</option>`)
        .join('');
      $('filterSub').value = cfg.current;
    }

    if (showCustom) {
      $('filterStartDate').value = state.period.startDate || '';
      $('filterEndDate').value = state.period.endDate || '';
    }

    const teamSelect = $('filterTeam');
    const teams = Hub.store.getAvailableTeams(state.records, state.view);
    const currentTeam = state.equipe;
    teamSelect.innerHTML = `<option value="todas">Todas as equipes (${teams.length})</option>` +
      teams.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    teamSelect.value = teams.includes(currentTeam) ? currentTeam : 'todas';
    state.equipe = teamSelect.value;

    const range = Hub.store.getDateRangeForPeriod(state.period);
    $('periodSummaryLabel').textContent = `Recorte: ${range.label}`;
  }

  function renderLgpdBadge() {
    const audit = Hub.lgpd.auditRecordsForPII(state.records);
    const badge = $('lgpdStatusBadge');
    if (audit.compliant) {
      badge.className = 'badge badge-ok';
      badge.textContent = 'LGPD OK • 0 dados pessoais';
    } else {
      badge.className = 'badge badge-danger';
      badge.textContent = `Atenção LGPD • ${audit.issues} alerta(s)`;
    }
    return audit;
  }

  function renderTable(filtered) {
    const tbody = $('formationsTableBody');
    const emptyEl = $('tableEmptyState');

    if (!filtered || filtered.length === 0) {
      tbody.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    tbody.innerHTML = filtered.map((rec) => {
      const isGte = rec.eixo === 'gte_te';
      const badgeClass = isGte ? 'badge-gte' : 'badge-ddpm';
      const axisLabel = isGte ? 'GTE (TE)' : 'GFC Pedag.';

      const chips = AUDIENCE_KEYS
        .filter((k) => Number(rec.publico[k]) > 0)
        .map((k) => `<span class="chip">${escapeHtml(AUDIENCE_META[k].short)}: ${formatNumber(rec.publico[k])}</span>`)
        .join('');

      const originLabel = {
        manual: 'Manual',
        excel_csv: 'Planilha',
        google_sheets: 'Google Sheets',
        word_pdf: 'Word/PDF',
        sqlite_import: 'SQLite',
        demo: 'Exemplo'
      }[rec.origem] || 'Local';

      const freqSub = rec.inscritos > 0
        ? `<div class="cell-sub">${formatNumber(rec.total_participantes)}/${formatNumber(rec.inscritos)} (${formatPct((rec.total_participantes / rec.inscritos) * 100)})</div>`
        : '';

      return `
        <tr>
          <td>
            <div class="cell-title">${escapeHtml(formatDateBR(rec.data))}</div>
            <div class="cell-sub">${escapeHtml(formatMonthLabel(rec.mes_referencia, false))}</div>
          </td>
          <td>
            <span class="badge ${badgeClass}">${axisLabel}</span>
            <div class="cell-sub">${escapeHtml(rec.equipe)}</div>
          </td>
          <td>
            <div class="cell-title">${escapeHtml(rec.titulo)}</div>
            <div class="cell-sub">${formatNumber(rec.carga_horaria)} h • Origem: ${escapeHtml(originLabel)}</div>
          </td>
          <td>${escapeHtml(rec.local)}</td>
          <td>${escapeHtml(rec.formador)}</td>
          <td><div class="audience-chips">${chips || '<span class="chip">—</span>'}</div></td>
          <td class="num-col"><strong>${formatNumber(rec.total_participantes)}</strong>${freqSub}</td>
          <td class="col-actions">
            <div class="row-actions">
              <button type="button" class="btn btn-sm btn-ghost" data-edit-id="${escapeHtml(rec.id)}" title="Editar formação">Editar</button>
              <button type="button" class="btn btn-sm btn-ghost" data-delete-id="${escapeHtml(rec.id)}" title="Excluir formação" style="color:var(--danger-text);">Excluir</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = state.records.find((r) => r.id === btn.getAttribute('data-edit-id'));
        if (rec) openFormationModal(rec);
      });
    });

    tbody.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-delete-id');
        const rec = state.records.find((r) => r.id === id);
        if (!rec) return;
        if (!global.confirm(`Excluir o registro "${rec.titulo}"? Esta ação não pode ser desfeita.`)) return;
        state.records = await Hub.store.deleteRecord(state.records, id);
        renderAll();
        showToast('Formação removida da base local.', 'ok');
      });
    });
  }

  function renderDashboard() {
    renderPeriodControls();

    const filtered = Hub.store.filterRecords(state.records, {
      view: state.view,
      period: state.period,
      equipe: state.equipe,
      busca: state.busca
    });

    const metrics = Hub.store.computeMetrics(filtered, state.attendance);

    $('kpiFormacoes').textContent = formatNumber(metrics.totalFormacoes);
    $('kpiFormacoesMeta').textContent = `${formatNumber(metrics.totalHoras)} h acumuladas`;

    $('kpiParticipantes').textContent = formatNumber(metrics.totalParticipantes);
    $('kpiParticipantesMeta').textContent = metrics.cursistasUnicos !== null
      ? `${formatNumber(metrics.cursistasUnicos)} cursista(s) único(s) • média ${formatNumber(metrics.mediaParticipantes)}`
      : `Média de ${formatNumber(metrics.mediaParticipantes)} por formação`;

    $('kpiFrequencia').textContent = formatPct(metrics.taxaFrequenciaMedia);
    $('kpiFrequenciaMeta').textContent = metrics.totalInscritos > 0
      ? `${formatNumber(metrics.presentesComInscritos)} de ${formatNumber(metrics.totalInscritos)} inscritos`
      : 'Informe inscritos para calcular';

    $('kpiLocais').textContent = formatNumber(metrics.locaisUnicos);
    $('kpiLocaisMeta').textContent = `${formatNumber(metrics.formadoresUnicos)} formador(es) • ${formatNumber(metrics.equipesUnicas)} equipe(s)`;

    const compareSection = $('axisCompareSection');
    if (state.view === 'consolidado') {
      compareSection.classList.remove('hidden');
      Hub.charts.renderAxisComparison(compareSection, metrics, (axis) => {
        state.view = axis;
        state.equipe = 'todas';
        renderAll();
      });
      $('monthlyChartSubtitle').textContent = 'Comparação mês a mês entre GFC (Formação Pedagógica) e GTE (TE).';
      $('monthlyChartLegend').innerHTML = `
        <span><i class="nav-dot dot-ddpm"></i>GFC Pedagógica</span>
        <span><i class="nav-dot dot-gte"></i>GTE (TE)</span>
      `;
    } else {
      compareSection.classList.add('hidden');
      const isGte = state.view === 'gte_te';
      $('monthlyChartSubtitle').textContent = isGte
        ? 'Evolução mensal exclusiva das formações de Tecnologia Educacional (GTE).'
        : 'Evolução mensal exclusiva das formações pedagógicas (GFC e demais equipes DDPM).';
      $('monthlyChartLegend').innerHTML = isGte
        ? `<span><i class="nav-dot dot-gte"></i>GTE • Tecnologia Educacional</span>`
        : `<span><i class="nav-dot dot-ddpm"></i>GFC • Formação Pedagógica</span>`;
    }

    Hub.charts.renderMonthlyChart($('monthlyChartContainer'), metrics.monthly, state.view);
    Hub.charts.renderAudienceChart($('audienceChartContainer'), metrics.publicoTotals);
    Hub.charts.renderRankingList($('placesRankingContainer'), metrics.topLocais, { limit: 7 });
    Hub.charts.renderRankingList($('trainersRankingContainer'), metrics.topFormadores, { limit: 7 });
    renderTable(filtered);
  }

  /* ------------------- Renderização da Agenda Inteligente ------------------- */
  function populateAgendaSelects() {
    const spaces = Hub.agenda.getSpaces();
    const ddzs = Hub.agenda.getDdzs();

    $('agdFilterSpace').innerHTML = `<option value="todos">Todas as salas / labs</option>` +
      spaces.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nome)} (${s.capacidade})</option>`).join('');

    $('agdSala').innerHTML = spaces
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nome)} — cap. ${s.capacidade} (${escapeHtml(s.tipo)})</option>`)
      .join('');

    const ddzSet = new Set(ddzs);
    state.agendaEvents.forEach((e) => { if (e.ddz) ddzSet.add(e.ddz); });
    const allDdzs = Array.from(ddzSet);

    $('agdFilterDdz').innerHTML = `<option value="todas">Todas as DDZs</option>` +
      allDdzs.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');

    $('ddzList').innerHTML = ddzs.map((d) => `<option value="${escapeHtml(d)}"></option>`).join('');
  }

  function getFilteredAgendaEvents({ ignoreDate } = {}) {
    const af = state.agendaFilter;
    const q = Hub.utils.normalizeText(af.busca);
    return state.agendaEvents.filter((ev) => {
      if (af.space !== 'todos' && ev.sala_id !== af.space) return false;
      if (af.ddz !== 'todas' && ev.ddz !== af.ddz) return false;
      if (af.gerencia !== 'todas' && ev.gerencia !== af.gerencia) return false;
      if (!ignoreDate) {
        if (af.selectedDate) {
          if (ev.data !== af.selectedDate) return false;
        } else if (ev.data.slice(0, 7) !== af.month) {
          return false;
        }
      }
      if (q) {
        const hay = Hub.utils.normalizeText(`${ev.tema_roteiro} ${ev.roteiro_detalhes} ${ev.equipe_formativa} ${ev.sala_nome} ${ev.ddz}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderAgenda() {
    populateAgendaSelects();

    const af = state.agendaFilter;
    $('agdFilterSpace').value = af.space;
    $('agdFilterDdz').value = af.ddz;
    $('agdFilterGerencia').value = af.gerencia;

    const monthEvents = state.agendaEvents.filter((ev) => ev.status !== 'cancelado' && ev.data.slice(0, 7) === af.month);
    const totalEst = monthEvents.reduce((acc, ev) => acc + (Number(ev.qtd_estimada) || 0), 0);
    const spaces = Hub.agenda.getSpaces();

    $('agdKpiMes').textContent = formatNumber(monthEvents.length);
    $('agdKpiMesMeta').textContent = `Em ${formatMonthLabel(af.month, true)}`;
    $('agdKpiPublico').textContent = formatNumber(totalEst);
    $('agdKpiSalas').textContent = formatNumber(spaces.filter((s) => s.id !== 'externo_online').length);

    // Faixa de Salas & Laboratórios
    const strip = $('spacesStrip');
    strip.innerHTML = spaces.map((sp) => {
      const count = monthEvents.filter((e) => e.sala_id === sp.id).length;
      const isActive = af.space === sp.id;
      return `
        <button type="button" class="space-chip${isActive ? ' is-active' : ''}" data-space-filter="${escapeHtml(sp.id)}">
          <span class="sp-name">${escapeHtml(sp.nome)}</span>
          <span class="sp-meta">
            <span>Cap.: ${sp.id === 'externo_online' ? 'livre' : sp.capacidade}</span>
            <span>${count} res./mês</span>
          </span>
        </button>
      `;
    }).join('');
    strip.querySelectorAll('[data-space-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-space-filter');
        state.agendaFilter.space = state.agendaFilter.space === sid ? 'todos' : sid;
        renderAgenda();
      });
    });

    // Calendário mensal (aplica filtros de sala/DDZ/gerência/busca, mas não o dia)
    const calEvents = getFilteredAgendaEvents({ ignoreDate: true });
    $('calMonthLabel').textContent = formatMonthLabel(af.month, true);
    Hub.agenda.renderCalendarGrid($('agendaCalendarGrid'), calEvents, af.month, af.selectedDate, (isoDate) => {
      state.agendaFilter.selectedDate = state.agendaFilter.selectedDate === isoDate ? '' : isoDate;
      renderAgenda();
    });

    // Lista de eventos
    const listEvents = getFilteredAgendaEvents({ ignoreDate: false });
    $('agendaListTitle').textContent = af.selectedDate
      ? `Agendamentos de ${formatDateBR(af.selectedDate)}`
      : `Agendamentos de ${formatMonthLabel(af.month, true)}`;
    $('btnAgdShowMonth').classList.toggle('hidden', !af.selectedDate);

    const listContainer = $('agendaEventsList');
    if (listEvents.length === 0) {
      listContainer.innerHTML = `
        <div class="empty-state">
          <strong>Nenhuma formação agendada para este filtro.</strong>
          <span>Clique em "+ Agendar Sala / Lab" para reservar um espaço da DDPM.</span>
        </div>
      `;
      return;
    }

    listContainer.innerHTML = listEvents.map((ev) => {
      const cls = ev.status === 'cancelado'
        ? 'ev-cancelado'
        : (ev.gerencia === 'GTE' ? 'ev-gte' : (ev.gerencia === 'DDPM' ? 'ev-ddpm' : 'ev-gfc'));
      const badgeCls = ev.gerencia === 'GTE' ? 'badge-gte' : (ev.gerencia === 'DDPM' ? 'badge-hub' : 'badge-ddpm');
      const statusBadge = {
        agendado: '<span class="badge">Agendado</span>',
        confirmado: '<span class="badge badge-ok">Confirmado</span>',
        realizado: '<span class="badge badge-hub">Realizado</span>',
        cancelado: '<span class="badge badge-danger">Cancelado</span>'
      }[ev.status] || '';

      return `
        <article class="agenda-event-card ${cls}">
          <div class="ev-head">
            <div style="display:flex;gap:0.35rem;flex-wrap:wrap;align-items:center;">
              <span class="badge ${badgeCls}">${escapeHtml(ev.gerencia)}</span>
              ${statusBadge}
              <span class="chip">${escapeHtml(formatDateBR(ev.data))} • ${escapeHtml(ev.hora_inicio)}–${escapeHtml(ev.hora_fim)}</span>
            </div>
            ${ev.calendar_event_id ? '<span class="badge badge-ok" title="Sincronizado com Google Agenda">📅 Google Agenda</span>' : ''}
          </div>
          <div class="ev-title">${escapeHtml(ev.tema_roteiro)}</div>
          <div class="ev-meta">
            <span class="chip">🏫 ${escapeHtml(ev.sala_nome)}</span>
            <span class="chip">👥 ${formatNumber(ev.qtd_estimada)} est.</span>
            <span class="chip">📍 ${escapeHtml(ev.ddz)}</span>
            <span class="chip">🎓 ${escapeHtml(ev.equipe_formativa)}</span>
          </div>
          ${ev.roteiro_detalhes ? `<div class="ev-roteiro">${escapeHtml(ev.roteiro_detalhes)}</div>` : ''}
          <div class="ev-meta">
            <span>Solicitante: <strong>${escapeHtml(ev.email_solicitante || '—')}</strong></span>
            ${ev.email_equipe ? `<span>• Equipe/DDPM: <strong>${escapeHtml(ev.email_equipe)}</strong></span>` : ''}
          </div>
          <div class="ev-actions">
            <button type="button" class="btn btn-sm" data-agd-edit="${escapeHtml(ev.id)}">Editar</button>
            <button type="button" class="btn btn-sm" data-agd-ics="${escapeHtml(ev.id)}">Convite .ics</button>
            <button type="button" class="btn btn-sm" data-agd-record="${escapeHtml(ev.id)}">Registrar no Painel</button>
            <button type="button" class="btn btn-sm btn-ghost" data-agd-del="${escapeHtml(ev.id)}" style="color:var(--danger-text);">Excluir</button>
          </div>
        </article>
      `;
    }).join('');

    listContainer.querySelectorAll('[data-agd-edit]').forEach((b) => {
      b.addEventListener('click', () => {
        const ev = state.agendaEvents.find((x) => x.id === b.getAttribute('data-agd-edit'));
        if (ev) openAgendaModal(ev);
      });
    });
    listContainer.querySelectorAll('[data-agd-ics]').forEach((b) => {
      b.addEventListener('click', () => {
        const ev = state.agendaEvents.find((x) => x.id === b.getAttribute('data-agd-ics'));
        if (ev) {
          Hub.agenda.downloadICS(ev);
          showToast('Convite .ics baixado (compatível com Google Agenda e Outlook).', 'ok');
        }
      });
    });
    listContainer.querySelectorAll('[data-agd-record]').forEach((b) => {
      b.addEventListener('click', () => {
        const ev = state.agendaEvents.find((x) => x.id === b.getAttribute('data-agd-record'));
        if (!ev) return;
        const draft = {
          eixo: ev.eixo,
          equipe: ev.equipe_formativa,
          titulo: ev.tema_roteiro,
          local: ev.sala_nome,
          formador: ev.equipe_formativa,
          data: ev.data,
          carga_horaria: 4,
          inscritos: ev.qtd_estimada,
          publico: { professores: 0, pedagogos: 0, gestores: 0, tecnicos_adm: 0, estudantes: 0, comunidade_outros: 0 },
          origem: 'manual',
          observacoes: `Origem Agenda DDPM (${ev.ddz}). ${ev.roteiro_detalhes ? ev.roteiro_detalhes.slice(0, 180) : ''}`
        };
        openFormationModal(draft, { isNewDraft: true, customTitle: 'Registrar Formação Realizada (da Agenda)' });
      });
    });
    listContainer.querySelectorAll('[data-agd-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-agd-del');
        const ev = state.agendaEvents.find((x) => x.id === id);
        if (!ev) return;
        if (!global.confirm(`Cancelar/excluir o agendamento "${ev.tema_roteiro}"?`)) return;
        state.agendaEvents = Hub.agenda.remove(state.agendaEvents, id);
        const url = getEffectiveServerUrl();
        if (url && state.session && state.session.mode === 'google') {
          Hub.importers.deleteAgendaEventInGoogle(url, getEffectiveToken(), id).catch(() => {});
        }
        renderAll();
        showToast('Agendamento removido.', 'ok');
      });
    });
  }

  /* ------------------- Modal: Agendar Sala / Laboratório ------------------- */
  function readAgendaFormCandidate() {
    const salaId = $('agdSala').value;
    const sp = Hub.agenda.getSpaceById(salaId);
    return {
      id: $('agdId').value || '',
      data: $('agdData').value || todayIso,
      hora_inicio: $('agdHoraIni').value || '08:00',
      hora_fim: $('agdHoraFim').value || '12:00',
      gerencia: $('agdGerencia').value || 'GFC',
      equipe_formativa: $('agdEquipe').value.trim(),
      sala_id: salaId,
      sala_nome: sp ? sp.nome : salaId,
      ddz: $('agdDdz').value.trim(),
      qtd_estimada: Hub.utils.toNonNegInt($('agdQtd').value),
      tema_roteiro: $('agdTema').value.trim(),
      roteiro_detalhes: $('agdRoteiro').value.trim(),
      email_solicitante: $('agdEmailSol').value.trim(),
      email_equipe: $('agdEmailEq').value.trim(),
      status: $('agdStatus').value || 'agendado',
      calendar_event_id: $('agdCalendarId').value || ''
    };
  }

  function updateAgendaSmartAlert() {
    const box = $('agendaSmartAlert');
    const cand = readAgendaFormCandidate();
    const saveBtn = $('btnSaveAgendaEvent');

    if (cand.hora_fim <= cand.hora_inicio) {
      box.className = 'smart-alert is-danger';
      box.innerHTML = '<strong>Horário inválido:</strong> o término precisa ser posterior ao início.';
      saveBtn.disabled = true;
      return;
    }

    const conflict = Hub.agenda.detectConflict(state.agendaEvents, cand);
    const cap = Hub.agenda.checkCapacity(cand.sala_id, cand.qtd_estimada);
    const freeSpaces = Hub.agenda.suggestFreeSpaces(state.agendaEvents, {
      data: cand.data,
      hora_inicio: cand.hora_inicio,
      hora_fim: cand.hora_fim,
      qtd_estimada: cand.qtd_estimada,
      excludeId: cand.id
    });

    const renderFreeButtons = (list) => list.slice(0, 4).map((sp) => `
      <button type="button" class="free-space-btn" data-pick-space="${escapeHtml(sp.id)}">
        ${escapeHtml(sp.nome)} (${sp.capacidade} lug.${sp.cabeTodos ? '' : ' • menor'})
      </button>
    `).join('');

    if (conflict) {
      saveBtn.disabled = true;
      box.className = 'smart-alert is-danger';
      box.innerHTML = `
        <strong>Conflito detectado em ${escapeHtml(cand.sala_nome)}!</strong>
        <span>Já existe a formação <em>"${escapeHtml(conflict.tema_roteiro)}"</em> (${escapeHtml(conflict.gerencia)}) das <strong>${escapeHtml(conflict.hora_inicio)} às ${escapeHtml(conflict.hora_fim)}</strong>.</span>
        ${freeSpaces.length > 0
          ? `<span><strong>Salas livres sugeridas neste horário:</strong></span><div class="free-spaces-row">${renderFreeButtons(freeSpaces)}</div>`
          : '<span>Nenhuma sala física livre neste horário — escolha outro horário ou "Ambiente Virtual / Escola Externa".</span>'}
      `;
    } else if (!cap.ok) {
      saveBtn.disabled = false;
      const biggerFree = freeSpaces.filter((s) => s.cabeTodos && s.id !== cand.sala_id);
      box.className = 'smart-alert is-warn';
      box.innerHTML = `
        <strong>Alerta de capacidade:</strong>
        <span>A sala selecionada comporta <strong>${cap.capacidade}</strong> pessoas, mas você informou <strong>${cand.qtd_estimada}</strong> (+${cap.excesso} acima da lotação).</span>
        ${biggerFree.length > 0
          ? `<span><strong>Espaços maiores livres neste horário:</strong></span><div class="free-spaces-row">${renderFreeButtons(biggerFree)}</div>`
          : ''}
      `;
    } else {
      saveBtn.disabled = false;
      box.className = 'smart-alert is-ok';
      box.innerHTML = `
        <strong>✅ Horário e espaço disponíveis!</strong>
        <span>${escapeHtml(cand.sala_nome)} está livre em ${escapeHtml(formatDateBR(cand.data))} (${escapeHtml(cand.hora_inicio)}–${escapeHtml(cand.hora_fim)}) e comporta ${cand.qtd_estimada > 0 ? `${cand.qtd_estimada} participante(s)` : 'o público previsto'}.</span>
      `;
    }

    box.querySelectorAll('[data-pick-space]').forEach((b) => {
      b.addEventListener('click', () => {
        $('agdSala').value = b.getAttribute('data-pick-space');
        updateAgendaSmartAlert();
      });
    });
  }

  function openAgendaModal(ev) {
    populateAgendaSelects();
    const isEdit = Boolean(ev && ev.id);
    const defaultGer = state.session ? state.session.gerenciaCode : 'GFC';

    $('modalAgendaTitle').textContent = isEdit ? 'Editar Agendamento' : 'Agendar Formação / Sala DDPM';
    $('agdId').value = isEdit ? ev.id : '';
    $('agdCalendarId').value = isEdit ? (ev.calendar_event_id || '') : '';
    $('agdData').value = (ev && ev.data) || state.agendaFilter.selectedDate || todayIso;
    $('agdHoraIni').value = (ev && ev.hora_inicio) || '08:00';
    $('agdHoraFim').value = (ev && ev.hora_fim) || '12:00';
    $('agdGerencia').value = (ev && ev.gerencia) || defaultGer;
    $('agdEquipe').value = (ev && ev.equipe_formativa) || '';
    $('agdSala').value = (ev && ev.sala_id) || (Hub.agenda.getSpaces()[0] ? Hub.agenda.getSpaces()[0].id : 'sala_01');
    $('agdDdz').value = (ev && ev.ddz) || 'DDZ Norte';
    $('agdQtd').value = ev && ev.qtd_estimada ? ev.qtd_estimada : 30;
    $('agdTema').value = (ev && ev.tema_roteiro) || '';
    $('agdRoteiro').value = (ev && ev.roteiro_detalhes) || '';
    $('agdEmailSol').value = (ev && ev.email_solicitante) || (state.session && state.session.email) || '';
    $('agdEmailEq').value = (ev && ev.email_equipe) || getHubConfig().DEFAULT_DDPM_EMAIL || 'ddpm@rede.edu.br';
    $('agdStatus').value = (ev && ev.status) || 'agendado';
    $('agdSendInvite').checked = true;

    updateAgendaSmartAlert();
    openDialog('modalAgendaEvent');
  }

  async function handleSaveAgenda(event) {
    event.preventDefault();
    const cand = readAgendaFormCandidate();
    if (!cand.tema_roteiro || !cand.equipe_formativa || !cand.ddz || !cand.email_solicitante) {
      showToast('Preencha Equipe Formativa, DDZ, Tema/Roteiro e E-mail do Solicitante.', 'warn');
      return;
    }

    const conflict = Hub.agenda.detectConflict(state.agendaEvents, cand);
    if (conflict) {
      showToast(`Conflito em ${cand.sala_nome}: escolha outra sala ou horário.`, 'error');
      updateAgendaSmartAlert();
      return;
    }

    cand.id = cand.id || Hub.utils.generateId('agd');
    cand.eixo = cand.gerencia === 'GTE' ? 'gte_te' : 'ddpm_pedagogica';
    const sendInvite = $('agdSendInvite').checked;

    const url = getEffectiveServerUrl();
    if (url && state.session && state.session.mode === 'google') {
      try {
        showToast('Salvando e sincronizando com Google Agenda...', '');
        const res = await Hub.importers.pushAgendaEventToGoogle(url, getEffectiveToken(), cand, sendInvite);
        if (res.calendar_event_id) cand.calendar_event_id = res.calendar_event_id;
        showToast(
          `Agendamento salvo!${res.calendar_synced ? ' Convite no Google Agenda enviado.' : ''}${res.email_sent ? ' E-mail institucional enviado.' : ''}`,
          'ok'
        );
      } catch (err) {
        showToast(err.message || 'Erro ao sincronizar agenda no servidor.', 'error');
        return;
      }
    } else {
      showToast('Agendamento salvo localmente! Use o botão "Convite .ics" para enviar ao Google Agenda/Outlook.', 'ok');
    }

    state.agendaEvents = Hub.agenda.upsert(state.agendaEvents, cand);
    state.agendaFilter.month = cand.data.slice(0, 7);
    closeDialog('modalAgendaEvent');
    renderAll();
  }

  function renderAll() {
    renderViewHeader();
    renderLgpdBadge();
    if (state.activeModule === 'agenda') {
      renderAgenda();
    } else {
      renderDashboard();
    }
  }

  /* ------------------- Modal: Cadastro / Edição Formação ------------------- */
  function updateTeamSuggestions(axis) {
    const list = $('teamSuggestionsList');
    const teams = (AXIS_META[axis] && AXIS_META[axis].teams) || [];
    list.innerHTML = teams.map((t) => `<option value="${escapeHtml(t)}"></option>`).join('');
  }

  function updateAudienceSumPreview() {
    const sum = [
      'pProfessores', 'pPedagogos', 'pGestores',
      'pTecnicos', 'pEstudantes', 'pOutros'
    ].reduce((acc, id) => acc + Hub.utils.toNonNegInt($(id).value), 0);
    const inscr = Hub.utils.toNonNegInt($('fInscritos').value);
    const freqText = inscr > 0 ? ` • Freq.: ${formatPct((sum / inscr) * 100)}` : '';
    const totalEl = $('fTotalPreview');
    totalEl.firstChild.nodeValue = `${formatNumber(sum)} `;
    $('fFreqPreview').textContent = freqText;
  }

  function openFormationModal(record, options) {
    const isEdit = Boolean(record && record.id && !(options && options.isNewDraft));
    const defaultAxis = (record && record.eixo) || (state.view === 'gte_te' ? 'gte_te' : 'ddpm_pedagogica');

    $('modalFormationTitle').textContent = isEdit
      ? 'Editar Formação'
      : (options && options.customTitle) || 'Nova Formação';

    $('fId').value = isEdit ? record.id : '';
    $('fOrigem').value = (record && record.origem) || 'manual';

    const radio = document.querySelector(`input[name="fEixo"][value="${defaultAxis}"]`);
    if (radio) radio.checked = true;
    updateTeamSuggestions(defaultAxis);

    $('fTitulo').value = (record && record.titulo) || '';
    $('fEquipe').value = (record && record.equipe) || '';
    $('fFormador').value = (record && record.formador) || '';
    $('fLocal').value = (record && record.local) || '';
    $('fData').value = (record && record.data) || todayIso;
    $('fCarga').value = record && record.carga_horaria !== undefined ? record.carga_horaria : 4;
    $('fInscritos').value = record && record.inscritos !== undefined ? record.inscritos : 0;

    const pub = (record && record.publico) || {};
    $('pProfessores').value = pub.professores || 0;
    $('pPedagogos').value = pub.pedagogos || 0;
    $('pGestores').value = pub.gestores || 0;
    $('pTecnicos').value = pub.tecnicos_adm || 0;
    $('pEstudantes').value = pub.estudantes || 0;
    $('pOutros').value = pub.comunidade_outros || 0;
    $('fObs').value = (record && record.observacoes) || '';

    updateAudienceSumPreview();
    openDialog('modalFormation');
  }

  async function handleSaveFormation(event) {
    event.preventDefault();
    const eixoEl = document.querySelector('input[name="fEixo"]:checked');
    const eixo = eixoEl ? eixoEl.value : 'ddpm_pedagogica';
    const data = $('fData').value || todayIso;

    const payload = {
      id: $('fId').value || Hub.utils.generateId('frm'),
      eixo,
      titulo: $('fTitulo').value.trim(),
      equipe: $('fEquipe').value.trim(),
      formador: $('fFormador').value.trim(),
      local: $('fLocal').value.trim(),
      data,
      mes_referencia: data.slice(0, 7),
      carga_horaria: Hub.utils.toNonNegNumber($('fCarga').value),
      inscritos: Hub.utils.toNonNegInt($('fInscritos').value),
      publico: {
        professores: Hub.utils.toNonNegInt($('pProfessores').value),
        pedagogos: Hub.utils.toNonNegInt($('pPedagogos').value),
        gestores: Hub.utils.toNonNegInt($('pGestores').value),
        tecnicos_adm: Hub.utils.toNonNegInt($('pTecnicos').value),
        estudantes: Hub.utils.toNonNegInt($('pEstudantes').value),
        comunidade_outros: Hub.utils.toNonNegInt($('pOutros').value)
      },
      origem: $('fOrigem').value || 'manual',
      observacoes: $('fObs').value.trim()
    };

    if (!payload.titulo || !payload.local || !payload.formador) {
      showToast('Preencha Título, Local e Formador antes de salvar.', 'warn');
      return;
    }

    const total = Object.values(payload.publico).reduce((a, b) => a + b, 0);
    if (total === 0) {
      showToast('Informe ao menos 1 participante em algum perfil de público.', 'warn');
      return;
    }

    state.records = await Hub.store.upsertRecord(state.records, payload);
    closeDialog('modalFormation');
    renderAll();
    showToast('Formação salva localmente (zero dados pessoais armazenados).', 'ok');

    const url = getEffectiveServerUrl();
    if (state.settings.autoSyncPush && url) {
      try {
        await Hub.importers.pushRecordsToGoogleEndpoint(url, getEffectiveToken(), [payload], state.session ? state.session.gerenciaId : '');
        state.settings = Hub.store.saveSettings({ lastSyncAt: new Date().toISOString() });
        showToast('Formação sincronizada automaticamente com o Google Planilhas!', 'ok');
      } catch (err) {
        showToast(`Salvo localmente, mas falhou ao enviar ao Google Planilhas: ${err.message}`, 'warn');
      }
    }
  }

  /* ------------------- Modal: Importação & Sync ------------------- */
  function switchImportTab(tabKey) {
    document.querySelectorAll('[data-import-tab]').forEach((btn) => {
      btn.setAttribute('aria-selected', btn.getAttribute('data-import-tab') === tabKey ? 'true' : 'false');
    });
    $('tabPanelSheet').classList.toggle('hidden', tabKey !== 'sheet');
    $('tabPanelGsheets').classList.toggle('hidden', tabKey !== 'gsheets');
    $('tabPanelDoc').classList.toggle('hidden', tabKey !== 'doc');
  }

  function resetImportPreview() {
    state.pendingImport = null;
    state.pendingAttendance = null;
    const area = $('importPreviewArea');
    area.innerHTML = '';
    area.classList.add('hidden');
    $('btnConfirmImport').classList.add('hidden');
    $('importModeWrap').style.display = 'none';
  }

  function renderImportResult(result, sourceLabel) {
    const area = $('importPreviewArea');
    area.classList.remove('hidden');

    if (result.mode === 'attendance_anonymized') {
      state.pendingImport = null;
      state.pendingAttendance = null;
      $('btnConfirmImport').classList.add('hidden');
      $('importModeWrap').style.display = 'none';

      const pubList = AUDIENCE_KEYS
        .filter((k) => result.draft.publico[k] > 0)
        .map((k) => `<span class="chip">${escapeHtml(AUDIENCE_META[k].label)}: ${result.draft.publico[k]}</span>`)
        .join(' ');

      area.innerHTML = `
        <div class="callout callout-ok">
          <strong>Proteção LGPD acionada! Lista de presença anonimizada em memória.</strong>
          <span>Colunas pessoais descartadas imediatamente: <strong>${escapeHtml(result.strippedColumns.join(', '))}</strong></span>
          <span>Total contado: <strong>${formatNumber(result.totalRowsRead)} participante(s)</strong> ${result.roleColumnUsed ? `(classificado pela coluna "${escapeHtml(result.roleColumnUsed)}")` : '(sem coluna de cargo — classificado como Professores para ajuste)'}.</span>
          <div class="audience-chips" style="margin-top:0.3rem;">${pubList}</div>
          <div style="margin-top:0.55rem;">
            <button type="button" class="btn btn-primary btn-sm" id="btnUseAttendanceDraft">Completar dados da formação (sem nomes/CPFs)</button>
          </div>
        </div>
      `;

      $('btnUseAttendanceDraft').addEventListener('click', () => {
        closeDialog('modalImport');
        openFormationModal(result.draft, { isNewDraft: true, customTitle: 'Revisar Formação (Totais Anonimizados)' });
      });
      return;
    }

    const records = result.records || [];
    const ddpmCount = records.filter((r) => r.eixo === 'ddpm_pedagogica').length;
    const gteCount = records.filter((r) => r.eixo === 'gte_te').length;
    const totalPart = records.reduce((acc, r) => acc + r.total_participantes, 0);
    const anonCount = Array.isArray(result.presencasAnonimas) ? result.presencasAnonimas.length : 0;

    state.pendingImport = records;
    state.pendingAttendance = Array.isArray(result.presencasAnonimas) ? result.presencasAnonimas : null;
    $('btnConfirmImport').classList.toggle('hidden', records.length === 0);
    $('importModeWrap').style.display = records.length > 0 ? 'inline-flex' : 'none';

    const piiWarning = result.strippedColumns && result.strippedColumns.length > 0
      ? `<div class="callout callout-warn" style="margin-bottom:0.55rem;"><strong>LGPD:</strong> colunas pessoais ignoradas e descartadas automaticamente: <code>${escapeHtml(result.strippedColumns.join(', '))}</code>.</div>`
      : '';

    const sampleRows = records.slice(0, 6).map((r) => `
      <tr>
        <td>${escapeHtml(formatDateBR(r.data))}</td>
        <td><span class="badge ${r.eixo === 'gte_te' ? 'badge-gte' : 'badge-ddpm'}">${r.eixo === 'gte_te' ? 'GTE' : 'GFC'}</span></td>
        <td>${escapeHtml(r.titulo)}</td>
        <td>${escapeHtml(r.local)}</td>
        <td class="num-col">${formatNumber(r.total_participantes)}</td>
      </tr>
    `).join('');

    area.innerHTML = `
      ${piiWarning}
      <div class="callout callout-ok" style="margin-bottom:0.65rem;">
        <strong>Prévia pronta (${escapeHtml(sourceLabel)}):</strong>
        <span>${formatNumber(records.length)} formação(ões) • ${formatNumber(ddpmCount)} GFC • ${formatNumber(gteCount)} GTE • <strong>${formatNumber(totalPart)} participações</strong>${anonCount > 0 ? ` • ${formatNumber(anonCount)} presença(s) anonimizada(s)` : ''}.</span>
      </div>
      <div class="table-wrap">
        <table class="data-table" style="min-width:520px;">
          <thead>
            <tr><th>Data</th><th>Eixo</th><th>Formação</th><th>Local</th><th class="num-col">Part.</th></tr>
          </thead>
          <tbody>${sampleRows}</tbody>
        </table>
      </div>
      ${records.length > 6 ? `<p class="text-small text-muted" style="margin-top:0.4rem;">Mostrando 6 de ${records.length} registro(s).</p>` : ''}
    `;
  }

  function renderDocumentResult(result, fileName) {
    const area = $('importPreviewArea');
    area.classList.remove('hidden');
    state.pendingImport = null;
    state.pendingAttendance = null;
    $('btnConfirmImport').classList.add('hidden');
    $('importModeWrap').style.display = 'none';

    if (result.emptyText) {
      area.innerHTML = `<div class="callout callout-warn"><strong>Atenção (${escapeHtml(fileName)}):</strong><span>${escapeHtml(result.warning)}</span></div>`;
      return;
    }

    const d = result.draft;
    area.innerHTML = `
      <div class="callout callout-ok">
        <strong>Texto extraído de ${escapeHtml(fileName)}</strong>
        <span>Redações LGPD aplicadas automaticamente: <strong>${result.redactionsCount}</strong> ocorrência(s) de CPF/e-mail/telefone/RG removidas.</span>
        <span>Título detectado: <strong>${escapeHtml(d.titulo || 'Não identificado')}</strong> • Local: <strong>${escapeHtml(d.local || 'Não identificado')}</strong> • Participantes: <strong>${formatNumber(d.total_participantes)}</strong></span>
        <div style="margin-top:0.55rem;">
          <button type="button" class="btn btn-primary btn-sm" id="btnUseDocDraft">Revisar e salvar no formulário</button>
        </div>
      </div>
      <pre style="margin-top:0.65rem;padding:0.7rem;border-radius:10px;background:var(--bg-surface-muted);border:1px solid var(--border-subtle);font-size:0.74rem;max-height:160px;overflow:auto;white-space:pre-wrap;">${escapeHtml(result.previewText)}</pre>
    `;

    $('btnUseDocDraft').addEventListener('click', () => {
      closeDialog('modalImport');
      openFormationModal(d, { isNewDraft: true, customTitle: 'Revisar Dados Extraídos (Word/PDF)' });
    });
  }

  function openSecurityModal() {
    const audit = Hub.lgpd.auditRecordsForPII(state.records);
    const checklist = $('lgpdChecklist');
    const items = [
      { ok: true, text: 'Autenticação via Login e Senha com hash SHA-256 salvo na aba Credenciados do Google Planilhas.' },
      { ok: audit.compliant, text: audit.compliant ? 'Base atual auditada: nenhum CPF, e-mail ou coluna pessoal detectada.' : `Atenção: ${audit.issues} possível(is) padrão(ões) sensível(is) detectado(s).` },
      { ok: true, text: 'Listas de presença nominais ficam restritas no Google Drive; ao HUB chegam apenas totais e hashes anônimos.' },
      { ok: true, text: 'Backup SQLite (.sqlite) grava somente totais estatísticos e hashes anônimos.' },
      { ok: Boolean(getEffectiveServerUrl()), text: getEffectiveServerUrl() ? 'Conexão Google Planilhas configurada.' : 'Conexão Google Planilhas ainda não configurada (rodando em modo local).' }
    ];
    checklist.innerHTML = items.map((i) => `<li><span aria-hidden="true">${i.ok ? '✅' : '⚠️'}</span><span>${escapeHtml(i.text)}</span></li>`).join('');
    $('cfgEmailHint').value = state.settings.googleClientEmailHint || '';
    openDialog('modalSecurity');
  }

  function updateBackupStatusText() {
    const parts = [
      `${formatNumber(state.records.length)} formação(ões)`,
      `${formatNumber(state.attendance.length)} presença(s) anonimizada(s) na base local.`
    ];
    if (state.settings.lastBackupAt) parts.push(`Último backup: ${new Date(state.settings.lastBackupAt).toLocaleString('pt-BR')}.`);
    if (state.settings.lastSyncAt) parts.push(`Último sync Google: ${new Date(state.settings.lastSyncAt).toLocaleString('pt-BR')}.`);
    $('backupStatusText').textContent = parts.join(' ');
  }

  /* ------------------- Bind de Eventos ------------------- */
  function bindEvents() {
    // Tema em ambas as telas
    const toggleTheme = () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    };
    $('btnThemeToggle').addEventListener('click', toggleTheme);
    $('btnLoginThemeToggle').addEventListener('click', toggleTheme);

    // Mostrar/ocultar senha no login
    $('btnTogglePwd').addEventListener('click', () => {
      const pwd = $('loginPassword');
      pwd.type = pwd.type === 'password' ? 'text' : 'password';
    });

    // Login por e-mail e senha (Google Planilhas / Apps Script)
    $('formLogin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('loginEmail').value.trim();
      const password = $('loginPassword').value;
      const url = getEffectiveServerUrl();

      if (!email || !password) {
        setLoginFeedback('Informe seu e-mail institucional e senha.');
        return;
      }
      if (!url) {
        setLoginFeedback('Conexão com o Google Planilhas ainda não configurada. Clique em "⚙ Configurar conexão" ou use o Modo Demonstração Local abaixo.');
        return;
      }

      const btn = $('btnLoginSubmit');
      const prev = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Autenticando...';
      setLoginFeedback('');

      try {
        const res = await Hub.importers.authenticateWithGoogle(url, email, password);
        state.settings = Hub.store.saveSettings({
          googleClientEmailHint: res.user.email,
          lastSyncAt: new Date().toISOString()
        });
        if (Array.isArray(res.formacoes)) {
          const proc = Hub.importers.processStructuredRows(res.formacoes, 'google_sheets');
          state.records = await Hub.store.mergeRecords(state.records, proc.records || [], 'replace');
        }
        if (Array.isArray(res.presencas_anonimas)) {
          state.attendance = await Hub.store.saveAttendance(res.presencas_anonimas);
        }
        if (Array.isArray(res.agenda)) {
          state.agendaEvents = Hub.agenda.saveAll(res.agenda);
        }
        enterSession({
          gerenciaId: mapGerenciaCodeToId(res.user.gerencia),
          mode: 'google',
          email: res.user.email,
          nome: res.user.nome,
          sessionToken: res.session_token
        });
        showToast(`Bem-vindo(a), ${res.user.nome || res.user.email}!`, 'ok');
      } catch (err) {
        setLoginFeedback(err.message || 'Falha na autenticação.');
      } finally {
        btn.disabled = false;
        btn.textContent = prev;
      }
    });

    // Demonstração Local rápida
    document.querySelectorAll('[data-demo-gerencia]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-demo-gerencia');
        enterSession({
          gerenciaId: mapGerenciaCodeToId(code),
          mode: 'local',
          email: '',
          nome: `Demo ${code}`
        });
        showToast(`Sessão demonstrativa aberta como ${code}.`, 'ok');
      });
    });

    // Configurar servidor (Admin)
    $('btnOpenServerConfig').addEventListener('click', () => {
      $('cfgServerUrl').value = getEffectiveServerUrl();
      $('cfgServerToken').value = state.settings.sheetsToken || '';
      openDialog('modalServerConfig');
    });
    $('btnSaveServerCfg').addEventListener('click', () => {
      state.settings = Hub.store.saveSettings({
        sheetsUrl: $('cfgServerUrl').value.trim(),
        sheetsToken: $('cfgServerToken').value.trim()
      });
      updateLoginScreenState();
      closeDialog('modalServerConfig');
      showToast('URL do servidor salva neste navegador.', 'ok');
    });

    // Sair / Info LGPD
    $('btnPortalLgpdInfo').addEventListener('click', openSecurityModal);
    $('btnExitToPortal').addEventListener('click', lockAndLogout);
    $('btnNavExitPortal').addEventListener('click', lockAndLogout);

    // Módulos
    $('btnModulePainel').addEventListener('click', () => switchModule('painel'));
    $('btnModuleAgenda').addEventListener('click', () => switchModule('agenda'));

    // Trocar visão por gerência (DDPM consolidado / GFC / GTE)
    document.querySelectorAll('[data-view-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.view = btn.getAttribute('data-view-btn');
        state.equipe = 'todas';
        switchModule('painel');
      });
    });

    // Menu mobile
    $('btnMobileMenu').addEventListener('click', () => setSidebarOpen(true));
    $('btnCloseSidebar').addEventListener('click', () => setSidebarOpen(false));
    $('sidebarBackdrop').addEventListener('click', () => setSidebarOpen(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('sidebar-open')) {
        setSidebarOpen(false);
      }
    });

    // Filtros do painel
    $('filterPeriodType').addEventListener('change', (e) => { state.period.type = e.target.value; renderAll(); });
    $('filterYear').addEventListener('change', (e) => { state.period.year = e.target.value; renderAll(); });
    $('filterSub').addEventListener('change', (e) => {
      const val = e.target.value;
      if (state.period.type === 'mensal') state.period.month = val;
      if (state.period.type === 'bimestral') state.period.bimester = val;
      if (state.period.type === 'trimestral') state.period.trimester = val;
      if (state.period.type === 'semestral') state.period.semester = val;
      renderAll();
    });
    $('filterStartDate').addEventListener('change', (e) => { state.period.startDate = e.target.value; renderAll(); });
    $('filterEndDate').addEventListener('change', (e) => { state.period.endDate = e.target.value; renderAll(); });
    $('filterTeam').addEventListener('change', (e) => { state.equipe = e.target.value; renderAll(); });
    $('filterSearch').addEventListener('input', (e) => { state.busca = e.target.value; renderAll(); });
    $('btnResetFilters').addEventListener('click', () => {
      state.period.type = 'todos';
      state.period.startDate = '';
      state.period.endDate = '';
      state.equipe = 'todas';
      state.busca = '';
      $('filterSearch').value = '';
      renderAll();
    });

    // Filtros e navegação da Agenda
    const shiftMonth = (delta) => {
      const [y, m] = state.agendaFilter.month.split('-').map(Number);
      const dt = new Date(y, m - 1 + delta, 1);
      state.agendaFilter.month = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      state.agendaFilter.selectedDate = '';
      renderAgenda();
    };
    $('btnCalPrev').addEventListener('click', () => shiftMonth(-1));
    $('btnCalNext').addEventListener('click', () => shiftMonth(1));
    $('btnCalToday').addEventListener('click', () => {
      state.agendaFilter.month = todayIso.slice(0, 7);
      state.agendaFilter.selectedDate = todayIso;
      renderAgenda();
    });
    $('btnAgdShowMonth').addEventListener('click', () => {
      state.agendaFilter.selectedDate = '';
      renderAgenda();
    });
    $('agdFilterSpace').addEventListener('change', (e) => { state.agendaFilter.space = e.target.value; renderAgenda(); });
    $('agdFilterDdz').addEventListener('change', (e) => { state.agendaFilter.ddz = e.target.value; renderAgenda(); });
    $('agdFilterGerencia').addEventListener('change', (e) => { state.agendaFilter.gerencia = e.target.value; renderAgenda(); });
    $('agdFilterSearch').addEventListener('input', (e) => { state.agendaFilter.busca = e.target.value; renderAgenda(); });
    $('btnAgdResetFilters').addEventListener('click', () => {
      state.agendaFilter.space = 'todos';
      state.agendaFilter.ddz = 'todas';
      state.agendaFilter.gerencia = 'todas';
      state.agendaFilter.busca = '';
      state.agendaFilter.selectedDate = '';
      $('agdFilterSearch').value = '';
      renderAgenda();
    });

    // Alerta inteligente em tempo real no modal da Agenda
    ['agdData', 'agdHoraIni', 'agdHoraFim', 'agdSala', 'agdQtd', 'agdStatus'].forEach((id) => {
      $(id).addEventListener('input', updateAgendaSmartAlert);
      $(id).addEventListener('change', updateAgendaSmartAlert);
    });
    $('formAgendaEvent').addEventListener('submit', handleSaveAgenda);

    // Imprimir
    $('btnPrintReport').addEventListener('click', () => global.print());

    // Ações principais
    const triggerNew = () => { setSidebarOpen(false); openFormationModal(null); };
    const triggerNewAgenda = () => { setSidebarOpen(false); openAgendaModal(null); };
    const triggerImport = () => {
      setSidebarOpen(false);
      resetImportPreview();
      $('gsheetsUrl').value = getEffectiveServerUrl();
      $('gsheetsToken').value = state.settings.sheetsToken || '';
      $('gsheetsAutoPush').checked = Boolean(state.settings.autoSyncPush);
      openDialog('modalImport');
    };
    const triggerBackup = () => { setSidebarOpen(false); updateBackupStatusText(); openDialog('modalBackup'); };

    $('btnTopNew').addEventListener('click', () => (state.activeModule === 'agenda' ? triggerNewAgenda() : triggerNew()));
    $('btnNavNew').addEventListener('click', triggerNew);
    $('btnNavNewAgenda').addEventListener('click', triggerNewAgenda);
    $('btnNewAgendaTop').addEventListener('click', triggerNewAgenda);
    $('btnNavImport').addEventListener('click', triggerImport);
    $('btnTableImport').addEventListener('click', triggerImport);
    $('btnDemoImport').addEventListener('click', triggerImport);
    $('btnNavBackup').addEventListener('click', triggerBackup);
    $('btnNavSecurity').addEventListener('click', () => { setSidebarOpen(false); openSecurityModal(); });

    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => closeDialog(btn.getAttribute('data-close-dialog')));
    });

    document.querySelectorAll('input[name="fEixo"]').forEach((radio) => {
      radio.addEventListener('change', (e) => updateTeamSuggestions(e.target.value));
    });
    document.querySelectorAll('.audience-input').forEach((input) => {
      input.addEventListener('input', updateAudienceSumPreview);
    });
    $('fInscritos').addEventListener('input', updateAudienceSumPreview);
    $('formFormation').addEventListener('submit', handleSaveFormation);

    $('btnClearDemo').addEventListener('click', async () => {
      if (!global.confirm('Remover os exemplos fictícios e iniciar sua base limpa?')) return;
      Hub.store.saveSettings({ demoCleared: true, demoLoaded: false });
      state.records = await Hub.store.saveAll([]);
      state.attendance = await Hub.store.saveAttendance([]);
      renderAll();
      showToast('Exemplos removidos. Base pronta para seus dados reais!', 'ok');
    });

    document.querySelectorAll('[data-import-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { switchImportTab(btn.getAttribute('data-import-tab')); resetImportPreview(); });
    });

    const handleSheetFile = async (file) => {
      if (!file) return;
      try {
        showToast(`Lendo e auditando LGPD em "${file.name}"...`, '');
        const res = await Hub.importers.importSpreadsheetFile(file);
        renderImportResult(res, file.name);
      } catch (err) {
        showToast(err.message || 'Erro ao importar planilha.', 'error');
      } finally {
        $('inputSheetFile').value = '';
      }
    };

    $('inputSheetFile').addEventListener('change', (e) => handleSheetFile(e.target.files[0]));
    $('btnDownloadTemplate').addEventListener('click', () => {
      Hub.sqlite.downloadTemplateCSV();
      showToast('Planilha modelo baixada! Preencha sem nomes/CPFs de participantes.', 'ok');
    });

    const dz = $('sheetDropzone');
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleSheetFile(file);
    });

    $('inputDocFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        showToast(`Extraindo texto e aplicando redação LGPD em "${file.name}"...`, '');
        const res = await Hub.importers.importDocumentFile(file);
        renderDocumentResult(res, file.name);
      } catch (err) {
        showToast(err.message || 'Erro ao ler documento.', 'error');
      } finally {
        $('inputDocFile').value = '';
      }
    });

    $('btnSaveGoogleConfig').addEventListener('click', () => {
      state.settings = Hub.store.saveSettings({
        sheetsUrl: $('gsheetsUrl').value.trim(),
        sheetsToken: $('gsheetsToken').value.trim(),
        autoSyncPush: $('gsheetsAutoPush').checked
      });
      updateLoginScreenState();
      renderViewHeader();
      showToast('Configuração do Google Planilhas salva localmente.', 'ok');
    });

    $('btnSyncGoogleNow').addEventListener('click', async () => {
      const url = $('gsheetsUrl').value.trim();
      const token = $('gsheetsToken').value.trim() || getEffectiveToken();
      const gerId = state.session ? state.session.gerenciaId : '';
      try {
        showToast('Consultando Google Planilhas...', '');
        const res = await Hub.importers.syncFromGoogleEndpoint(url, token, gerId);
        state.settings = Hub.store.saveSettings({
          sheetsUrl: url,
          autoSyncPush: $('gsheetsAutoPush').checked,
          lastSyncAt: new Date().toISOString()
        });
        if (Array.isArray(res.agenda)) {
          state.agendaEvents = Hub.agenda.saveAll(res.agenda);
        }
        renderImportResult(res, 'Google Planilhas');
      } catch (err) {
        showToast(err.message || 'Erro ao sincronizar com Google Planilhas.', 'error');
      }
    });

    $('btnPushGoogleNow').addEventListener('click', async () => {
      const url = $('gsheetsUrl').value.trim();
      const token = $('gsheetsToken').value.trim() || getEffectiveToken();
      const gerId = state.session ? state.session.gerenciaId : '';
      if (state.records.length === 0) {
        showToast('Não há formações locais para enviar.', 'warn');
        return;
      }
      try {
        showToast(`Enviando ${state.records.length} formação(ões) para o Google Planilhas...`, '');
        const res = await Hub.importers.pushRecordsToGoogleEndpoint(url, token, state.records, gerId);
        state.settings = Hub.store.saveSettings({ sheetsUrl: url, lastSyncAt: new Date().toISOString() });
        showToast(`Planilha atualizada! Inseridas: ${res.inserted || 0} • Atualizadas: ${res.updated || 0}.`, 'ok');
      } catch (err) {
        showToast(err.message || 'Falha ao enviar para o Google Planilhas.', 'error');
      }
    });

    $('btnConfirmImport').addEventListener('click', async () => {
      if (!state.pendingImport || state.pendingImport.length === 0) return;
      const mode = $('importMergeMode').value || 'merge';
      state.records = await Hub.store.mergeRecords(state.records, state.pendingImport, mode);
      if (state.pendingAttendance) state.attendance = await Hub.store.saveAttendance(state.pendingAttendance);
      const count = state.pendingImport.length;
      resetImportPreview();
      closeDialog('modalImport');
      renderAll();
      showToast(`${formatNumber(count)} formação(ões) importada(s) com segurança!`, 'ok');
    });

    $('btnExportSqlite').addEventListener('click', async () => {
      try {
        showToast('Gerando backup SQLite via WebAssembly...', '');
        const res = await Hub.sqlite.exportSQLite(state.records, state.attendance);
        state.settings = Hub.store.saveSettings({ lastBackupAt: new Date().toISOString() });
        updateBackupStatusText();
        showToast(`Backup gerado: ${res.filename} (${res.count} form. / ${res.attendanceCount} pres. anônimas).`, 'ok');
      } catch (err) {
        showToast(err.message || 'Falha ao gerar backup SQLite (verifique se está online).', 'error');
      }
    });

    $('inputRestoreSqlite').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        showToast('Lendo e validando backup SQLite...', '');
        const res = await Hub.sqlite.importSQLite(file);
        const replace = global.confirm(`Foram encontrados ${res.records.length} registro(s) em "${file.name}".\n\nOK = Substituir base atual\nCancelar = Mesclar`);
        state.records = await Hub.store.mergeRecords(state.records, res.records, replace ? 'replace' : 'merge');
        if (Array.isArray(res.presencasAnonimas) && (res.presencasAnonimas.length > 0 || replace)) {
          state.attendance = await Hub.store.saveAttendance(res.presencasAnonimas);
        }
        updateBackupStatusText();
        closeDialog('modalBackup');
        renderAll();
        showToast(`Backup SQLite restaurado (${res.records.length} registro(s)).`, 'ok');
      } catch (err) {
        showToast(err.message || 'Erro ao restaurar arquivo SQLite.', 'error');
      } finally {
        e.target.value = '';
      }
    });

    const handleExportCsv = () => {
      const res = Hub.sqlite.exportCSV(state.records);
      showToast(`CSV exportado: ${res.filename} (${res.count} registro(s)).`, 'ok');
    };
    $('btnTableExportCsv').addEventListener('click', handleExportCsv);
    $('btnExportCsvModal').addEventListener('click', handleExportCsv);

    $('btnExportJson').addEventListener('click', () => {
      const res = Hub.sqlite.exportJSON(state.records, state.attendance);
      state.settings = Hub.store.saveSettings({ lastBackupAt: new Date().toISOString() });
      updateBackupStatusText();
      showToast(`Backup JSON exportado: ${res.filename}.`, 'ok');
    });

    $('btnLoadDemoData').addEventListener('click', async () => {
      const demo = Hub.store.buildDemoRecords();
      Hub.store.saveSettings({ demoLoaded: true, demoCleared: false });
      state.records = await Hub.store.mergeRecords(state.records, demo, 'merge');
      state.attendance = await Hub.store.saveAttendance(Hub.store.buildDemoAnonymousAttendance(demo));
      state.agendaEvents = Hub.agenda.saveAll(Hub.agenda.buildDemoEvents());
      updateBackupStatusText();
      renderAll();
      showToast('Dados demonstrativos recarregados (Painel + Agenda).', 'ok');
    });

    $('btnWipeAllData').addEventListener('click', async () => {
      if (!global.confirm('Tem certeza que deseja zerar TODA a base local deste navegador?')) return;
      Hub.store.saveSettings({ demoCleared: true, demoLoaded: false });
      state.records = await Hub.store.saveAll([]);
      state.attendance = await Hub.store.saveAttendance([]);
      state.agendaEvents = Hub.agenda.saveAll([]);
      updateBackupStatusText();
      closeDialog('modalBackup');
      renderAll();
      showToast('Base local zerada.', 'ok');
    });

    $('btnSaveSecurityConfig').addEventListener('click', () => {
      state.settings = Hub.store.saveSettings({ googleClientEmailHint: $('cfgEmailHint').value.trim() });
      renderViewHeader();
      closeDialog('modalSecurity');
      showToast('Identificação salva localmente.', 'ok');
    });

    global.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      $('btnInstallPwa').hidden = false;
    });

    $('btnInstallPwa').addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      const choice = await state.deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') showToast('HUB instalado como aplicativo no dispositivo!', 'ok');
      state.deferredInstallPrompt = null;
      $('btnInstallPwa').hidden = true;
    });
  }

  /* ------------------------- Inicialização ------------------------- */
  async function init() {
    applyTheme(state.settings.theme || 'light');
    updateLoginScreenState();
    bindEvents();

    if (location.protocol === 'https:' || location.protocol === 'http:') {
      if (!document.querySelector('link[rel="manifest"]')) {
        const link = document.createElement('link');
        link.rel = 'manifest';
        link.href = './manifest.webmanifest';
        document.head.appendChild(link);
      }
    }

    try {
      state.records = await Hub.store.loadAll();
      state.attendance = await Hub.store.loadAttendance();
      state.agendaEvents = Hub.agenda.loadAll();
    } catch (err) {
      state.records = [];
      state.attendance = [];
      state.agendaEvents = [];
      showToast('Não foi possível acessar o armazenamento local. Iniciando vazio.', 'warn');
    }

    const savedSession = loadSession();
    if (savedSession) {
      enterSession(savedSession);
    } else {
      $('appShell').hidden = true;
      $('loginScreen').hidden = false;
    }

    if (
      'serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
