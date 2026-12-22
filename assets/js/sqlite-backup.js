/* ==========================================================================
   HUB DDPM & GTE — Backup SQLite (sql.js / WebAssembly) & Exportações
   Armazena EXCLUSIVAMENTE dados estatísticos agregados e hashes anônimos (LGPD).
   ========================================================================== */
(function (global) {
  'use strict';

  const Hub = (global.HubDDPM = global.HubDDPM || {});
  const SQL_JS_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3';
  const SQL_JS_SCRIPT = `${SQL_JS_BASE}/sql-wasm.js`;

  let _sqlInstancePromise = null;

  async function ensureSqlJs() {
    if (_sqlInstancePromise) return _sqlInstancePromise;
    _sqlInstancePromise = (async () => {
      await Hub.utils.loadScript(SQL_JS_SCRIPT, () => typeof global.initSqlJs === 'function');
      if (typeof global.initSqlJs !== 'function') {
        throw new Error('Biblioteca SQLite (sql.js) não pôde ser inicializada.');
      }
      return global.initSqlJs({
        locateFile: (file) => `${SQL_JS_BASE}/${file}`
      });
    })();

    try {
      return await _sqlInstancePromise;
    } catch (err) {
      _sqlInstancePromise = null;
      throw err;
    }
  }

  function todayTag() {
    return new Date().toISOString().slice(0, 10);
  }

  async function exportSQLite(records, anonymousAttendance) {
    const SQL = await ensureSqlJs();
    const db = new SQL.Database();

    try {
      db.run(`
        CREATE TABLE metadados_lgpd (
          chave TEXT PRIMARY KEY,
          valor TEXT NOT NULL
        );
      `);

      db.run(`
        CREATE TABLE formacoes (
          id TEXT PRIMARY KEY,
          mes_referencia TEXT NOT NULL,
          data TEXT NOT NULL,
          eixo TEXT NOT NULL CHECK (eixo IN ('ddpm_pedagogica', 'gte_te')),
          equipe TEXT NOT NULL,
          titulo TEXT NOT NULL,
          local TEXT NOT NULL,
          formador TEXT NOT NULL,
          carga_horaria REAL DEFAULT 0,
          inscritos INTEGER DEFAULT 0,
          professores INTEGER DEFAULT 0,
          pedagogos INTEGER DEFAULT 0,
          gestores INTEGER DEFAULT 0,
          tecnicos_adm INTEGER DEFAULT 0,
          estudantes INTEGER DEFAULT 0,
          comunidade_outros INTEGER DEFAULT 0,
          total_participantes INTEGER DEFAULT 0,
          origem TEXT DEFAULT 'manual',
          observacoes TEXT DEFAULT '',
          atualizado_em TEXT NOT NULL
        );
      `);

      db.run(`
        CREATE TABLE presencas_anonimas (
          id_formacao TEXT,
          data TEXT,
          eixo TEXT,
          hash_cursista TEXT NOT NULL
        );
      `);

      const safeAttendance = (anonymousAttendance || [])
        .map((p) => Hub.lgpd.validateAnonymousAttendance(p))
        .filter(Boolean);

      const metaStmt = db.prepare('INSERT INTO metadados_lgpd (chave, valor) VALUES (?, ?)');
      const metaEntries = [
        ['schema_version', '1.1'],
        ['sistema', 'HUB DDPM & GTE'],
        ['gerado_em', new Date().toISOString()],
        ['total_registros', String((records || []).length)],
        ['total_presencas_anonimas', String(safeAttendance.length)],
        ['contem_dados_pessoais', 'NAO'],
        ['politica_lgpd', 'Somente dados estatisticos agregados e hashes anonimos (Art. 12 LGPD)']
      ];
      metaEntries.forEach(([k, v]) => metaStmt.run([k, v]));
      metaStmt.free();

      const insertStmt = db.prepare(`
        INSERT INTO formacoes (
          id, mes_referencia, data, eixo, equipe, titulo, local, formador,
          carga_horaria, inscritos, professores, pedagogos, gestores, tecnicos_adm,
          estudantes, comunidade_outros, total_participantes, origem,
          observacoes, atualizado_em
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      (records || []).forEach((raw) => {
        const rec = Hub.lgpd.validateAggregatedRecord(raw, raw.origem || 'manual');
        insertStmt.run([
          rec.id,
          rec.mes_referencia,
          rec.data,
          rec.eixo,
          rec.equipe,
          rec.titulo,
          rec.local,
          rec.formador,
          rec.carga_horaria,
          rec.inscritos,
          rec.publico.professores,
          rec.publico.pedagogos,
          rec.publico.gestores,
          rec.publico.tecnicos_adm,
          rec.publico.estudantes,
          rec.publico.comunidade_outros,
          rec.total_participantes,
          rec.origem,
          rec.observacoes,
          rec.atualizado_em
        ]);
      });
      insertStmt.free();

      if (safeAttendance.length > 0) {
        const pStmt = db.prepare(
          'INSERT INTO presencas_anonimas (id_formacao, data, eixo, hash_cursista) VALUES (?, ?, ?, ?)'
        );
        safeAttendance.forEach((p) => {
          pStmt.run([p.id_formacao, p.data, p.eixo, p.hash_cursista]);
        });
        pStmt.free();
      }

      const binaryArray = db.export();
      const filename = `backup_hub_ddpm_gte_${todayTag()}.sqlite`;
      Hub.utils.triggerDownload(
        new Blob([binaryArray], { type: 'application/x-sqlite3' }),
        filename
      );

      return {
        filename,
        count: (records || []).length,
        attendanceCount: safeAttendance.length
      };
    } finally {
      db.close();
    }
  }

  async function importSQLite(file) {
    if (!file) throw new Error('Nenhum arquivo SQLite selecionado.');
    const SQL = await ensureSqlJs();
    const buffer = await file.arrayBuffer();
    const db = new SQL.Database(new Uint8Array(buffer));

    try {
      const check = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='formacoes'");
      if (!check || check.length === 0 || check[0].values.length === 0) {
        throw new Error('O arquivo .sqlite não contém a tabela "formacoes" do HUB DDPM & GTE.');
      }

      const res = db.exec('SELECT * FROM formacoes');
      const rows = (!res || res.length === 0)
        ? []
        : res[0].values.map((vals) => {
            const obj = {};
            res[0].columns.forEach((col, i) => { obj[col] = vals[i]; });
            return obj;
          });

      const piiCheck = Hub.lgpd.detectAndStripPII(rows);
      const records = piiCheck.sanitizedRows.map((row) =>
        Hub.lgpd.validateAggregatedRecord(row, 'sqlite_import')
      );

      // Lê presenças anônimas se existirem (retrocompatível com backups 1.0)
      let presencasAnonimas = [];
      try {
        const pCheck = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='presencas_anonimas'");
        if (pCheck && pCheck.length > 0 && pCheck[0].values.length > 0) {
          const pRes = db.exec('SELECT id_formacao, data, eixo, hash_cursista FROM presencas_anonimas');
          if (pRes && pRes.length > 0) {
            presencasAnonimas = pRes[0].values
              .map(([id_formacao, data, eixo, hash_cursista]) =>
                Hub.lgpd.validateAnonymousAttendance({ id_formacao, data, eixo, hash_cursista })
              )
              .filter(Boolean);
          }
        }
      } catch (_) {
        // opcional
      }

      let metadata = {};
      try {
        const mRes = db.exec('SELECT chave, valor FROM metadados_lgpd');
        if (mRes && mRes.length > 0) {
          mRes[0].values.forEach(([k, v]) => { metadata[k] = v; });
        }
      } catch (_) {
        // opcional
      }

      return {
        records,
        presencasAnonimas,
        metadata,
        strippedColumns: piiCheck.strippedColumns
      };
    } finally {
      db.close();
    }
  }

  function escapeCsvCell(val) {
    const str = String(val ?? '');
    if (/[;"\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportCSV(records) {
    const headers = [
      'id', 'mes_referencia', 'data', 'eixo', 'equipe', 'titulo', 'local',
      'formador', 'carga_horaria', 'inscritos', 'professores', 'pedagogos',
      'gestores', 'tecnicos_adm', 'estudantes', 'comunidade_outros',
      'total_participantes', 'origem', 'observacoes'
    ];

    const lines = [headers.join(';')];
    (records || []).forEach((raw) => {
      const rec = Hub.lgpd.validateAggregatedRecord(raw, raw.origem);
      lines.push([
        rec.id, rec.mes_referencia, rec.data, rec.eixo, rec.equipe, rec.titulo,
        rec.local, rec.formador, rec.carga_horaria, rec.inscritos,
        rec.publico.professores, rec.publico.pedagogos, rec.publico.gestores,
        rec.publico.tecnicos_adm, rec.publico.estudantes, rec.publico.comunidade_outros,
        rec.total_participantes, rec.origem, rec.observacoes
      ].map(escapeCsvCell).join(';'));
    });

    const filename = `formacoes_hub_ddpm_gte_${todayTag()}.csv`;
    Hub.utils.triggerDownload('\uFEFF' + lines.join('\r\n'), filename, 'text/csv;charset=utf-8');
    return { filename, count: (records || []).length };
  }

  function exportJSON(records, anonymousAttendance) {
    const safeAttendance = (anonymousAttendance || [])
      .map((p) => Hub.lgpd.validateAnonymousAttendance(p))
      .filter(Boolean);
    const payload = {
      sistema: 'HUB DDPM & GTE',
      schema_version: '1.1',
      gerado_em: new Date().toISOString(),
      contem_dados_pessoais: false,
      politica_lgpd: 'Somente dados estatísticos agregados e hashes anônimos (Art. 12 LGPD)',
      formacoes: (records || []).map((r) => Hub.lgpd.validateAggregatedRecord(r, r.origem)),
      presencas_anonimas: safeAttendance
    };
    const filename = `backup_hub_ddpm_gte_${todayTag()}.json`;
    Hub.utils.triggerDownload(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8');
    return { filename, count: payload.formacoes.length };
  }

  function downloadTemplateCSV() {
    const headers = [
      'mes_referencia', 'data', 'eixo', 'equipe', 'titulo', 'local',
      'formador', 'carga_horaria', 'inscritos', 'professores', 'pedagogos',
      'gestores', 'tecnicos_adm', 'estudantes', 'comunidade_outros', 'observacoes'
    ];
    const sampleDdpm = [
      '2026-12', '2026-12-18', 'ddpm_pedagogica', 'GFC — Gerência de Formação Continuada',
      'Exemplo — Encontro Pedagógico Mensal', 'Auditório DDPM', 'Equipe GFC', '4', '65',
      '40', '10', '5', '2', '0', '0', 'NÃO incluir nomes/CPFs de participantes'
    ];
    const sampleGte = [
      '2026-12', '2026-12-19', 'gte_te', 'GTE / EFEX — Espaços Formativos',
      'Exemplo — Oficina de Tecnologia Educacional', 'EFEX Centro', 'Equipe GTE', '4', '50',
      '25', '5', '3', '2', '10', '0', 'Valores: ddpm_pedagogica ou gte_te na coluna eixo'
    ];

    const csv = '\uFEFF' + [
      headers.join(';'),
      sampleDdpm.map(escapeCsvCell).join(';'),
      sampleGte.map(escapeCsvCell).join(';')
    ].join('\r\n');

    Hub.utils.triggerDownload(csv, 'modelo_importacao_hub_ddpm_gte.csv', 'text/csv;charset=utf-8');
  }

  Hub.sqlite = {
    exportSQLite,
    importSQLite,
    exportCSV,
    exportJSON,
    downloadTemplateCSV
  };
})(typeof window !== 'undefined' ? window : globalThis);
