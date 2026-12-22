/* ==========================================================================
   HUB DDPM & GTE — Utilitários e Motor de Conformidade LGPD (Client-Side)
   Compatível com file://, http(s):// e Node.js (para testes rápidos).
   ========================================================================== */
(function (global) {
  'use strict';

  const Hub = (global.HubDDPM = global.HubDDPM || {});

  const AUDIENCE_KEYS = [
    'professores',
    'pedagogos',
    'gestores',
    'tecnicos_adm',
    'estudantes',
    'comunidade_outros'
  ];

  const AUDIENCE_META = {
    professores: { label: 'Professores', short: 'Prof.' },
    pedagogos: { label: 'Pedagogos / Coordenadores', short: 'Pedag.' },
    gestores: { label: 'Gestores / Diretores', short: 'Gest.' },
    tecnicos_adm: { label: 'Técnicos / Apoio Adm.', short: 'Téc./Adm' },
    estudantes: { label: 'Estudantes', short: 'Estud.' },
    comunidade_outros: { label: 'Comunidade / Outros', short: 'Outros' }
  };

  const AXIS_META = {
    ddpm_pedagogica: {
      id: 'ddpm_pedagogica',
      label: 'GFC • Formação Pedagógica (DDPM)',
      shortLabel: 'GFC Pedagógica',
      description: 'Gerência de Formação Continuada e demais equipes pedagógicas da DDPM',
      teams: [
        'GFC — Gerência de Formação Continuada',
        'Educação Infantil',
        'Ensino Fundamental — Anos Iniciais',
        'Ensino Fundamental — Anos Finais',
        'EJA & Educação Inclusiva',
        'Gestão Escolar & Coordenação Pedagógica',
        'Outras Equipes DDPM'
      ]
    },
    gte_te: {
      id: 'gte_te',
      label: 'GTE • Tecnologia Educacional',
      shortLabel: 'GTE (TE)',
      description: 'Gerência de Tecnologia Educacional — formações em cultura digital, EFEX, STEAM e inovação',
      teams: [
        'GTE / EFEX — Espaços Formativos',
        'GTE / STEAM & Cultura Maker',
        'GTE / Cultura Digital & IA na Educação',
        'GTE / Robótica & Pensamento Computacional',
        'GTE / Recursos & Plataformas Digitais',
        'Outras Frentes GTE'
      ]
    }
  };

  const GERENCIAS = [
    {
      id: 'gfc',
      sigla: 'GFC',
      nome: 'Gerência de Formação Continuada',
      subtitulo: 'Formação Pedagógica • Equipes DDPM',
      descricao: 'Acompanhe formações pedagógicas, locais, formadores, perfis de público e frequência mensal ou por período.',
      view: 'ddpm_pedagogica',
      allowedViews: ['ddpm_pedagogica'],
      themeClass: 'ger-gfc',
      enabled: true
    },
    {
      id: 'gte',
      sigla: 'GTE',
      nome: 'Gerência de Tecnologia Educacional',
      subtitulo: 'Formação em TE • EFEX • STEAM & Cultura Digital',
      descricao: 'Indicadores das oficinas de tecnologia educacional, cultura digital, robótica, IA e espaços maker.',
      view: 'gte_te',
      allowedViews: ['gte_te'],
      themeClass: 'ger-gte',
      enabled: true
    },
    {
      id: 'ddpm_direcao',
      sigla: 'DDPM',
      nome: 'Direção DDPM — Visão Consolidada',
      subtitulo: 'GFC + GTE + futuras gerências',
      descricao: 'Painel executivo consolidado com comparativo entre GFC (Pedagógica) e GTE (Tecnologia Educacional).',
      view: 'consolidado',
      allowedViews: ['consolidado', 'ddpm_pedagogica', 'gte_te'],
      themeClass: 'ger-ddpm',
      enabled: true
    },
    {
      id: 'outras',
      sigla: 'EM BREVE',
      nome: 'Outras Gerências da DDPM',
      subtitulo: 'Expansão modular prevista',
      descricao: 'Espaço reservado para incorporar novas gerências e núcleos da DDPM sem alterar a estrutura do HUB.',
      view: null,
      allowedViews: [],
      themeClass: 'ger-future',
      enabled: false
    }
  ];

  const ALLOWED_ORIGINS = [
    'manual',
    'excel_csv',
    'google_sheets',
    'word_pdf',
    'sqlite_import',
    'demo'
  ];

  const MONTH_NAMES = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
  ];

  const MONTH_FULL_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  /* -------------------------- Utilitários -------------------------- */
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeText(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function toNonNegInt(value) {
    if (value === null || value === undefined || value === '') return 0;
    const cleaned = String(value).replace(/[^\d.,-]/g, '').replace(',', '.');
    const num = Math.floor(Number(cleaned));
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  function toNonNegNumber(value) {
    if (value === null || value === undefined || value === '') return 0;
    const cleaned = String(value).replace(/[^\d.,-]/g, '').replace(',', '.');
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
  }

  function formatNumber(n) {
    const val = Number(n) || 0;
    return val.toLocaleString('pt-BR');
  }

  function formatMonthLabel(ym, full) {
    const match = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
    if (!match) return String(ym || '—');
    const year = match[1];
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex < 0 || monthIndex > 11) return String(ym);
    return full ? `${MONTH_FULL_NAMES[monthIndex]} / ${year}` : `${MONTH_NAMES[monthIndex]}/${year.slice(2)}`;
  }

  function formatDateBR(isoDate) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ''));
    if (!match) return String(isoDate || '—');
    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  function normalizeMonthRef(rawDateOrMonth) {
    const str = String(rawDateOrMonth ?? '').trim();
    if (!str) return '';
    // YYYY-MM ou YYYY-MM-DD
    let m = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?/.exec(str);
    if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}`;
    // DD/MM/YYYY
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
    if (m) return `${m[3]}-${String(m[2]).padStart(2, '0')}`;
    // MM/YYYY
    m = /^(\d{1,2})\/(\d{4})$/.exec(str);
    if (m) return `${m[2]}-${String(m[1]).padStart(2, '0')}`;
    return '';
  }

  function normalizeISODate(rawDate) {
    const str = String(rawDate ?? '').trim();
    if (!str) return '';
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(str);
    if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
    if (m) return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    m = /^(\d{4})-(\d{1,2})$/.exec(str);
    if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}-01`;
    return '';
  }

  function generateId(prefix) {
    const rnd = (global.crypto && typeof global.crypto.randomUUID === 'function')
      ? global.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
    return `${prefix || 'frm'}_${Date.now().toString(36)}_${rnd}`;
  }

  const _scriptPromises = new Map();
  function loadScript(url, globalCheck) {
    try {
      if (typeof globalCheck === 'function' && globalCheck()) {
        return Promise.resolve();
      }
    } catch (_) {
      // continua para carregamento
    }
    if (_scriptPromises.has(url)) return _scriptPromises.get(url);

    const promise = new Promise((resolve, reject) => {
      if (typeof document === 'undefined') {
        reject(new Error('Carregamento dinâmico indisponível fora do navegador.'));
        return;
      }
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => resolve();
      script.onerror = () => {
        _scriptPromises.delete(url);
        reject(new Error(`Não foi possível carregar o recurso externo (${url}). Verifique sua conexão com a internet.`));
      };
      document.head.appendChild(script);
    });

    _scriptPromises.set(url, promise);
    return promise;
  }

  function triggerDownload(content, filename, mimeType) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /* -------------------------- Motor LGPD -------------------------- */
  const PII_COLUMN_PATTERNS = [
    /\bnome\b/,
    /nome completo/,
    /\bparticipante\b/,
    /\bservidor\b/,
    /\baluno\b/,
    /\bdocente nome\b/,
    /\bcpf\b/,
    /\brg\b/,
    /\bcnh\b/,
    /\bemail\b/,
    /e mail/,
    /\btelefone\b/,
    /\bcelular\b/,
    /\bwhatsapp\b/,
    /\bcontato\b/,
    /\bmatricula\b/,
    /\bsiape\b/,
    /\bendereco\b/,
    /\bbairro\b/,
    /\bcep\b/,
    /\bassinatura\b/,
    /\brubrica\b/,
    /\bnascimento\b/,
    /data nasc/,
    /\bmae\b/,
    /\bpai\b/,
    /\bpcd\b/,
    /\bdeficiencia\b/,
    /\bsaude\b/,
    /\blaudo\b/,
    /\bfoto\b/
  ];

  // Exceções explícitas para colunas agregadas que podem conter palavras parecidas
  const SAFE_AGGREGATE_PATTERNS = [
    /total.*participante/,
    /qtd.*participante/,
    /numero.*participante/,
    /participantes$/,
    /nome da formacao/,
    /nome formacao/,
    /nome do curso/,
    /nome curso/,
    /nome da acao/,
    /nome acao/,
    /nome do local/,
    /nome da escola/,
    /nome escola/,
    /nome do formador/,
    /formador/,
    /equipe/
  ];

  function isPIIColumnName(header) {
    const norm = normalizeText(header);
    if (!norm) return false;
    if (SAFE_AGGREGATE_PATTERNS.some((rx) => rx.test(norm))) {
      return false;
    }
    return PII_COLUMN_PATTERNS.some((rx) => rx.test(norm));
  }

  function detectAndStripPII(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        isAttendanceList: false,
        strippedColumns: [],
        keptColumns: [],
        sanitizedRows: []
      };
    }

    const headerSet = new Set();
    rows.forEach((row) => {
      if (row && typeof row === 'object') {
        Object.keys(row).forEach((k) => headerSet.add(k));
      }
    });

    const allHeaders = Array.from(headerSet);
    const strippedColumns = allHeaders.filter((h) => isPIIColumnName(h));
    const keptColumns = allHeaders.filter((h) => !strippedColumns.includes(h));

    const normKept = keptColumns.map((k) => normalizeText(k));
    const hasAggregateSignals = normKept.some((k) =>
      /^(eixo|area|titulo|formacao|curso|acao|total|total participantes|qtd|professores|pedagogos|gestores|carga horaria)$/.test(k) ||
      /total.*participante|titulo|formacao|eixo/.test(k)
    );

    const isAttendanceList = strippedColumns.length > 0 && !hasAggregateSignals;

    const sanitizedRows = rows.map((row) => {
      const clean = {};
      keptColumns.forEach((col) => {
        clean[col] = row ? row[col] : '';
      });
      return clean;
    });

    return {
      isAttendanceList,
      strippedColumns,
      keptColumns,
      sanitizedRows
    };
  }

  function redactSensitiveText(text) {
    let source = String(text ?? '');
    let redactionsCount = 0;

    const patterns = [
      // CPF formatado ou 11 dígitos isolados
      { rx: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, replacement: '[CPF REMOVIDO - LGPD]' },
      // E-mail
      { rx: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, replacement: '[E-MAIL REMOVIDO - LGPD]' },
      // Telefones BR (com DDD)
      { rx: /(?:\+?55\s?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g, replacement: '[TELEFONE REMOVIDO - LGPD]' },
      // RG comum
      { rx: /\bRG\s*:?\s*[\d.\-X]{5,14}\b/gi, replacement: '[RG REMOVIDO - LGPD]' }
    ];

    patterns.forEach(({ rx, replacement }) => {
      source = source.replace(rx, () => {
        redactionsCount += 1;
        return replacement;
      });
    });

    return {
      cleanText: source,
      redactionsCount
    };
  }

  function classifyAudienceRole(rawRole) {
    const norm = normalizeText(rawRole);
    if (!norm) return 'comunidade_outros';

    if (/(professor|professora|docente|educador|regente|instrutor)/.test(norm)) {
      return 'professores';
    }
    if (/(pedagogo|pedagoga|coordenador|coordenadora|supervisor|orientador|assessor pedagog)/.test(norm)) {
      return 'pedagogos';
    }
    if (/(gestor|gestora|diretor|diretora|vice|dirigente|lider|chefe|gerente)/.test(norm)) {
      return 'gestores';
    }
    if (/(tecnico|tecnica|administrativo|adm|secretari|apoio|merendeir|agente|operacional|auxiliar|bibliotec)/.test(norm)) {
      return 'tecnicos_adm';
    }
    if (/(estudante|aluno|aluna|discente|crianca|turma)/.test(norm)) {
      return 'estudantes';
    }
    return 'comunidade_outros';
  }

  function normalizeAxis(rawAxis, rawTeam) {
    const combined = normalizeText(`${rawAxis || ''} ${rawTeam || ''}`);
    if (/(^gte\b|\bgte\b|tecnologia educacional|efex|steam|maker|robotica|cultura digital|ia na educacao|inovacao digital)/.test(combined)) {
      return 'gte_te';
    }
    return 'ddpm_pedagogica';
  }

  function validateAggregatedRecord(rec, defaultOrigin) {
    if (!rec || typeof rec !== 'object') {
      throw new Error('Registro de formação inválido.');
    }

    const eixo = rec.eixo === 'gte_te' || rec.eixo === 'ddpm_pedagogica'
      ? rec.eixo
      : normalizeAxis(rec.eixo || rec.area, rec.equipe);

    const data = normalizeISODate(rec.data) || '';
    const mesReferencia = normalizeMonthRef(rec.mes_referencia || data) || new Date().toISOString().slice(0, 7);
    const dataFinal = data || `${mesReferencia}-01`;

    const publicoInput = rec.publico && typeof rec.publico === 'object' ? rec.publico : rec;
    const publico = {
      professores: toNonNegInt(publicoInput.professores),
      pedagogos: toNonNegInt(publicoInput.pedagogos),
      gestores: toNonNegInt(publicoInput.gestores),
      tecnicos_adm: toNonNegInt(publicoInput.tecnicos_adm ?? publicoInput.tecnicos),
      estudantes: toNonNegInt(publicoInput.estudantes),
      comunidade_outros: toNonNegInt(publicoInput.comunidade_outros ?? publicoInput.outros)
    };

    const sumPublico = AUDIENCE_KEYS.reduce((acc, k) => acc + publico[k], 0);
    const providedTotal = toNonNegInt(rec.total_participantes);

    if (sumPublico === 0 && providedTotal > 0) {
      publico.comunidade_outros = providedTotal;
    }

    const totalParticipantes = sumPublico > 0 ? sumPublico : providedTotal;
    const inscritos = toNonNegInt(rec.inscritos ?? rec.previstos ?? rec.convocados);

    const origem = ALLOWED_ORIGINS.includes(rec.origem)
      ? rec.origem
      : (ALLOWED_ORIGINS.includes(defaultOrigin) ? defaultOrigin : 'manual');

    // Higieniza observações contra CPF/e-mail/telefone acidentais
    const obsClean = redactSensitiveText(rec.observacoes || '').cleanText.slice(0, 400);
    const formadorClean = redactSensitiveText(rec.formador || '').cleanText.slice(0, 140).trim() || 'Equipe Institucional';
    const tituloClean = redactSensitiveText(rec.titulo || '').cleanText.slice(0, 180).trim() || 'Formação sem título';
    const localClean = redactSensitiveText(rec.local || '').cleanText.slice(0, 160).trim() || 'Local não informado';
    const equipeClean = redactSensitiveText(rec.equipe || '').cleanText.slice(0, 120).trim() ||
      (eixo === 'gte_te' ? 'GTE / Tecnologia Educacional' : 'GFC / DDPM');

    return {
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim().slice(0, 64) : generateId('frm'),
      mes_referencia: mesReferencia,
      data: dataFinal,
      eixo,
      equipe: equipeClean,
      titulo: tituloClean,
      local: localClean,
      formador: formadorClean,
      carga_horaria: toNonNegNumber(rec.carga_horaria),
      inscritos,
      publico,
      total_participantes: totalParticipantes,
      origem,
      observacoes: obsClean,
      atualizado_em: typeof rec.atualizado_em === 'string' && rec.atualizado_em ? rec.atualizado_em : new Date().toISOString()
    };
  }

  function validateAnonymousAttendance(item) {
    if (!item || typeof item !== 'object') return null;
    const hash = String(item.hash_cursista || '').trim();
    // Aceita apenas tokens/hashes curtos alfanuméricos (rejeita e-mail, espaço, CPF formatado etc.)
    if (!hash || !/^[a-zA-Z0-9_-]{4,64}$/.test(hash)) return null;
    if (/^\d{11}$/.test(hash)) return null; // rejeita CPF puro sem formatação

    const eixo = item.eixo === 'gte_te' ? 'gte_te' : 'ddpm_pedagogica';
    const data = normalizeISODate(item.data) || '';
    const idFormacao = String(item.id_formacao || '').trim().slice(0, 64);
    if (!idFormacao && !data) return null;

    return {
      id_formacao: idFormacao,
      data,
      eixo,
      hash_cursista: hash
    };
  }

  function auditRecordsForPII(records) {
    let issues = 0;
    const allowedTopKeys = new Set([
      'id', 'mes_referencia', 'data', 'eixo', 'equipe', 'titulo', 'local',
      'formador', 'carga_horaria', 'inscritos', 'publico', 'total_participantes',
      'origem', 'observacoes', 'atualizado_em'
    ]);

    (records || []).forEach((rec) => {
      if (!rec || typeof rec !== 'object') return;
      Object.keys(rec).forEach((k) => {
        if (!allowedTopKeys.has(k) && isPIIColumnName(k)) {
          issues += 1;
        }
      });
      const textBlob = `${rec.titulo || ''} ${rec.local || ''} ${rec.observacoes || ''}`;
      if (/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(textBlob)) issues += 1;
      if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(textBlob)) issues += 1;
    });

    return {
      compliant: issues === 0,
      issues
    };
  }

  Hub.constants = {
    AUDIENCE_KEYS,
    AUDIENCE_META,
    AXIS_META,
    GERENCIAS,
    ALLOWED_ORIGINS
  };

  Hub.utils = {
    escapeHtml,
    normalizeText,
    toNonNegInt,
    toNonNegNumber,
    formatNumber,
    formatMonthLabel,
    formatDateBR,
    normalizeMonthRef,
    normalizeISODate,
    generateId,
    loadScript,
    triggerDownload
  };

  Hub.lgpd = {
    PII_COLUMN_PATTERNS,
    isPIIColumnName,
    detectAndStripPII,
    redactSensitiveText,
    classifyAudienceRole,
    normalizeAxis,
    validateAggregatedRecord,
    validateAnonymousAttendance,
    auditRecordsForPII
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HubDDPM: Hub };
  }
})(typeof window !== 'undefined' ? window : globalThis);
