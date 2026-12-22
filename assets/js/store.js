/* ==========================================================================
   HUB DDPM & GTE — Persistência Local (IndexedDB + fallback localStorage)
   Filtros de Período (Mensal, Bimestral, Trimestral, Semestral, Anual, Livre)
   e Motor de Frequência / Cursistas Únicos (Anonimizados LGPD)
   ========================================================================== */
(function (global) {
  'use strict';

  const Hub = (global.HubDDPM = global.HubDDPM || {});
  const { AUDIENCE_KEYS } = Hub.constants || {
    AUDIENCE_KEYS: ['professores', 'pedagogos', 'gestores', 'tecnicos_adm', 'estudantes', 'comunidade_outros']
  };

  const DB_NAME = 'HubDDPM_GTE_DB';
  const DB_VERSION = 2;
  const STORE_NAME = 'formacoes';
  const STORE_PRESENCAS = 'presencas_anonimas';
  const LS_DATA_KEY = 'hub_ddpm_gte_formacoes_v1';
  const LS_PRESENCAS_KEY = 'hub_ddpm_gte_presencas_v1';
  const LS_SETTINGS_KEY = 'hub_ddpm_gte_settings_v1';

  const DEFAULT_SETTINGS = {
    theme: 'light',
    demoLoaded: false,
    demoCleared: false,
    sheetsUrl: '',
    sheetsToken: '',
    autoSyncPush: false,
    googleClientEmailHint: '',
    lastSyncAt: '',
    lastBackupAt: ''
  };

  /* Dados demonstrativos distribuídos ao longo de 2026 (zero dados pessoais reais) */
  function buildDemoRecords() {
    const raw = [
      // 1º Bimestre / 1º Trimestre / 1º Semestre
      {
        id: 'demo_01',
        mes_referencia: '2026-01',
        data: '2026-01-28',
        eixo: 'ddpm_pedagogica',
        equipe: 'GFC — Gerência de Formação Continuada',
        titulo: 'Jornada Pedagógica de Abertura do Ano Letivo',
        local: 'Auditório DDPM',
        formador: 'Equipe GFC (Núcleo Alfabetização)',
        carga_horaria: 8,
        inscritos: 110,
        publico: { professores: 68, pedagogos: 18, gestores: 10, tecnicos_adm: 4, estudantes: 0, comunidade_outros: 0 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício para validação do painel.'
      },
      {
        id: 'demo_02',
        mes_referencia: '2026-02',
        data: '2026-02-18',
        eixo: 'gte_te',
        equipe: 'GTE / EFEX — Espaços Formativos',
        titulo: 'Oficina de Letramento Digital e Uso Pedagógico de Telas',
        local: 'EFEX Centro',
        formador: 'Equipe GTE — Frente Cultura Digital',
        carga_horaria: 4,
        inscritos: 60,
        publico: { professores: 38, pedagogos: 6, gestores: 4, tecnicos_adm: 2, estudantes: 0, comunidade_outros: 0 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      // 2º Bimestre / 1º-2º Trimestre / 1º Semestre
      {
        id: 'demo_03',
        mes_referencia: '2026-03',
        data: '2026-03-20',
        eixo: 'ddpm_pedagogica',
        equipe: 'Educação Infantil',
        titulo: 'Campos de Experiência e Escuta Sensível na Creche',
        local: 'Polo Formativo Zona Norte',
        formador: 'Equipe DDPM — Educação Infantil',
        carga_horaria: 8,
        inscritos: 85,
        publico: { professores: 52, pedagogos: 11, gestores: 5, tecnicos_adm: 6, estudantes: 0, comunidade_outros: 0 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      {
        id: 'demo_04',
        mes_referencia: '2026-04',
        data: '2026-04-15',
        eixo: 'gte_te',
        equipe: 'GTE / STEAM & Cultura Maker',
        titulo: 'Formação Maker: Prototipagem e Impressão 3D na Escola',
        local: 'Laboratório Maker GTE',
        formador: 'Equipe GTE — Frente STEAM',
        carga_horaria: 8,
        inscritos: 56,
        publico: { professores: 24, pedagogos: 4, gestores: 2, tecnicos_adm: 4, estudantes: 16, comunidade_outros: 0 },
        origem: 'demo',
        observacoes: 'Inclui estudantes monitores no encontro demonstrativo.'
      },
      // 3º Bimestre / 2º Trimestre / 1º Semestre
      {
        id: 'demo_05',
        mes_referencia: '2026-05',
        data: '2026-05-14',
        eixo: 'ddpm_pedagogica',
        equipe: 'Ensino Fundamental — Anos Iniciais',
        titulo: 'Avaliação Diagnóstica e Planejamento por Habilidades',
        local: 'Auditório DDPM',
        formador: 'Equipe GFC (Língua Portuguesa)',
        carga_horaria: 4,
        inscritos: 112,
        publico: { professores: 78, pedagogos: 14, gestores: 6, tecnicos_adm: 0, estudantes: 0, comunidade_outros: 0 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      {
        id: 'demo_06',
        mes_referencia: '2026-06',
        data: '2026-06-18',
        eixo: 'gte_te',
        equipe: 'GTE / Cultura Digital & IA na Educação',
        titulo: 'Inteligência Artificial Generativa na Prática Docente',
        local: 'EFEX Zona Leste',
        formador: 'Equipe GTE — Frente IA & Inovação',
        carga_horaria: 4,
        inscritos: 96,
        publico: { professores: 56, pedagogos: 12, gestores: 10, tecnicos_adm: 4, estudantes: 0, comunidade_outros: 2 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      // 4º Bimestre / 3º Trimestre / 2º Semestre
      {
        id: 'demo_07',
        mes_referencia: '2026-08',
        data: '2026-08-19',
        eixo: 'ddpm_pedagogica',
        equipe: 'Gestão Escolar & Coordenação Pedagógica',
        titulo: 'Liderança Pedagógica e Clima Escolar',
        local: 'Auditório DDPM',
        formador: 'Equipe DDPM — Gestão Escolar',
        carga_horaria: 8,
        inscritos: 115,
        publico: { professores: 12, pedagogos: 34, gestores: 46, tecnicos_adm: 8, estudantes: 0, comunidade_outros: 0 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      // 5º Bimestre / 3º-4º Trimestre / 2º Semestre
      {
        id: 'demo_08',
        mes_referencia: '2026-09',
        data: '2026-09-17',
        eixo: 'gte_te',
        equipe: 'GTE / Robótica & Pensamento Computacional',
        titulo: 'Pensamento Computacional Desplugado e Robótica Educativa',
        local: 'EFEX Centro',
        formador: 'Equipe GTE — Frente STEAM',
        carga_horaria: 8,
        inscritos: 72,
        publico: { professores: 32, pedagogos: 6, gestores: 3, tecnicos_adm: 3, estudantes: 20, comunidade_outros: 0 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      {
        id: 'demo_09',
        mes_referencia: '2026-10',
        data: '2026-10-21',
        eixo: 'ddpm_pedagogica',
        equipe: 'EJA & Educação Inclusiva',
        titulo: 'Desenho Universal para Aprendizagem (DUA) em Sala',
        local: 'Polo Formativo Zona Sul',
        formador: 'Equipe DDPM — Educação Inclusiva',
        carga_horaria: 6,
        inscritos: 105,
        publico: { professores: 60, pedagogos: 16, gestores: 7, tecnicos_adm: 5, estudantes: 0, comunidade_outros: 6 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      // 6º Bimestre / 4º Trimestre / 2º Semestre
      {
        id: 'demo_10',
        mes_referencia: '2026-11',
        data: '2026-11-12',
        eixo: 'ddpm_pedagogica',
        equipe: 'GFC — Gerência de Formação Continuada',
        titulo: 'Seminário de Socialização de Boas Práticas Pedagógicas',
        local: 'Auditório DDPM',
        formador: 'Equipe GFC (Núcleo Alfabetização)',
        carga_horaria: 8,
        inscritos: 170,
        publico: { professores: 92, pedagogos: 24, gestores: 18, tecnicos_adm: 6, estudantes: 0, comunidade_outros: 10 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      {
        id: 'demo_11',
        mes_referencia: '2026-12',
        data: '2026-12-03',
        eixo: 'gte_te',
        equipe: 'GTE / Recursos & Plataformas Digitais',
        titulo: 'Planejamento de Fluxos Digitais e Proteção de Dados (LGPD)',
        local: 'EFEX Centro',
        formador: 'Equipe GTE — Frente Cultura Digital',
        carga_horaria: 4,
        inscritos: 80,
        publico: { professores: 28, pedagogos: 14, gestores: 16, tecnicos_adm: 12, estudantes: 0, comunidade_outros: 0 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      },
      {
        id: 'demo_12',
        mes_referencia: '2026-12',
        data: '2026-12-10',
        eixo: 'gte_te',
        equipe: 'GTE / EFEX — Espaços Formativos',
        titulo: 'Oficina Integrada de Mídias Escolares e Audiovisual',
        local: 'Laboratório Maker GTE',
        formador: 'Equipe GTE — Frente IA & Inovação',
        carga_horaria: 6,
        inscritos: 64,
        publico: { professores: 26, pedagogos: 5, gestores: 3, tecnicos_adm: 4, estudantes: 14, comunidade_outros: 4 },
        origem: 'demo',
        observacoes: 'Registro demonstrativo fictício.'
      }
    ];

    return raw.map((r) => Hub.lgpd.validateAggregatedRecord(r, 'demo'));
  }

  /* Gera hashes anônimos fictícios com recorrência realista para demonstrar Cursistas Únicos */
  function buildDemoAnonymousAttendance(records) {
    const list = records || buildDemoRecords();
    const poolSize = 260;
    const out = [];
    list.forEach((rec, rIdx) => {
      const count = rec.total_participantes || 0;
      const startOffset = (rIdx * 37) % poolSize;
      for (let i = 0; i < count; i += 1) {
        const idx = (startOffset + i) % poolSize;
        out.push({
          id_formacao: rec.id,
          data: rec.data,
          eixo: rec.eixo,
          hash_cursista: `demo_h${String(idx + 1).padStart(3, '0')}`
        });
      }
    });
    return out;
  }

  /* ----------------------- Configurações ----------------------- */
  function loadSettings() {
    try {
      if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
      const raw = localStorage.getItem(LS_SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch (_) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(partial) {
    const merged = { ...loadSettings(), ...(partial || {}) };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(merged));
      }
    } catch (_) {
      // ignora erro de quota
    }
    return merged;
  }

  /* ----------------------- IndexedDB Helper ----------------------- */
  let _idbPromise = null;
  function openDB() {
    if (_idbPromise) return _idbPromise;
    _idbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB indisponível'));
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Tempo limite ao abrir IndexedDB'));
        }
      }, 900);

      let req;
      try {
        req = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        clearTimeout(timer);
        reject(err);
        return;
      }

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PRESENCAS)) {
          db.createObjectStore(STORE_PRESENCAS, { autoIncrement: true });
        }
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(req.result);
        }
      };
      req.onerror = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(req.error || new Error('Falha ao abrir IndexedDB'));
        }
      };
      req.onblocked = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(new Error('IndexedDB bloqueado'));
        }
      };
    });
    return _idbPromise;
  }

  async function idbGetAll(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbReplaceAll(storeName, items) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      items.forEach((item) => store.put(item));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  function lsGetJson(key) {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function lsSaveJson(key, data) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(data));
      }
    } catch (_) {
      // ignora erro de quota
    }
  }

  let _storageEngine = 'indexeddb';
  function getStorageEngine() {
    return _storageEngine;
  }

  async function loadAll() {
    let records = [];
    try {
      records = await idbGetAll(STORE_NAME);
      _storageEngine = 'indexeddb';
    } catch (_) {
      records = lsGetJson(LS_DATA_KEY);
      _storageEngine = 'localstorage';
    }

    const settings = loadSettings();
    if (records.length === 0 && !settings.demoCleared && !settings.demoLoaded) {
      records = buildDemoRecords();
      await saveAll(records);
      await saveAttendance(buildDemoAnonymousAttendance(records));
      saveSettings({ demoLoaded: true });
    }

    return sortRecords(records.map((r) => Hub.lgpd.validateAggregatedRecord(r, r.origem)));
  }

  async function loadAttendance() {
    let list = [];
    try {
      list = await idbGetAll(STORE_PRESENCAS);
    } catch (_) {
      list = lsGetJson(LS_PRESENCAS_KEY);
    }
    const settings = loadSettings();
    if (list.length === 0 && settings.demoLoaded && !settings.demoCleared) {
      list = buildDemoAnonymousAttendance(buildDemoRecords());
      await saveAttendance(list);
    }
    return list
      .map((item) => Hub.lgpd.validateAnonymousAttendance(item))
      .filter(Boolean);
  }

  async function saveAttendance(items) {
    const clean = (items || [])
      .map((item) => Hub.lgpd.validateAnonymousAttendance(item))
      .filter(Boolean);
    try {
      await idbReplaceAll(STORE_PRESENCAS, clean);
    } catch (_) {
      // fallback abaixo
    }
    lsSaveJson(LS_PRESENCAS_KEY, clean);
    return clean;
  }

  async function saveAll(records) {
    const sanitized = sortRecords(
      (records || []).map((r) => Hub.lgpd.validateAggregatedRecord(r, r.origem))
    );
    try {
      await idbReplaceAll(STORE_NAME, sanitized);
      _storageEngine = 'indexeddb';
    } catch (_) {
      _storageEngine = 'localstorage';
    }
    lsSaveJson(LS_DATA_KEY, sanitized);
    return sanitized;
  }

  async function upsertRecord(existingRecords, record) {
    const clean = Hub.lgpd.validateAggregatedRecord({
      ...record,
      atualizado_em: new Date().toISOString()
    }, record.origem || 'manual');

    const idx = existingRecords.findIndex((item) => item.id === clean.id);
    const next = existingRecords.slice();
    if (idx >= 0) {
      next[idx] = clean;
    } else {
      next.push(clean);
    }
    return saveAll(next);
  }

  async function deleteRecord(existingRecords, id) {
    const next = existingRecords.filter((item) => item.id !== id);
    return saveAll(next);
  }

  async function mergeRecords(existingRecords, incomingRecords, mode) {
    const sanitizedIncoming = (incomingRecords || []).map((r) =>
      Hub.lgpd.validateAggregatedRecord(r, r.origem || 'excel_csv')
    );
    if (mode === 'replace') {
      saveSettings({ demoCleared: true, demoLoaded: false });
      return saveAll(sanitizedIncoming);
    }
    const map = new Map();
    existingRecords.forEach((r) => map.set(r.id, r));
    sanitizedIncoming.forEach((r) => map.set(r.id, r));
    if (sanitizedIncoming.length > 0) {
      saveSettings({ demoCleared: true });
    }
    return saveAll(Array.from(map.values()));
  }

  function sortRecords(records) {
    return (records || []).slice().sort((a, b) => {
      if (a.data !== b.data) return a.data < b.data ? 1 : -1;
      return String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR');
    });
  }

  /* ----------------------- Períodos & Filtros ----------------------- */
  function lastDayOfMonth(year, month1Based) {
    return String(new Date(Date.UTC(Number(year), Number(month1Based), 0)).getUTCDate()).padStart(2, '0');
  }

  function getDateRangeForPeriod(period) {
    if (!period || !period.type || period.type === 'todos') {
      return { start: null, end: null, label: 'Todos os períodos' };
    }

    const year = String(period.year || new Date().getFullYear());
    const pad = (m) => String(m).padStart(2, '0');

    if (period.type === 'mensal') {
      const m = Number(period.month || 1);
      return {
        start: `${year}-${pad(m)}-01`,
        end: `${year}-${pad(m)}-${lastDayOfMonth(year, m)}`,
        label: Hub.utils ? Hub.utils.formatMonthLabel(`${year}-${pad(m)}`, true) : `${pad(m)}/${year}`
      };
    }

    if (period.type === 'bimestral') {
      const b = Math.min(6, Math.max(1, Number(period.bimester || 1)));
      const sm = (b - 1) * 2 + 1;
      const em = sm + 1;
      return {
        start: `${year}-${pad(sm)}-01`,
        end: `${year}-${pad(em)}-${lastDayOfMonth(year, em)}`,
        label: `${b}º Bimestre / ${year} (${pad(sm)} a ${pad(em)})`
      };
    }

    if (period.type === 'trimestral') {
      const t = Math.min(4, Math.max(1, Number(period.trimester || 1)));
      const sm = (t - 1) * 3 + 1;
      const em = sm + 2;
      return {
        start: `${year}-${pad(sm)}-01`,
        end: `${year}-${pad(em)}-${lastDayOfMonth(year, em)}`,
        label: `${t}º Trimestre / ${year} (${pad(sm)} a ${pad(em)})`
      };
    }

    if (period.type === 'semestral') {
      const s = Number(period.semester || 1) === 2 ? 2 : 1;
      const sm = s === 1 ? 1 : 7;
      const em = s === 1 ? 6 : 12;
      return {
        start: `${year}-${pad(sm)}-01`,
        end: `${year}-${pad(em)}-${lastDayOfMonth(year, em)}`,
        label: `${s}º Semestre / ${year}`
      };
    }

    if (period.type === 'anual') {
      return {
        start: `${year}-01-01`,
        end: `${year}-12-31`,
        label: `Ano de ${year}`
      };
    }

    if (period.type === 'personalizado') {
      const start = period.startDate || null;
      const end = period.endDate || null;
      if (start && end) {
        const sBR = Hub.utils ? Hub.utils.formatDateBR(start) : start;
        const eBR = Hub.utils ? Hub.utils.formatDateBR(end) : end;
        return { start, end, label: `De ${sBR} até ${eBR}` };
      }
      if (start) {
        return { start, end: null, label: `A partir de ${Hub.utils ? Hub.utils.formatDateBR(start) : start}` };
      }
      if (end) {
        return { start: null, end, label: `Até ${Hub.utils ? Hub.utils.formatDateBR(end) : end}` };
      }
      return { start: null, end: null, label: 'Datas personalizadas (aberto)' };
    }

    return { start: null, end: null, label: 'Todos os períodos' };
  }

  function filterRecords(records, { view, mes, period, equipe, busca } = {}) {
    const normQuery = Hub.utils ? Hub.utils.normalizeText(busca) : String(busca || '').toLowerCase().trim();
    const range = period ? getDateRangeForPeriod(period) : null;

    return (records || []).filter((rec) => {
      if (view && view !== 'consolidado' && rec.eixo !== view) return false;
      if (range) {
        if (range.start && rec.data < range.start) return false;
        if (range.end && rec.data > range.end) return false;
      } else if (mes && mes !== 'todos' && rec.mes_referencia !== mes) {
        return false;
      }
      if (equipe && equipe !== 'todas' && rec.equipe !== equipe) return false;
      if (normQuery) {
        const hay = Hub.utils
          ? Hub.utils.normalizeText(`${rec.titulo} ${rec.local} ${rec.formador} ${rec.equipe} ${rec.observacoes}`)
          : `${rec.titulo} ${rec.local} ${rec.formador} ${rec.equipe}`.toLowerCase();
        if (!hay.includes(normQuery)) return false;
      }
      return true;
    });
  }

  function computeMetrics(records, anonymousAttendance) {
    const list = Array.isArray(records) ? records : [];
    const formacaoIds = new Set(list.map((r) => r.id));

    const publicoTotals = {};
    AUDIENCE_KEYS.forEach((k) => { publicoTotals[k] = 0; });

    const byAxis = {
      ddpm_pedagogica: { formacoes: 0, participantes: 0, horas: 0, inscritos: 0, presentesComInscritos: 0, taxaFrequencia: null },
      gte_te: { formacoes: 0, participantes: 0, horas: 0, inscritos: 0, presentesComInscritos: 0, taxaFrequencia: null }
    };

    const monthMap = new Map();
    const localMap = new Map();
    const formadorMap = new Map();
    const equipeMap = new Map();

    let totalParticipantes = 0;
    let totalHoras = 0;
    let totalInscritos = 0;
    let presentesComInscritos = 0;

    list.forEach((rec) => {
      const part = Number(rec.total_participantes) || 0;
      const horas = Number(rec.carga_horaria) || 0;
      const inscr = Number(rec.inscritos) || 0;

      totalParticipantes += part;
      totalHoras += horas;

      const axisBucket = rec.eixo === 'gte_te' ? byAxis.gte_te : byAxis.ddpm_pedagogica;
      axisBucket.formacoes += 1;
      axisBucket.participantes += part;
      axisBucket.horas += horas;

      if (inscr > 0) {
        totalInscritos += inscr;
        presentesComInscritos += part;
        axisBucket.inscritos += inscr;
        axisBucket.presentesComInscritos += part;
      }

      AUDIENCE_KEYS.forEach((k) => {
        publicoTotals[k] += Number(rec.publico && rec.publico[k]) || 0;
      });

      const ym = rec.mes_referencia || 'sem-data';
      if (!monthMap.has(ym)) {
        monthMap.set(ym, {
          mes: ym,
          ddpm_pedagogica: 0,
          gte_te: 0,
          total: 0,
          formacoes_ddpm: 0,
          formacoes_gte: 0,
          formacoes: 0
        });
      }
      const mEntry = monthMap.get(ym);
      mEntry.total += part;
      mEntry.formacoes += 1;
      if (rec.eixo === 'gte_te') {
        mEntry.gte_te += part;
        mEntry.formacoes_gte += 1;
      } else {
        mEntry.ddpm_pedagogica += part;
        mEntry.formacoes_ddpm += 1;
      }

      const locKey = (rec.local || 'Não informado').trim();
      if (!localMap.has(locKey)) {
        localMap.set(locKey, { name: locKey, formacoes: 0, participantes: 0, eixos: new Set() });
      }
      const lEntry = localMap.get(locKey);
      lEntry.formacoes += 1;
      lEntry.participantes += part;
      lEntry.eixos.add(rec.eixo);

      const formKey = (rec.formador || 'Equipe Institucional').trim();
      if (!formadorMap.has(formKey)) {
        formadorMap.set(formKey, { name: formKey, formacoes: 0, participantes: 0, eixos: new Set() });
      }
      const fEntry = formadorMap.get(formKey);
      fEntry.formacoes += 1;
      fEntry.participantes += part;
      fEntry.eixos.add(rec.eixo);

      const eqKey = (rec.equipe || 'Não especificada').trim();
      if (!equipeMap.has(eqKey)) {
        equipeMap.set(eqKey, { name: eqKey, formacoes: 0, participantes: 0, eixos: new Set() });
      }
      const eEntry = equipeMap.get(eqKey);
      eEntry.formacoes += 1;
      eEntry.participantes += part;
      eEntry.eixos.add(rec.eixo);
    });

    // Taxa média de frequência ponderada (presentes / inscritos)
    const calcRate = (pres, inscr) => (inscr > 0 ? Math.round((pres / inscr) * 1000) / 10 : null);
    byAxis.ddpm_pedagogica.taxaFrequencia = calcRate(byAxis.ddpm_pedagogica.presentesComInscritos, byAxis.ddpm_pedagogica.inscritos);
    byAxis.gte_te.taxaFrequencia = calcRate(byAxis.gte_te.presentesComInscritos, byAxis.gte_te.inscritos);

    // Cursistas únicos via hashes anônimos (LGPD)
    let cursistasUnicos = null;
    if (Array.isArray(anonymousAttendance) && anonymousAttendance.length > 0 && list.length > 0) {
      const uniqueSet = new Set();
      anonymousAttendance.forEach((p) => {
        if (!p || !p.hash_cursista) return;
        if (p.id_formacao && formacaoIds.has(p.id_formacao)) {
          uniqueSet.add(p.hash_cursista);
        }
      });
      if (uniqueSet.size > 0) {
        cursistasUnicos = uniqueSet.size;
      }
    }

    const monthly = Array.from(monthMap.values()).sort((a, b) => (a.mes < b.mes ? -1 : 1));
    const serializeRanking = (map) =>
      Array.from(map.values())
        .map((item) => ({ ...item, eixos: Array.from(item.eixos) }))
        .sort((a, b) => b.participantes - a.participantes || b.formacoes - a.formacoes);

    return {
      totalFormacoes: list.length,
      totalParticipantes,
      totalInscritos,
      presentesComInscritos,
      taxaFrequenciaMedia: calcRate(presentesComInscritos, totalInscritos),
      cursistasUnicos,
      totalHoras: Math.round(totalHoras * 10) / 10,
      mediaParticipantes: list.length > 0 ? Math.round(totalParticipantes / list.length) : 0,
      locaisUnicos: localMap.size,
      formadoresUnicos: formadorMap.size,
      equipesUnicas: equipeMap.size,
      byAxis,
      publicoTotals,
      monthly,
      topLocais: serializeRanking(localMap),
      topFormadores: serializeRanking(formadorMap),
      topEquipes: serializeRanking(equipeMap)
    };
  }

  function getAvailableYears(records) {
    const set = new Set();
    (records || []).forEach((r) => {
      const y = String(r.data || r.mes_referencia || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) set.add(y);
    });
    if (set.size === 0) set.add(String(new Date().getFullYear()));
    return Array.from(set).sort((a, b) => (a < b ? 1 : -1));
  }

  function getAvailableMonths(records) {
    const set = new Set((records || []).map((r) => r.mes_referencia).filter(Boolean));
    return Array.from(set).sort((a, b) => (a < b ? 1 : -1));
  }

  function getAvailableTeams(records, view) {
    const set = new Set();
    (records || []).forEach((r) => {
      if (!view || view === 'consolidado' || r.eixo === view) {
        if (r.equipe) set.add(r.equipe);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  Hub.store = {
    DB_NAME,
    buildDemoRecords,
    buildDemoAnonymousAttendance,
    loadSettings,
    saveSettings,
    loadAll,
    saveAll,
    loadAttendance,
    saveAttendance,
    upsertRecord,
    deleteRecord,
    mergeRecords,
    getStorageEngine,
    getDateRangeForPeriod,
    filterRecords,
    computeMetrics,
    getAvailableYears,
    getAvailableMonths,
    getAvailableTeams
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HubDDPM: Hub };
  }
})(typeof window !== 'undefined' ? window : globalThis);
