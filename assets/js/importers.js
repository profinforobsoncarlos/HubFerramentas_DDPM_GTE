/* ==========================================================================
   HUB DDPM & GTE — Importadores Client-Side (CSV, Excel, Google Sheets, Word, PDF)
   Todos os arquivos passam pelo motor LGPD em memória antes de qualquer gravação.
   ========================================================================== */
(function (global) {
  'use strict';

  const Hub = (global.HubDDPM = global.HubDDPM || {});
  const SHEETJS_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
  const MAMMOTH_URL = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js';
  const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  /* ---------------------- Parser CSV Nativo (Offline) ---------------------- */
  function detectDelimiter(text) {
    const firstLine = (text || '').split(/\r?\n/)[0] || '';
    const semiCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const tabCount = (firstLine.match(/\t/g) || []).length;
    if (tabCount > semiCount && tabCount > commaCount) return '\t';
    return semiCount >= commaCount ? ';' : ',';
  }

  function parseCSVText(rawText) {
    const clean = String(rawText || '').replace(/^\uFEFF/, '');
    if (!clean.trim()) return [];
    const delimiter = detectDelimiter(clean);

    const rows = [];
    let currentRow = [];
    let currentVal = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i += 1) {
      const ch = clean[i];
      const next = clean[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentVal += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentVal += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentVal.trim());
        currentVal = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentVal.trim());
        rows.push(currentRow);
        currentRow = [];
        currentVal = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentVal.trim());
        rows.push(currentRow);
        currentRow = [];
        currentVal = '';
      } else {
        currentVal += ch;
      }
    }

    if (currentVal.length > 0 || currentRow.length > 0) {
      currentRow.push(currentVal.trim());
      rows.push(currentRow);
    }

    const nonEmpty = rows.filter((r) => r.some((cell) => String(cell || '').trim() !== ''));
    if (nonEmpty.length < 2) return [];

    const headers = nonEmpty[0].map((h, idx) => String(h || `col_${idx + 1}`).trim());
    return nonEmpty.slice(1).map((vals) => {
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = vals[i] !== undefined ? vals[i] : '';
      });
      return obj;
    });
  }

  /* ------------------ Mapeamento de Linhas de Planilha ------------------ */
  function mapRowValue(row, aliases) {
    const keys = Object.keys(row || {});
    for (const alias of aliases) {
      const normAlias = Hub.utils.normalizeText(alias);
      for (const k of keys) {
        if (Hub.utils.normalizeText(k) === normAlias) {
          return row[k];
        }
      }
    }
    for (const alias of aliases) {
      const normAlias = Hub.utils.normalizeText(alias);
      for (const k of keys) {
        if (Hub.utils.normalizeText(k).includes(normAlias)) {
          return row[k];
        }
      }
    }
    return '';
  }

  function processStructuredRows(rawRows, origin) {
    const pii = Hub.lgpd.detectAndStripPII(rawRows);

    if (pii.isAttendanceList) {
      // Lista de presença detectada! Agrega por cargo/perfil em memória e descarta PII.
      const roleCounts = {
        professores: 0,
        pedagogos: 0,
        gestores: 0,
        tecnicos_adm: 0,
        estudantes: 0,
        comunidade_outros: 0
      };

      const roleCol = pii.keptColumns.find((col) =>
        /(cargo|funcao|perfil|tipo|publico|categoria|lotacao|vinculo)/.test(Hub.utils.normalizeText(col))
      );

      let validCount = 0;
      pii.sanitizedRows.forEach((row, idx) => {
        const originalRow = rawRows[idx] || {};
        const hasAnyContent = Object.values(originalRow).some((v) => String(v ?? '').trim() !== '');
        if (!hasAnyContent) return;
        validCount += 1;
        const roleKey = roleCol ? Hub.lgpd.classifyAudienceRole(row[roleCol]) : 'professores';
        roleCounts[roleKey] += 1;
      });

      return {
        mode: 'attendance_anonymized',
        strippedColumns: pii.strippedColumns,
        totalRowsRead: validCount,
        roleColumnUsed: roleCol || null,
        draft: {
          eixo: 'ddpm_pedagogica',
          equipe: '',
          titulo: '',
          local: '',
          formador: '',
          mes_referencia: new Date().toISOString().slice(0, 7),
          data: new Date().toISOString().slice(0, 10),
          carga_horaria: 4,
          publico: roleCounts,
          total_participantes: validCount,
          origem: origin || 'excel_csv',
          observacoes: `Totais extraídos de lista anonimizada em memória (${validCount} linhas; colunas pessoais descartadas).`
        }
      };
    }

    // Planilha consolidada (uma linha por formação)
    const records = pii.sanitizedRows
      .filter((row) => Object.values(row).some((v) => String(v ?? '').trim() !== ''))
      .map((row) => {
        const rawEquipe = mapRowValue(row, ['equipe', 'gerencia', 'nucleo', 'setor', 'frente']);
        const rawAxis = mapRowValue(row, ['eixo', 'area', 'unidade', 'segmento']);
        const rawDate = mapRowValue(row, ['data', 'data_formacao', 'data da formacao']);
        const rawMonth = mapRowValue(row, ['mes_referencia', 'mes', 'competencia', 'periodo']);
        const rawId = mapRowValue(row, ['id', 'codigo']);

        const recCandidate = {
          id: rawId ? String(rawId).trim() : Hub.utils.generateId('imp'),
          mes_referencia: rawMonth || rawDate,
          data: rawDate,
          eixo: Hub.lgpd.normalizeAxis(rawAxis, rawEquipe),
          equipe: rawEquipe,
          titulo: mapRowValue(row, ['titulo', 'formacao', 'nome da formacao', 'curso', 'acao', 'tema']),
          local: mapRowValue(row, ['local', 'escola', 'espaco', 'polo', 'onde']),
          formador: mapRowValue(row, ['formador', 'formadores', 'responsavel', 'ministrante', 'quem']),
          carga_horaria: mapRowValue(row, ['carga_horaria', 'carga horaria', 'horas', 'ch']),
          inscritos: mapRowValue(row, ['inscritos', 'previstos', 'convocados', 'vagas']),
          publico: {
            professores: mapRowValue(row, ['professores', 'docentes']),
            pedagogos: mapRowValue(row, ['pedagogos', 'coordenadores', 'supervisores']),
            gestores: mapRowValue(row, ['gestores', 'diretores']),
            tecnicos_adm: mapRowValue(row, ['tecnicos_adm', 'tecnicos', 'administrativo', 'apoio']),
            estudantes: mapRowValue(row, ['estudantes', 'alunos']),
            comunidade_outros: mapRowValue(row, ['comunidade_outros', 'outros', 'comunidade'])
          },
          total_participantes: mapRowValue(row, ['total_participantes', 'total participantes', 'total', 'participantes', 'qtd']),
          origem: origin || 'excel_csv',
          observacoes: mapRowValue(row, ['observacoes', 'obs', 'notas'])
        };

        return Hub.lgpd.validateAggregatedRecord(recCandidate, origin || 'excel_csv');
      });

    return {
      mode: 'consolidated',
      strippedColumns: pii.strippedColumns,
      records
    };
  }

  /* ------------------ Importadores CSV / Excel / JSON ------------------ */
  async function importSpreadsheetFile(file) {
    if (!file) throw new Error('Nenhum arquivo selecionado.');
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.json')) {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rows = Array.isArray(parsed) ? parsed : (parsed.formacoes || []);
      if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error('O arquivo JSON não possui uma lista válida de formações.');
      }
      return processStructuredRows(rows, 'excel_csv');
    }

    if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
      const text = await file.text();
      const rows = parseCSVText(text);
      if (rows.length === 0) {
        throw new Error('A planilha CSV está vazia ou sem cabeçalho reconhecível.');
      }
      return processStructuredRows(rows, 'excel_csv');
    }

    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      await Hub.utils.loadScript(SHEETJS_URL, () => typeof global.XLSX !== 'undefined');
      const buffer = await file.arrayBuffer();
      const workbook = global.XLSX.read(buffer, { type: 'array', cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        throw new Error('O arquivo Excel não contém nenhuma aba.');
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rows = global.XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
      if (!rows || rows.length === 0) {
        throw new Error('A primeira aba da planilha está vazia.');
      }
      return processStructuredRows(rows, 'excel_csv');
    }

    throw new Error('Formato não suportado. Use .xlsx, .xls, .csv ou .json.');
  }

  /* -------------------- Parser de Texto (Word / PDF) -------------------- */
  function extractDraftFromText(cleanText) {
    const grab = (patterns) => {
      for (const rx of patterns) {
        const match = rx.exec(cleanText);
        if (match && match[1]) return match[1].trim();
      }
      return '';
    };

    const eixoRaw = grab([/eixo\s*[:\-]\s*([^\n]+)/i, /ger[eê]ncia\s*[:\-]\s*([^\n]+)/i, /[áa]rea\s*[:\-]\s*([^\n]+)/i]);
    const equipe = grab([/equipe\s*[:\-]\s*([^\n]+)/i, /n[uú]cleo\s*[:\-]\s*([^\n]+)/i, /frente\s*[:\-]\s*([^\n]+)/i]);
    const titulo = grab([/t[ií]tulo\s*[:\-]\s*([^\n]+)/i, /forma[çc][ãa]o\s*[:\-]\s*([^\n]+)/i, /tema\s*[:\-]\s*([^\n]+)/i, /curso\s*[:\-]\s*([^\n]+)/i]);
    const local = grab([/local\s*[:\-]\s*([^\n]+)/i, /escola\s*[:\-]\s*([^\n]+)/i, /espa[çc]o\s*[:\-]\s*([^\n]+)/i]);
    const formador = grab([/formador(?:\(a\)|es)?\s*[:\-]\s*([^\n]+)/i, /respons[áa]vel\s*[:\-]\s*([^\n]+)/i, /ministrante\s*[:\-]\s*([^\n]+)/i]);
    const dataRaw = grab([/data\s*[:\-]\s*(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})/i, /(\d{2}\/\d{2}\/\d{4})/]);
    const cargaRaw = grab([/carga\s*hor[áa]ria\s*[:\-]\s*([\d.,]+)/i, /(\d+(?:[.,]\d+)?)\s*h(?:oras)?/i]);

    const numGrab = (rx) => {
      const m = rx.exec(cleanText);
      return m ? Hub.utils.toNonNegInt(m[1]) : 0;
    };

    const publico = {
      professores: numGrab(/professores?\s*[:\-]?\s*(\d+)/i),
      pedagogos: numGrab(/pedagogos?(?:\s*\/\s*coordenadores?)?\s*[:\-]?\s*(\d+)/i),
      gestores: numGrab(/(?:gestores?|diretores?)\s*[:\-]?\s*(\d+)/i),
      tecnicos_adm: numGrab(/t[ée]cnicos?(?:[\s\/]+adm\.?)?\s*[:\-]?\s*(\d+)/i),
      estudantes: numGrab(/(?:estudantes?|alunos?)\s*[:\-]?\s*(\d+)/i),
      comunidade_outros: numGrab(/(?:comunidade|outros)\s*[:\-]?\s*(\d+)/i)
    };

    const sumPub = Object.values(publico).reduce((a, b) => a + b, 0);
    const totalRaw = numGrab(/total(?:\s+de)?\s+participantes?\s*[:\-]?\s*(\d+)/i) ||
      numGrab(/participantes?\s*[:\-]\s*(\d+)/i);

    if (sumPub === 0 && totalRaw > 0) {
      publico.professores = totalRaw;
    }

    const isoDate = Hub.utils.normalizeISODate(dataRaw) || new Date().toISOString().slice(0, 10);

    return {
      eixo: Hub.lgpd.normalizeAxis(eixoRaw, equipe),
      equipe: equipe || '',
      titulo: titulo || '',
      local: local || '',
      formador: formador || '',
      data: isoDate,
      mes_referencia: isoDate.slice(0, 7),
      carga_horaria: Hub.utils.toNonNegNumber(cargaRaw) || 4,
      publico,
      total_participantes: sumPub > 0 ? sumPub : totalRaw,
      origem: 'word_pdf',
      observacoes: 'Extraído de documento padronizado com redação LGPD automática. Revise os campos antes de salvar.'
    };
  }

  async function importDocumentFile(file) {
    if (!file) throw new Error('Nenhum documento selecionado.');
    const lower = file.name.toLowerCase();
    let rawText = '';

    if (lower.endsWith('.docx')) {
      await Hub.utils.loadScript(MAMMOTH_URL, () => typeof global.mammoth !== 'undefined');
      const arrayBuffer = await file.arrayBuffer();
      const result = await global.mammoth.extractRawText({ arrayBuffer });
      rawText = result.value || '';
    } else if (lower.endsWith('.pdf')) {
      await Hub.utils.loadScript(PDFJS_URL, () => typeof global.pdfjsLib !== 'undefined');
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
      const buffer = await file.arrayBuffer();
      const pdf = await global.pdfjsLib.getDocument({ data: buffer }).promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i += 1) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items.map((item) => item.str).join(' ');
        pages.push(pageText);
      }
      rawText = pages.join('\n');
    } else if (lower.endsWith('.txt')) {
      rawText = await file.text();
    } else {
      throw new Error('Formato não suportado. Use .docx (Word), .pdf (com texto selecionável) ou .txt.');
    }

    if (!rawText.trim()) {
      return {
        emptyText: true,
        warning: 'Não foi possível extrair texto selecionável deste arquivo (pode ser um PDF escaneado como imagem). Use Excel/CSV ou preencha manualmente.',
        redactionsCount: 0,
        previewText: '',
        draft: extractDraftFromText('')
      };
    }

    const { cleanText, redactionsCount } = Hub.lgpd.redactSensitiveText(rawText);
    const draft = extractDraftFromText(cleanText);

    return {
      emptyText: false,
      redactionsCount,
      previewText: cleanText.slice(0, 1200),
      draft
    };
  }

  /* ------------------ Sincronização Google Sheets ------------------ */
  async function syncFromGoogleEndpoint(rawUrl, token, gerencia) {
    const urlStr = String(rawUrl || '').trim();
    if (!urlStr) {
      throw new Error('Informe a URL do Google Apps Script (Web App) ou CSV publicado do Google Sheets.');
    }

    let finalUrl = urlStr;
    if (token && !finalUrl.includes('token=')) {
      const sep = finalUrl.includes('?') ? '&' : '?';
      finalUrl = `${finalUrl}${sep}token=${encodeURIComponent(token.trim())}`;
    }
    if (gerencia && !finalUrl.includes('gerencia=')) {
      const sep = finalUrl.includes('?') ? '&' : '?';
      finalUrl = `${finalUrl}${sep}gerencia=${encodeURIComponent(String(gerencia).trim())}`;
    }

    const res = await fetch(finalUrl, { method: 'GET', mode: 'cors' });
    if (!res.ok) {
      throw new Error(`Falha ao consultar Google Sheets (HTTP ${res.status}). Verifique se o acesso está liberado.`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const bodyText = await res.text();

    let rows = [];
    let presencasAnonimas = [];
    let jsonAgendaRows = null;
    if (contentType.includes('json') || bodyText.trim().startsWith('{') || bodyText.trim().startsWith('[')) {
      const json = JSON.parse(bodyText);
      if (json.error) throw new Error(json.error);
      rows = Array.isArray(json) ? json : (json.formacoes || json.data || json.rows || []);
      if (Array.isArray(json.presencas_anonimas)) {
        presencasAnonimas = json.presencas_anonimas
          .map((item) => Hub.lgpd.validateAnonymousAttendance(item))
          .filter(Boolean);
      }
      if (Array.isArray(json.agenda)) {
        jsonAgendaRows = json.agenda;
      }
    } else {
      rows = parseCSVText(bodyText);
    }

    if (!rows || rows.length === 0) {
      throw new Error('Nenhum registro encontrado na planilha Google Sheets.');
    }

    const result = processStructuredRows(rows, 'google_sheets');
    result.presencasAnonimas = presencasAnonimas;
    if (Array.isArray(jsonAgendaRows)) {
      result.agenda = jsonAgendaRows;
    }
    return result;
  }

  async function authenticateWithGoogle(rawUrl, email, password) {
    const urlStr = String(rawUrl || '').trim();
    if (!urlStr) {
      throw new Error('URL do servidor (Google Apps Script) não configurada.');
    }
    const res = await fetch(urlStr, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'login',
        email: String(email || '').trim().toLowerCase(),
        password: String(password || '')
      })
    });
    if (!res.ok) {
      throw new Error(`Servidor indisponível (HTTP ${res.status}).`);
    }
    const json = await res.json();
    if (json.error || !json.ok) {
      throw new Error(json.error || 'E-mail ou senha inválidos.');
    }
    return json;
  }

  async function pushAgendaEventToGoogle(rawUrl, token, eventObj, sendInvite) {
    const urlStr = String(rawUrl || '').trim();
    if (!urlStr) {
      throw new Error('URL do servidor não configurada.');
    }
    const res = await fetch(urlStr, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'upsert_agenda',
        token: String(token || '').trim(),
        event: eventObj,
        send_invite: Boolean(sendInvite)
      })
    });
    if (!res.ok) {
      throw new Error(`Falha ao agendar no servidor (HTTP ${res.status}).`);
    }
    const json = await res.json();
    if (json.error) throw new Error(json.error);
    return json;
  }

  async function deleteAgendaEventInGoogle(rawUrl, token, eventId) {
    const urlStr = String(rawUrl || '').trim();
    if (!urlStr) return { ok: false };
    const res = await fetch(urlStr, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'delete_agenda',
        token: String(token || '').trim(),
        id: String(eventId || '')
      })
    });
    if (!res.ok) throw new Error(`Falha ao remover reserva (HTTP ${res.status}).`);
    const json = await res.json();
    if (json.error) throw new Error(json.error);
    return json;
  }

  async function pushRecordsToGoogleEndpoint(rawUrl, token, records, gerencia) {
    const urlStr = String(rawUrl || '').trim();
    if (!urlStr) {
      throw new Error('Configure a URL do Web App (Google Apps Script) antes de enviar dados.');
    }
    const safeRecords = (records || []).map((r) => Hub.lgpd.validateAggregatedRecord(r, r.origem));
    const res = await fetch(urlStr, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        token: String(token || '').trim(),
        gerencia: gerencia ? String(gerencia).trim() : '',
        action: 'upsert_formacoes',
        records: safeRecords
      })
    });
    if (!res.ok) {
      throw new Error(`Falha ao gravar no Google Sheets (HTTP ${res.status}).`);
    }
    const json = await res.json();
    if (json.error) throw new Error(json.error);
    return json;
  }

  Hub.importers = {
    parseCSVText,
    processStructuredRows,
    importSpreadsheetFile,
    importDocumentFile,
    syncFromGoogleEndpoint,
    authenticateWithGoogle,
    pushAgendaEventToGoogle,
    deleteAgendaEventInGoogle,
    pushRecordsToGoogleEndpoint
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HubDDPM: Hub };
  }
})(typeof window !== 'undefined' ? window : globalThis);
