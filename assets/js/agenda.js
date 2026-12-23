/* ==========================================================================
   HUB DDPM — Agenda Inteligente de Formações, Salas & Laboratórios
   Detecção de conflitos em tempo real, sugestão de salas livres,
   alerta de lotação, convite .ics e sincronização com Google Agenda/E-mail.
   ========================================================================== */
(function (global) {
  'use strict';

  const Hub = (global.HubDDPM = global.HubDDPM || {});
  const LS_AGENDA_KEY = 'hub_ddpm_gte_agenda_v1';

  function getConfig() {
    return global.HUB_CONFIG || {
      DEFAULT_DDPM_EMAIL: 'ddpm@rede.edu.br',
      SPACES: [
        { id: 'auditorio_ddpm', nome: 'Auditório DDPM', tipo: 'Auditório', capacidade: 180 },
        { id: 'sala_01', nome: 'Sala de Formação 01', tipo: 'Sala', capacidade: 45 },
        { id: 'lab_efex_01', nome: 'Lab. EFEX / Informática 01', tipo: 'Laboratório', capacidade: 32 },
        { id: 'externo_online', nome: 'Ambiente Virtual / Escola Externa', tipo: 'Externo / Online', capacidade: 500 }
      ],
      DDZS: ['DDZ Norte', 'DDZ Sul', 'DDZ Leste I', 'DDZ Leste II', 'DDZ Oeste', 'DDZ Centro-Sul', 'DDZ Rural', 'Sede / Equipes DDPM']
    };
  }

  function getSpaces() {
    return getConfig().SPACES || [];
  }

  function getSpaceById(salaId) {
    return getSpaces().find((s) => s.id === salaId) || null;
  }

  function getDdzs() {
    return getConfig().DDZS || [];
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function timeToMinutes(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  }

  function normalizeGerencia(raw) {
    const v = String(raw || '').toUpperCase().trim();
    if (v === 'GTE' || v === 'GTE_TE') return 'GTE';
    if (v === 'DDPM' || v === 'DDPM_DIRECAO' || v === 'CONSOLIDADO') return 'DDPM';
    return 'GFC';
  }

  function gerenciaToEixo(gerencia) {
    return normalizeGerencia(gerencia) === 'GTE' ? 'gte_te' : 'ddpm_pedagogica';
  }

  function validateEvent(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const gerencia = normalizeGerencia(raw.gerencia || raw.eixo);
    const space = getSpaceById(raw.sala_id) || getSpaces()[0] || { id: 'externo_online', nome: 'Não definida' };
    const data = (Hub.utils && Hub.utils.normalizeISODate(raw.data)) || new Date().toISOString().slice(0, 10);
    const hIni = /^\d{2}:\d{2}$/.test(String(raw.hora_inicio || '').slice(0, 5))
      ? String(raw.hora_inicio).slice(0, 5)
      : '08:00';
    const hFim = /^\d{2}:\d{2}$/.test(String(raw.hora_fim || '').slice(0, 5))
      ? String(raw.hora_fim).slice(0, 5)
      : '12:00';
    const statusAllowed = ['agendado', 'confirmado', 'realizado', 'cancelado'];
    const status = statusAllowed.includes(String(raw.status || '').toLowerCase())
      ? String(raw.status).toLowerCase()
      : 'agendado';

    return {
      id: typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 64)
        : (Hub.utils ? Hub.utils.generateId('agd') : `agd_${Date.now()}`),
      data,
      hora_inicio: hIni,
      hora_fim: hFim,
      gerencia,
      eixo: gerenciaToEixo(gerencia),
      equipe_formativa: String(raw.equipe_formativa || '').trim().slice(0, 140) || `Equipe ${gerencia}`,
      sala_id: space.id,
      sala_nome: String(raw.sala_nome || space.nome).trim().slice(0, 140),
      tema_roteiro: String(raw.tema_roteiro || '').trim().slice(0, 200) || 'Formação sem tema',
      roteiro_detalhes: String(raw.roteiro_detalhes || '').trim().slice(0, 1000),
      ddz: String(raw.ddz || '').trim().slice(0, 80) || 'Sede / Equipes DDPM',
      qtd_estimada: Math.max(0, Math.floor(Number(raw.qtd_estimada) || 0)),
      email_solicitante: String(raw.email_solicitante || '').trim().slice(0, 160),
      email_equipe: String(raw.email_equipe || getConfig().DEFAULT_DDPM_EMAIL || '').trim().slice(0, 160),
      status,
      calendar_event_id: String(raw.calendar_event_id || '').trim().slice(0, 160),
      criado_por: String(raw.criado_por || '').trim().slice(0, 120),
      atualizado_em: raw.atualizado_em || new Date().toISOString()
    };
  }

  /* ------------------ Inteligência de Conflito & Capacidade ------------------ */
  function detectConflict(events, candidate) {
    if (!candidate || !candidate.data || !candidate.sala_id) return null;
    if (candidate.sala_id === 'externo_online') return null;
    if (candidate.status === 'cancelado') return null;

    const cStart = timeToMinutes(candidate.hora_inicio);
    const cEnd = timeToMinutes(candidate.hora_fim);
    if (cStart === null || cEnd === null || cEnd <= cStart) return null;

    const list = Array.isArray(events) ? events : [];
    for (let i = 0; i < list.length; i += 1) {
      const ev = list[i];
      if (!ev || ev.status === 'cancelado') continue;
      if (candidate.id && ev.id === candidate.id) continue;
      if (ev.data !== candidate.data || ev.sala_id !== candidate.sala_id) continue;

      const eStart = timeToMinutes(ev.hora_inicio);
      const eEnd = timeToMinutes(ev.hora_fim);
      if (eStart === null || eEnd === null) continue;

      if (cStart < eEnd && cEnd > eStart) {
        return ev;
      }
    }
    return null;
  }

  function checkCapacity(salaId, qtdEstimada) {
    const space = getSpaceById(salaId);
    const qtd = Math.max(0, Math.floor(Number(qtdEstimada) || 0));
    if (!space || space.id === 'externo_online') {
      return { ok: true, capacidade: space ? space.capacidade : 500, excesso: 0 };
    }
    const excesso = Math.max(0, qtd - space.capacidade);
    return {
      ok: excesso === 0,
      capacidade: space.capacidade,
      excesso,
      sala: space
    };
  }

  function suggestFreeSpaces(events, { data, hora_inicio, hora_fim, qtd_estimada, excludeId } = {}) {
    const qtd = Math.max(0, Math.floor(Number(qtd_estimada) || 0));
    return getSpaces()
      .filter((space) => {
        if (space.id === 'externo_online') return false;
        const conflict = detectConflict(events, {
          id: excludeId || '',
          data,
          hora_inicio,
          hora_fim,
          sala_id: space.id,
          status: 'agendado'
        });
        return !conflict;
      })
      .map((space) => ({
        ...space,
        cabeTodos: qtd === 0 || space.capacidade >= qtd,
        folga: space.capacidade - qtd
      }))
      .sort((a, b) => {
        if (a.cabeTodos !== b.cabeTodos) return a.cabeTodos ? -1 : 1;
        if (a.cabeTodos && b.cabeTodos) return a.folga - b.folga; // sala mais ajustada primeiro
        return b.capacidade - a.capacidade;
      });
  }

  /* ------------------ Convite .ics (Google Agenda / Outlook) ------------------ */
  function icsEscape(str) {
    return String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function toIcsLocalDateTime(isoDate, hhmm) {
    const d = String(isoDate || '').replace(/-/g, '');
    const t = String(hhmm || '08:00').replace(/:/g, '').slice(0, 4);
    return `${d}T${t}00`;
  }

  function generateICS(ev) {
    const clean = validateEvent(ev);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//HUB DDPM//Agenda Inteligente//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:REQUEST',
      'BEGIN:VEVENT',
      `UID:${clean.id}@hub-ddpm.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toIcsLocalDateTime(clean.data, clean.hora_inicio)}`,
      `DTEND:${toIcsLocalDateTime(clean.data, clean.hora_fim)}`,
      `SUMMARY:${icsEscape(`[${clean.gerencia}] ${clean.tema_roteiro}`)}`,
      `LOCATION:${icsEscape(clean.sala_nome)}`,
      `DESCRIPTION:${icsEscape(
        `Gerência: ${clean.gerencia}\n` +
        `Equipe Formativa: ${clean.equipe_formativa}\n` +
        `DDZ: ${clean.ddz}\n` +
        `Participantes estimados: ${clean.qtd_estimada}\n` +
        `Roteiro: ${clean.roteiro_detalhes || 'Conforme pauta da equipe.'}\n` +
        `Solicitante: ${clean.email_solicitante || '—'}`
      )}`
    ];
    if (clean.email_solicitante) {
      lines.push(`ATTENDEE;RSVP=TRUE:mailto:${clean.email_solicitante}`);
    }
    if (clean.email_equipe && clean.email_equipe !== clean.email_solicitante) {
      lines.push(`ATTENDEE;RSVP=TRUE:mailto:${clean.email_equipe}`);
    }
    lines.push('STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR');
    return lines.join('\r\n');
  }

  function downloadICS(ev) {
    const clean = validateEvent(ev);
    const ics = generateICS(clean);
    const safeName = clean.tema_roteiro.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32) || 'formacao';
    Hub.utils.triggerDownload(ics, `agenda_${clean.data}_${safeName}.ics`, 'text/calendar;charset=utf-8');
  }

  /* ------------------ Dados Demonstrativos & Persistência ------------------ */
  function buildDemoEvents() {
    const now = new Date();
    const ym = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
    const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const nextYm = `${nextMonthDate.getFullYear()}-${pad2(nextMonthDate.getMonth() + 1)}`;
    const defaultEmail = getConfig().DEFAULT_DDPM_EMAIL || 'ddpm@rede.edu.br';

    return [
      {
        id: 'agd_demo_01',
        data: `${ym}-08`,
        hora_inicio: '08:00',
        hora_fim: '12:00',
        gerencia: 'GFC',
        equipe_formativa: 'GFC — Núcleo Alfabetização',
        sala_id: 'auditorio_ddpm',
        tema_roteiro: 'Encontro Mensal de Recomposição das Aprendizagens',
        roteiro_detalhes: '1. Acolhida; 2. Análise de fluência leitora; 3. Oficina de intervenções pedagógicas.',
        ddz: 'DDZ Norte',
        qtd_estimada: 120,
        email_solicitante: 'coordenacao.gfc@rede.edu.br',
        email_equipe: defaultEmail,
        status: 'confirmado'
      },
      {
        id: 'agd_demo_02',
        data: `${ym}-12`,
        hora_inicio: '13:30',
        hora_fim: '17:30',
        gerencia: 'GTE',
        equipe_formativa: 'GTE / EFEX — Espaços Formativos',
        sala_id: 'lab_efex_01',
        tema_roteiro: 'Oficina de Cultura Digital e IA na Prática Docente',
        roteiro_detalhes: 'Roteiro prático: prompts pedagógicos, curadoria digital e ética/LGPD em sala de aula.',
        ddz: 'DDZ Sul',
        qtd_estimada: 28,
        email_solicitante: 'formacao.gte@rede.edu.br',
        email_equipe: 'gte@rede.edu.br',
        status: 'confirmado'
      },
      {
        id: 'agd_demo_03',
        data: `${ym}-12`,
        hora_inicio: '08:00',
        hora_fim: '12:00',
        gerencia: 'GTE',
        equipe_formativa: 'GTE / STEAM & Cultura Maker',
        sala_id: 'lab_steam_maker',
        tema_roteiro: 'Prototipagem Educacional e Impressão 3D',
        roteiro_detalhes: 'Modelagem básica, fatiamento e integração com projetos de Ciências e Matemática.',
        ddz: 'DDZ Leste I',
        qtd_estimada: 24,
        email_solicitante: 'maker.gte@rede.edu.br',
        email_equipe: 'gte@rede.edu.br',
        status: 'agendado'
      },
      {
        id: 'agd_demo_04',
        data: `${ym}-19`,
        hora_inicio: '08:00',
        hora_fim: '12:00',
        gerencia: 'GFC',
        equipe_formativa: 'Educação Infantil',
        sala_id: 'sala_01',
        tema_roteiro: 'Campos de Experiência e Documentação Pedagógica',
        roteiro_detalhes: 'Estudo de caso, registros fotográficos responsáveis e planejamento semanal.',
        ddz: 'DDZ Oeste',
        qtd_estimada: 40,
        email_solicitante: 'infantil.ddpm@rede.edu.br',
        email_equipe: defaultEmail,
        status: 'confirmado'
      },
      {
        id: 'agd_demo_05',
        data: `${ym}-25`,
        hora_inicio: '13:30',
        hora_fim: '16:30',
        gerencia: 'DDPM',
        equipe_formativa: 'Gestão Escolar & Direção DDPM',
        sala_id: 'sala_02',
        tema_roteiro: 'Alinhamento Integrado das Ações Formativas DDPM',
        roteiro_detalhes: 'Planejamento trimestral conjunto entre GFC, GTE e coordenações das DDZs.',
        ddz: 'Sede / Equipes DDPM',
        qtd_estimada: 34,
        email_solicitante: 'direcao.ddpm@rede.edu.br',
        email_equipe: defaultEmail,
        status: 'agendado'
      },
      {
        id: 'agd_demo_06',
        data: `${nextYm}-06`,
        hora_inicio: '08:00',
        hora_fim: '12:00',
        gerencia: 'GTE',
        equipe_formativa: 'GTE / Robótica & Pensamento Computacional',
        sala_id: 'lab_robotica',
        tema_roteiro: 'Robótica Educacional e Pensamento Computacional Desplugado',
        roteiro_detalhes: 'Atividades lúdicas e desafios práticos com kits de robótica para Anos Finais.',
        ddz: 'DDZ Centro-Sul',
        qtd_estimada: 26,
        email_solicitante: 'robotica.gte@rede.edu.br',
        email_equipe: 'gte@rede.edu.br',
        status: 'agendado'
      }
    ].map(validateEvent);
  }

  function loadAll() {
    try {
      if (typeof localStorage === 'undefined') return buildDemoEvents();
      const raw = localStorage.getItem(LS_AGENDA_KEY);
      if (!raw) {
        const demo = buildDemoEvents();
        saveAll(demo);
        return demo;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? sortEvents(parsed.map(validateEvent).filter(Boolean))
        : [];
    } catch (_) {
      return [];
    }
  }

  function saveAll(events) {
    const clean = sortEvents((events || []).map(validateEvent).filter(Boolean));
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LS_AGENDA_KEY, JSON.stringify(clean));
      }
    } catch (_) {
      // ignora erro de quota
    }
    return clean;
  }

  function upsert(events, eventObj) {
    const clean = validateEvent({ ...eventObj, atualizado_em: new Date().toISOString() });
    const next = (events || []).slice();
    const idx = next.findIndex((e) => e.id === clean.id);
    if (idx >= 0) next[idx] = clean;
    else next.push(clean);
    return saveAll(next);
  }

  function remove(events, id) {
    return saveAll((events || []).filter((e) => e.id !== id));
  }

  function sortEvents(events) {
    return (events || []).slice().sort((a, b) => {
      if (a.data !== b.data) return a.data < b.data ? -1 : 1;
      if (a.hora_inicio !== b.hora_inicio) return a.hora_inicio < b.hora_inicio ? -1 : 1;
      return String(a.sala_nome || '').localeCompare(String(b.sala_nome || ''), 'pt-BR');
    });
  }

  /* ------------------ Renderização do Calendário Mensal ------------------ */
  function renderCalendarGrid(container, events, yearMonth, selectedDate, onSelectDay) {
    if (!container) return;
    const match = /^(\d{4})-(\d{2})$/.exec(String(yearMonth || ''));
    const year = match ? Number(match[1]) : new Date().getFullYear();
    const month = match ? Number(match[2]) : (new Date().getMonth() + 1);

    const firstDay = new Date(year, month - 1, 1);
    const startWeekday = firstDay.getDay(); // 0=Dom
    const daysInMonth = new Date(year, month, 0).getDate();
    const todayIso = new Date().toISOString().slice(0, 10);

    const byDate = new Map();
    (events || []).forEach((ev) => {
      if (ev.status === 'cancelado') return;
      if (!byDate.has(ev.data)) byDate.set(ev.data, []);
      byDate.get(ev.data).push(ev);
    });

    const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    let html = `<div class="cal-weekdays">${weekdays.map((w) => `<span>${w}</span>`).join('')}</div><div class="cal-grid">`;

    for (let i = 0; i < startWeekday; i += 1) {
      html += '<div class="cal-day is-empty" aria-hidden="true"></div>';
    }

    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${pad2(month)}-${pad2(d)}`;
      const dayEvents = byDate.get(iso) || [];
      const isToday = iso === todayIso;
      const isSelected = iso === selectedDate;
      const pills = dayEvents.slice(0, 2).map((ev) => {
        const cls = ev.gerencia === 'GTE' ? 'pill-gte' : (ev.gerencia === 'DDPM' ? 'pill-ddpm' : 'pill-gfc');
        const esc = Hub.utils.escapeHtml;
        return `<span class="cal-pill ${cls}" title="${esc(ev.hora_inicio)} • ${esc(ev.sala_nome)} — ${esc(ev.tema_roteiro)}">${esc(ev.hora_inicio)} ${esc(ev.gerencia)}</span>`;
      }).join('');
      const more = dayEvents.length > 2 ? `<span class="cal-more">+${dayEvents.length - 2}</span>` : '';

      html += `
        <button type="button" class="cal-day${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}${dayEvents.length > 0 ? ' has-events' : ''}" data-cal-date="${iso}">
          <span class="cal-num">${d}</span>
          <span class="cal-pills">${pills}${more}</span>
        </button>
      `;
    }

    html += '</div>';
    container.innerHTML = html;

    container.querySelectorAll('[data-cal-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof onSelectDay === 'function') {
          onSelectDay(btn.getAttribute('data-cal-date'));
        }
      });
    });
  }

  Hub.agenda = {
    getSpaces,
    getSpaceById,
    getDdzs,
    validateEvent,
    detectConflict,
    checkCapacity,
    suggestFreeSpaces,
    generateICS,
    downloadICS,
    buildDemoEvents,
    loadAll,
    saveAll,
    upsert,
    remove,
    sortEvents,
    renderCalendarGrid
  };
})(typeof window !== 'undefined' ? window : globalThis);
