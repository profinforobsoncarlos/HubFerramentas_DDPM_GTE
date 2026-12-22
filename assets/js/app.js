/* ==========================================================================
   HUB DDPM & GTE — Controlador Principal da Interface
   Filtros: Mensal, Bimestral, Trimestral, Semestral, Anual e Datas Livres
   Frequência: Inscritos x Presentes + Cursistas Únicos (Anonimizados LGPD)
   ========================================================================== */
(function (global) {
  'use strict';

  const Hub = global.HubDDPM;
  const { escapeHtml, formatNumber, formatMonthLabel, formatDateBR } = Hub.utils;
  const { AUDIENCE_KEYS, AUDIENCE_META, AXIS_META, GERENCIAS } = Hub.constants;
  const SESSION_KEY = 'hub_ddpm_gte_session_v1';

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

  const state = {
    records: [],
    attendance: [],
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
    equipe: 'todas',
    busca: '',
    settings: Hub.store.loadSettings(),
    pendingImport: null,
    pendingAttendance: null,
    deferredInstallPrompt: null,
    session: null,
    gateGerenciaId: null
  };

  /* ------------------------- Helpers de UI ------------------------- */
  function $(id) {
    return document.getElementById(id);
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
    [
      ['themeIconSun', 'themeIconMoon'],
      ['portalThemeIconSun', 'portalThemeIconMoon']
    ].forEach(([sunId, moonId]) => {
      const sun = $(sunId);
      const moon = $(moonId);
      if (sun && moon) {
        sun.classList.toggle('hidden', next === 'dark');
        moon.classList.toggle('hidden', next !== 'dark');
      }
    });
  }

  /* ------------------- Portal & Trava por Gerência ------------------- */
  function getGerenciaById(id) {
    return (GERENCIAS || []).find((g) => g.id === id) || null;
  }

  function saveSession(session) {
    state.session = session || null;
    try {
      if (session) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch (_) {
      // ignora falha de sessionStorage
    }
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

  function renderPortal() {
    const grid = $('gerenciasGrid');
    if (!grid) return;

    grid.innerHTML = (GERENCIAS || []).map((ger) => {
      const lockIcon = ger.enabled
        ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>Acesso credenciado</span>'
        : '<span>Planejado</span>';

      if (!ger.enabled) {
        return `
          <div class="gerencia-card ${escapeHtml(ger.themeClass)}" aria-disabled="true">
            <div class="ger-head">
              <span class="ger-sigla">${escapeHtml(ger.sigla)}</span>
              <span class="ger-lock">${lockIcon}</span>
            </div>
            <div>
              <div class="ger-title">${escapeHtml(ger.nome)}</div>
              <div class="ger-sub">${escapeHtml(ger.subtitulo)}</div>
            </div>
            <p class="ger-desc">${escapeHtml(ger.descricao)}</p>
            <div class="ger-foot">
              <span>Módulo reservado para expansão</span>
            </div>
          </div>
        `;
      }

      return `
        <button type="button" class="gerencia-card ${escapeHtml(ger.themeClass)}" data-gerencia-id="${escapeHtml(ger.id)}">
          <div class="ger-head">
            <span class="ger-sigla">${escapeHtml(ger.sigla)}</span>
            <span class="ger-lock">${lockIcon}</span>
          </div>
          <div>
            <div class="ger-title">${escapeHtml(ger.nome)}</div>
            <div class="ger-sub">${escapeHtml(ger.subtitulo)}</div>
          </div>
          <p class="ger-desc">${escapeHtml(ger.descricao)}</p>
          <div class="ger-foot">
            <span>Entrar no painel ${escapeHtml(ger.sigla)}</span>
            <span aria-hidden="true">→</span>
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-gerencia-id]').forEach((card) => {
      card.addEventListener('click', () => {
        openAccessGate(card.getAttribute('data-gerencia-id'));
      });
    });
  }

  function switchGateTab(tabKey) {
    document.querySelectorAll('[data-gate-tab]').forEach((btn) => {
      btn.setAttribute('aria-selected', btn.getAttribute('data-gate-tab') === tabKey ? 'true' : 'false');
    });
    $('gatePanelGoogle').classList.toggle('hidden', tabKey !== 'google');
    $('gatePanelLocal').classList.toggle('hidden', tabKey !== 'local');
    $('btnGateConnectGoogle').classList.toggle('hidden', tabKey !== 'google');
    $('btnGateEnterLocal').classList.toggle('hidden', tabKey !== 'local');
    $('gateFeedback').classList.add('hidden');
    $('gateFeedback').textContent = '';
  }

  function setGateFeedback(msg) {
    const el = $('gateFeedback');
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function openAccessGate(gerenciaId) {
    const ger = getGerenciaById(gerenciaId);
    if (!ger || !ger.enabled) return;
    state.gateGerenciaId = ger.id;

    const badge = $('gateBadge');
    badge.textContent = ger.sigla;
    badge.className = `badge ${ger.id === 'gfc' ? 'badge-ddpm' : (ger.id === 'gte' ? 'badge-gte' : 'badge-hub')}`;
    $('gateTitle').textContent = `Acesso — ${ger.nome}`;
    $('gateSubtitle').textContent = ger.subtitulo;

    $('gateEmail').value = state.settings.googleClientEmailHint || '';
    $('gateSheetsUrl').value = state.settings.sheetsUrl || '';
    $('gateSheetsToken').value = state.settings.sheetsToken || '';
    $('gateLocalUser').value = state.settings.googleClientEmailHint || '';

    switchGateTab('google');
    setGateFeedback('');
    openDialog('modalAccessGate');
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
  }

  async function enterGerenciaSession(sessionInfo) {
    const ger = getGerenciaById(sessionInfo.gerenciaId);
    if (!ger || !ger.enabled) return;

    saveSession({
      gerenciaId: ger.id,
      mode: sessionInfo.mode || 'local',
      email: sessionInfo.email || '',
      enteredAt: new Date().toISOString()
    });

    state.view = ger.view;
    state.equipe = 'todas';

    $('portalScreen').hidden = true;
    $('appShell').hidden = false;

    applyGerenciaScopeUI();
    renderAll();
  }

  function lockAndReturnToPortal() {
    saveSession(null);
    setSidebarOpen(false);
    $('appShell').hidden = true;
    $('portalScreen').hidden = false;
    state.gateGerenciaId = null;
    state.busca = '';
    const searchInput = $('filterSearch');
    if (searchInput) searchInput.value = '';
    showToast('Painel bloqueado. Sessão encerrada com segurança.', 'ok');
  }

  function formatPct(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
    return `${Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }

  /* ------------------------- Renderização ------------------------- */
  function renderViewHeader() {
    document.documentElement.setAttribute('data-view', state.view);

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

    document.querySelectorAll('[data-view-btn]').forEach((btn) => {
      const isMatch = btn.getAttribute('data-view-btn') === state.view;
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    // Contadores na sidebar considerando o período selecionado
    const periodScope = Hub.store.filterRecords(state.records, { period: state.period });
    const ddpmCount = periodScope.filter((r) => r.eixo === 'ddpm_pedagogica').length;
    const gteCount = periodScope.filter((r) => r.eixo === 'gte_te').length;
    $('navCountConsolidado').textContent = String(periodScope.length);
    $('navCountDdpm').textContent = String(ddpmCount);
    $('navCountGte').textContent = String(gteCount);

    // Selo de modo de acesso
    const accessBadge = $('accessModeBadge');
    const ger = state.session ? getGerenciaById(state.session.gerenciaId) : null;
    const gerPrefix = ger ? `${ger.sigla} • ` : '';
    if (state.session && state.session.mode === 'google') {
      accessBadge.textContent = `${gerPrefix}Google Credenciado`;
      accessBadge.className = 'badge badge-gte';
    } else if (state.session && state.session.email) {
      accessBadge.textContent = `${gerPrefix}${state.session.email}`;
      accessBadge.className = 'badge badge-hub';
    } else if (state.settings.sheetsUrl) {
      accessBadge.textContent = `${gerPrefix}Google Conectado`;
      accessBadge.className = 'badge badge-gte';
    } else {
      accessBadge.textContent = `${gerPrefix}Modo Local`;
      accessBadge.className = 'badge';
    }

    // Banner demo
    const hasDemo = state.records.some((r) => r.origem === 'demo');
    $('demoBanner').classList.toggle('hidden', !hasDemo);

    const engineName = Hub.store.getStorageEngine() === 'indexeddb' ? 'IndexedDB (Local)' : 'localStorage (Local)';
    $('storageEngineLabel').textContent = `Armazenamento: ${engineName}`;
  }

  function renderPeriodControls() {
    const type = state.period.type;
    $('filterPeriodType').value = type;

    const years = Hub.store.getAvailableYears(state.records);
    if (!years.includes(state.period.year)) {
      state.period.year = years[0];
    }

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
      const axisLabel = isGte ? 'GTE (TE)' : 'DDPM Pedag.';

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
        const ok = global.confirm(`Excluir o registro "${rec.titulo}"? Esta ação não pode ser desfeita.`);
        if (!ok) return;
        state.records = await Hub.store.deleteRecord(state.records, id);
        renderAll();
        showToast('Formação removida da base local.', 'ok');
      });
    });
  }

  function renderAll() {
    renderViewHeader();
    renderPeriodControls();
    renderLgpdBadge();

    const filtered = Hub.store.filterRecords(state.records, {
      view: state.view,
      period: state.period,
      equipe: state.equipe,
      busca: state.busca
    });

    const metrics = Hub.store.computeMetrics(filtered, state.attendance);

    // KPIs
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

    // Comparativo DDPM vs GTE (apenas na visão consolidada)
    const compareSection = $('axisCompareSection');
    if (state.view === 'consolidado') {
      compareSection.classList.remove('hidden');
      Hub.charts.renderAxisComparison(compareSection, metrics, (axis) => {
        state.view = axis;
        state.equipe = 'todas';
        renderAll();
      });
      $('monthlyChartSubtitle').textContent = 'Comparação mês a mês entre DDPM Pedagógica (GFC e equipes) e GTE (TE).';
      $('monthlyChartLegend').innerHTML = `
        <span><i class="nav-dot dot-ddpm"></i>DDPM Pedagógica</span>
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
        : `<span><i class="nav-dot dot-ddpm"></i>DDPM • Formação Pedagógica</span>`;
    }

    Hub.charts.renderMonthlyChart($('monthlyChartContainer'), metrics.monthly, state.view);
    Hub.charts.renderAudienceChart($('audienceChartContainer'), metrics.publicoTotals);
    Hub.charts.renderRankingList($('placesRankingContainer'), metrics.topLocais, { limit: 7 });
    Hub.charts.renderRankingList($('trainersRankingContainer'), metrics.topFormadores, { limit: 7 });
    renderTable(filtered);
  }

  /* ------------------- Modal: Cadastro / Edição ------------------- */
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
    $('fData').value = (record && record.data) || new Date().toISOString().slice(0, 10);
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
    const data = $('fData').value || new Date().toISOString().slice(0, 10);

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

    // Envio automático para o Google Planilhas se ativado
    if (state.settings.autoSyncPush && state.settings.sheetsUrl) {
      try {
        await Hub.importers.pushRecordsToGoogleEndpoint(
          state.settings.sheetsUrl,
          state.settings.sheetsToken,
          [payload]
        );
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
        openFormationModal(result.draft, {
          isNewDraft: true,
          customTitle: 'Revisar Formação (Totais Anonimizados)'
        });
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
        <td><span class="badge ${r.eixo === 'gte_te' ? 'badge-gte' : 'badge-ddpm'}">${r.eixo === 'gte_te' ? 'GTE' : 'DDPM'}</span></td>
        <td>${escapeHtml(r.titulo)}</td>
        <td>${escapeHtml(r.local)}</td>
        <td class="num-col">${formatNumber(r.total_participantes)}</td>
      </tr>
    `).join('');

    area.innerHTML = `
      ${piiWarning}
      <div class="callout callout-ok" style="margin-bottom:0.65rem;">
        <strong>Prévia pronta (${escapeHtml(sourceLabel)}):</strong>
        <span>${formatNumber(records.length)} formação(ões) • ${formatNumber(ddpmCount)} DDPM Pedagógica • ${formatNumber(gteCount)} GTE (TE) • <strong>${formatNumber(totalPart)} participações</strong>${anonCount > 0 ? ` • ${formatNumber(anonCount)} presença(s) anonimizada(s) para Cursistas Únicos` : ''}.</span>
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
      openFormationModal(d, {
        isNewDraft: true,
        customTitle: 'Revisar Dados Extraídos (Word/PDF)'
      });
    });
  }

  /* ------------------- Modal: Segurança & LGPD ------------------- */
  function openSecurityModal() {
    const audit = Hub.lgpd.auditRecordsForPII(state.records);
    const checklist = $('lgpdChecklist');
    const items = [
      { ok: true, text: 'Arquitetura Zero PHP: processamento ocorre localmente no navegador do usuário.' },
      { ok: audit.compliant, text: audit.compliant ? 'Base atual auditada: nenhum CPF, e-mail ou coluna pessoal detectada.' : `Atenção: ${audit.issues} possível(is) padrão(ões) sensível(is) detectado(s) — revise os textos.` },
      { ok: true, text: 'Listas de presença nominais ficam restritas na aba Frequencia_Lista do Google Drive; ao HUB chegam apenas totais e hashes anônimos irreversíveis.' },
      { ok: true, text: 'Backup SQLite (.sqlite) grava somente totais estatísticos e hashes anônimos por eixo, equipe, local e perfil.' },
      { ok: Boolean(state.settings.sheetsUrl), text: state.settings.sheetsUrl ? 'Sincronização Google Planilhas configurada.' : 'Sincronização Google Planilhas ainda não configurada (rodando em modo local).' }
    ];

    checklist.innerHTML = items.map((i) => `
      <li>
        <span aria-hidden="true">${i.ok ? '✅' : '⚠️'}</span>
        <span>${escapeHtml(i.text)}</span>
      </li>
    `).join('');

    $('cfgEmailHint').value = state.settings.googleClientEmailHint || '';
    openDialog('modalSecurity');
  }

  function updateBackupStatusText() {
    const parts = [
      `${formatNumber(state.records.length)} formação(ões)`,
      `${formatNumber(state.attendance.length)} presença(s) anonimizada(s) na base local.`
    ];
    if (state.settings.lastBackupAt) {
      parts.push(`Último backup: ${new Date(state.settings.lastBackupAt).toLocaleString('pt-BR')}.`);
    }
    if (state.settings.lastSyncAt) {
      parts.push(`Último sync Google: ${new Date(state.settings.lastSyncAt).toLocaleString('pt-BR')}.`);
    }
    $('backupStatusText').textContent = parts.join(' ');
  }

  /* ------------------- Bind de Eventos ------------------- */
  function bindEvents() {
    document.querySelectorAll('[data-view-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.view = btn.getAttribute('data-view-btn');
        state.equipe = 'todas';
        setSidebarOpen(false);
        renderAll();
      });
    });

    $('btnMobileMenu').addEventListener('click', () => setSidebarOpen(true));
    $('btnCloseSidebar').addEventListener('click', () => setSidebarOpen(false));
    $('sidebarBackdrop').addEventListener('click', () => setSidebarOpen(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('sidebar-open')) {
        setSidebarOpen(false);
      }
    });

    // Filtros de período
    $('filterPeriodType').addEventListener('change', (e) => {
      state.period.type = e.target.value;
      renderAll();
    });
    $('filterYear').addEventListener('change', (e) => {
      state.period.year = e.target.value;
      renderAll();
    });
    $('filterSub').addEventListener('change', (e) => {
      const val = e.target.value;
      if (state.period.type === 'mensal') state.period.month = val;
      if (state.period.type === 'bimestral') state.period.bimester = val;
      if (state.period.type === 'trimestral') state.period.trimester = val;
      if (state.period.type === 'semestral') state.period.semester = val;
      renderAll();
    });
    $('filterStartDate').addEventListener('change', (e) => {
      state.period.startDate = e.target.value;
      renderAll();
    });
    $('filterEndDate').addEventListener('change', (e) => {
      state.period.endDate = e.target.value;
      renderAll();
    });

    $('filterTeam').addEventListener('change', (e) => {
      state.equipe = e.target.value;
      renderAll();
    });
    $('filterSearch').addEventListener('input', (e) => {
      state.busca = e.target.value;
      renderAll();
    });
    $('btnResetFilters').addEventListener('click', () => {
      state.period.type = 'todos';
      state.period.startDate = '';
      state.period.endDate = '';
      state.equipe = 'todas';
      state.busca = '';
      $('filterSearch').value = '';
      renderAll();
    });

    // Tema (painel e portal)
    const toggleTheme = () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    };
    $('btnThemeToggle').addEventListener('click', toggleTheme);
    $('btnPortalThemeToggle').addEventListener('click', toggleTheme);

    // Portal & Gate de acesso por gerência
    $('btnPortalLgpdInfo').addEventListener('click', openSecurityModal);
    $('btnExitToPortal').addEventListener('click', lockAndReturnToPortal);
    $('btnNavExitPortal').addEventListener('click', lockAndReturnToPortal);

    document.querySelectorAll('[data-gate-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchGateTab(btn.getAttribute('data-gate-tab')));
    });

    $('btnGateConnectGoogle').addEventListener('click', async () => {
      const ger = getGerenciaById(state.gateGerenciaId);
      if (!ger) return;
      const email = $('gateEmail').value.trim();
      const url = $('gateSheetsUrl').value.trim();
      const token = $('gateSheetsToken').value.trim();

      if (!url) {
        setGateFeedback('Informe a URL do Web App (Google Apps Script) ou altere para a aba "Modo Local (Offline / Testes)".');
        return;
      }

      const btn = $('btnGateConnectGoogle');
      const prevText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Verificando...';
      setGateFeedback('');

      try {
        const res = await Hub.importers.syncFromGoogleEndpoint(url, token, ger.id);
        state.settings = Hub.store.saveSettings({
          sheetsUrl: url,
          sheetsToken: token,
          googleClientEmailHint: email || state.settings.googleClientEmailHint,
          lastSyncAt: new Date().toISOString()
        });
        state.records = await Hub.store.mergeRecords(state.records, res.records || [], 'replace');
        if (Array.isArray(res.presencasAnonimas)) {
          state.attendance = await Hub.store.saveAttendance(res.presencasAnonimas);
        }
        closeDialog('modalAccessGate');
        await enterGerenciaSession({ gerenciaId: ger.id, mode: 'google', email });
        showToast(`Acesso autorizado! Painel ${ger.sigla} sincronizado com o Google Planilhas.`, 'ok');
      } catch (err) {
        setGateFeedback(err.message || 'Não foi possível validar o acesso no Google Planilhas.');
      } finally {
        btn.disabled = false;
        btn.textContent = prevText;
      }
    });

    $('btnGateEnterLocal').addEventListener('click', async () => {
      const ger = getGerenciaById(state.gateGerenciaId);
      if (!ger) return;
      const localUser = $('gateLocalUser').value.trim();
      if (localUser) {
        state.settings = Hub.store.saveSettings({ googleClientEmailHint: localUser });
      }
      closeDialog('modalAccessGate');
      await enterGerenciaSession({ gerenciaId: ger.id, mode: 'local', email: localUser });
      showToast(`Painel ${ger.sigla} aberto em Modo Local.`, 'ok');
    });

    $('btnPrintReport').addEventListener('click', () => global.print());

    const triggerNew = () => {
      setSidebarOpen(false);
      openFormationModal(null);
    };
    const triggerImport = () => {
      setSidebarOpen(false);
      resetImportPreview();
      $('gsheetsUrl').value = state.settings.sheetsUrl || '';
      $('gsheetsToken').value = state.settings.sheetsToken || '';
      $('gsheetsAutoPush').checked = Boolean(state.settings.autoSyncPush);
      openDialog('modalImport');
    };
    const triggerBackup = () => {
      setSidebarOpen(false);
      updateBackupStatusText();
      openDialog('modalBackup');
    };

    $('btnTopNew').addEventListener('click', triggerNew);
    $('btnNavNew').addEventListener('click', triggerNew);
    $('btnNavImport').addEventListener('click', triggerImport);
    $('btnTableImport').addEventListener('click', triggerImport);
    $('btnDemoImport').addEventListener('click', triggerImport);
    $('btnNavBackup').addEventListener('click', triggerBackup);
    $('btnNavSecurity').addEventListener('click', () => {
      setSidebarOpen(false);
      openSecurityModal();
    });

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
      const ok = global.confirm('Remover os exemplos fictícios e iniciar sua base limpa? (Você pode recarregá-los depois em Backup SQLite.)');
      if (!ok) return;
      Hub.store.saveSettings({ demoCleared: true, demoLoaded: false });
      state.records = await Hub.store.saveAll([]);
      state.attendance = await Hub.store.saveAttendance([]);
      renderAll();
      showToast('Exemplos removidos. Base pronta para seus dados reais!', 'ok');
    });

    document.querySelectorAll('[data-import-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchImportTab(btn.getAttribute('data-import-tab'));
        resetImportPreview();
      });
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
    ['dragenter', 'dragover'].forEach((ev) => {
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.remove('is-dragover');
      });
    });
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

    // Google Sheets Sync (Leitura + Gravação)
    $('btnSaveGoogleConfig').addEventListener('click', () => {
      state.settings = Hub.store.saveSettings({
        sheetsUrl: $('gsheetsUrl').value.trim(),
        sheetsToken: $('gsheetsToken').value.trim(),
        autoSyncPush: $('gsheetsAutoPush').checked
      });
      renderViewHeader();
      showToast('Configuração do Google Planilhas salva localmente.', 'ok');
    });

    $('btnSyncGoogleNow').addEventListener('click', async () => {
      const url = $('gsheetsUrl').value.trim();
      const token = $('gsheetsToken').value.trim();
      const gerId = state.session ? state.session.gerenciaId : '';
      try {
        showToast('Consultando Google Planilhas...', '');
        const res = await Hub.importers.syncFromGoogleEndpoint(url, token, gerId);
        state.settings = Hub.store.saveSettings({
          sheetsUrl: url,
          sheetsToken: token,
          autoSyncPush: $('gsheetsAutoPush').checked,
          lastSyncAt: new Date().toISOString()
        });
        renderImportResult(res, 'Google Planilhas');
      } catch (err) {
        showToast(err.message || 'Erro ao sincronizar com Google Planilhas.', 'error');
      }
    });

    $('btnPushGoogleNow').addEventListener('click', async () => {
      const url = $('gsheetsUrl').value.trim();
      const token = $('gsheetsToken').value.trim();
      const gerId = state.session ? state.session.gerenciaId : '';
      if (state.records.length === 0) {
        showToast('Não há formações locais para enviar.', 'warn');
        return;
      }
      try {
        showToast(`Enviando ${state.records.length} formação(ões) para o Google Planilhas...`, '');
        const res = await Hub.importers.pushRecordsToGoogleEndpoint(url, token, state.records, gerId);
        state.settings = Hub.store.saveSettings({
          sheetsUrl: url,
          sheetsToken: token,
          lastSyncAt: new Date().toISOString()
        });
        showToast(`Planilha atualizada! Inseridas: ${res.inserted || 0} • Atualizadas: ${res.updated || 0}.`, 'ok');
      } catch (err) {
        showToast(err.message || 'Falha ao enviar para o Google Planilhas.', 'error');
      }
    });

    // Confirmar importação em lote
    $('btnConfirmImport').addEventListener('click', async () => {
      if (!state.pendingImport || state.pendingImport.length === 0) return;
      const mode = $('importMergeMode').value || 'merge';
      state.records = await Hub.store.mergeRecords(state.records, state.pendingImport, mode);
      if (state.pendingAttendance) {
        state.attendance = await Hub.store.saveAttendance(state.pendingAttendance);
      }
      const count = state.pendingImport.length;
      resetImportPreview();
      closeDialog('modalImport');
      renderAll();
      showToast(`${formatNumber(count)} formação(ões) importada(s) com segurança!`, 'ok');
    });

    // Backup SQLite & Exportações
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
        const replace = global.confirm(
          `Foram encontrados ${res.records.length} registro(s) no arquivo "${file.name}".\n\nOK = Substituir base atual\nCancelar = Mesclar com a base atual`
        );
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
      updateBackupStatusText();
      renderAll();
      showToast('Dados demonstrativos recarregados.', 'ok');
    });

    $('btnWipeAllData').addEventListener('click', async () => {
      const ok = global.confirm('Tem certeza que deseja zerar TODA a base local deste navegador? Exporte um backup SQLite ou JSON antes se quiser guardar.');
      if (!ok) return;
      Hub.store.saveSettings({ demoCleared: true, demoLoaded: false });
      state.records = await Hub.store.saveAll([]);
      state.attendance = await Hub.store.saveAttendance([]);
      updateBackupStatusText();
      closeDialog('modalBackup');
      renderAll();
      showToast('Base local zerada.', 'ok');
    });

    $('btnSaveSecurityConfig').addEventListener('click', () => {
      state.settings = Hub.store.saveSettings({
        googleClientEmailHint: $('cfgEmailHint').value.trim()
      });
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
      if (choice && choice.outcome === 'accepted') {
        showToast('HUB instalado como aplicativo no dispositivo!', 'ok');
      }
      state.deferredInstallPrompt = null;
      $('btnInstallPwa').hidden = true;
    });
  }

  /* ------------------------- Inicialização ------------------------- */
  async function init() {
    applyTheme(state.settings.theme || 'light');
    renderPortal();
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
    } catch (err) {
      state.records = [];
      state.attendance = [];
      showToast('Não foi possível acessar o armazenamento local. Iniciando vazio.', 'warn');
    }

    // Só abre o painel automaticamente se já houver sessão ativa nesta aba (ex.: F5)
    const savedSession = loadSession();
    if (savedSession) {
      await enterGerenciaSession(savedSession);
    } else {
      $('appShell').hidden = true;
      $('portalScreen').hidden = false;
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
