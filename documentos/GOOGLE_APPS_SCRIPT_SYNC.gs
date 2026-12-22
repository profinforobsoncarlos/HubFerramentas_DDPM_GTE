/**
 * ==========================================================================
 * HUB DDPM & GTE — Google Apps Script Completo (Auto-Construtor + Sync)
 * Zero PHP • 3 Abas Padronizadas • Consulta de Cursista • LGPD-by-Design
 * ==========================================================================
 *
 * COMO USAR (resumo — passo a passo completo em GUIA_GOOGLE_PLANILHAS_E_APPS_SCRIPT.md):
 * 1. Crie uma planilha nova no Google Planilhas (na conta/pasta restrita da equipe).
 * 2. Vá em Extensões → Apps Script, apague o código padrão e cole todo este arquivo.
 * 3. Clique em Salvar (Ctrl + S) e recarregue a planilha no navegador.
 * 4. No menu superior da planilha aparecerá: "HUB DDPM & GTE".
 *    Clique em "1. Criar / Configurar Abas Automaticamente".
 * 5. Para conectar ao painel HUB:
 *    Clique em Implantar → Nova implantação → App da Web:
 *      - Executar como: Eu
 *      - Quem pode acessar: Qualquer pessoa (com token) OU seu domínio institucional
 *    Copie a URL ".../exec" e cole no HUB em "Importar / Sincronizar → Google Sheets".
 */

var SHEET_FORMACOES = 'Formacoes';
var SHEET_FREQUENCIA = 'Frequencia_Lista';
var SHEET_CONSULTA = 'Consulta_Cursista';

// Opção 1: E-mails autorizados (funciona automaticamente quando executado no mesmo domínio Workspace).
var EMAILS_CREDENCIADOS = [
  // 'coordenacao.gfc@rede.edu.br',
  // 'gerencia.gte@rede.edu.br'
];

// Opção 2: Token secreto de reserva (prefira configurar pelo menu "3. Configurar Token de Acesso").
var TOKEN_SECRETO_PADRAO = '';

// Colunas proibidas na saída JSON para o HUB (blindagem LGPD)
var BLOQUEIO_LGPD_COLUNAS = [
  'cpf', 'rg', 'cnh', 'email', 'e-mail', 'telefone', 'celular',
  'whatsapp', 'matricula', 'siape', 'endereco', 'assinatura', 'nascimento',
  'mae', 'pai', 'laudo', 'saude', 'deficiencia', 'pcd', 'foto'
];

var FORM_HEADERS = [
  'id',
  'data',
  'mes_referencia',
  'eixo',
  'equipe',
  'titulo',
  'local',
  'formador',
  'carga_horaria',
  'inscritos',
  'professores',
  'pedagogos',
  'gestores',
  'tecnicos_adm',
  'estudantes',
  'comunidade_outros',
  'total_participantes',
  'taxa_frequencia_pct',
  'observacoes'
];

var FREQ_HEADERS = [
  'data',
  'id_formacao',
  'eixo',
  'equipe',
  'formacao',
  'local',
  'carga_horaria',
  'matricula_funcional',
  'nome_cursista',
  'perfil_cargo',
  'presente'
];

/* ============================== MENU SUPERIOR ============================== */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('HUB DDPM & GTE')
    .addItem('1. Criar / Configurar Abas Automaticamente', 'setupPlanilhaHub')
    .addItem('2. Recalcular Totais de Formacoes pela Lista de Frequencia', 'sincronizarTotaisDaLista')
    .addSeparator()
    .addItem('3. Configurar Token de Acesso da Equipe', 'configurarTokenSeguro')
    .addItem('4. Auditar Saida LGPD (Teste)', 'testarAuditoriaLGPD')
    .addToUi();
}

/* =========================== AUTO-CONSTRUTOR 3 ABAS =========================== */
function setupPlanilhaHub() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var createdForm = false;
  var createdFreq = false;

  // -------------------- 1. Aba Formacoes --------------------
  var shForm = ss.getSheetByName(SHEET_FORMACOES);
  if (!shForm) {
    shForm = ss.insertSheet(SHEET_FORMACOES);
    createdForm = true;
  }
  configurarAbaFormacoes_(shForm, createdForm);

  // -------------------- 2. Aba Frequencia_Lista --------------------
  var shFreq = ss.getSheetByName(SHEET_FREQUENCIA);
  if (!shFreq) {
    shFreq = ss.insertSheet(SHEET_FREQUENCIA);
    createdFreq = true;
  }
  configurarAbaFrequencia_(shFreq, createdFreq);

  // -------------------- 3. Aba Consulta_Cursista --------------------
  var shCons = ss.getSheetByName(SHEET_CONSULTA);
  if (!shCons) {
    shCons = ss.insertSheet(SHEET_CONSULTA);
  }
  configurarAbaConsulta_(shCons);

  // Garante salt secreto LGPD criado
  getOrCreateSalt_();

  SpreadsheetApp.getUi().alert(
    'Planilha HUB DDPM & GTE configurada!\n\n' +
    'Abas prontas:\n' +
    '• Formacoes (base estatística que alimenta o painel)\n' +
    '• Frequencia_Lista (lista restrita com matrícula/nome)\n' +
    '• Consulta_Cursista (busca de quantas vezes um servidor participou)\n\n' +
    'Dica LGPD: mantenha esta planilha PRIVADA no Google Drive.'
  );
}

function configurarAbaFormacoes_(sheet, inserirExemplos) {
  sheet.getRange(1, 1, 1, FORM_HEADERS.length).setValues([FORM_HEADERS]);
  var headerRange = sheet.getRange(1, 1, 1, FORM_HEADERS.length);
  headerRange
    .setBackground('#0f766e')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setWrap(true);
  sheet.setFrozenRows(1);

  // Validação da coluna eixo (D)
  var eixoRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['ddpm_pedagogica', 'gte_te'], true)
    .setAllowInvalid(false)
    .setHelpText('Use ddpm_pedagogica (GFC e equipes pedagógicas) ou gte_te (GTE / Tecnologia Educacional).')
    .build();
  sheet.getRange('D2:D500').setDataValidation(eixoRule);

  // Formatos
  sheet.getRange('B2:B500').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('C2:C500').setNumberFormat('@');
  sheet.getRange('I2:I500').setNumberFormat('0.##');
  sheet.getRange('J2:Q500').setNumberFormat('0');
  sheet.getRange('R2:R500').setNumberFormat('0.0"%"');

  if (inserirExemplos && sheet.getLastRow() < 2) {
    var exemplos = [
      [
        'ex_ddpm_01', '2026-03-12', '2026-03', 'ddpm_pedagogica',
        'GFC — Gerência de Formação Continuada',
        'Exemplo — Encontro Pedagógico Mensal',
        'Auditório DDPM', 'Equipe GFC', 4, 40,
        24, 6, 4, 2, 0, 0, '', '',
        'Linha de exemplo — edite ou apague quando inserir dados reais.'
      ],
      [
        'ex_gte_01', '2026-03-19', '2026-03', 'gte_te',
        'GTE / EFEX — Espaços Formativos',
        'Exemplo — Oficina de Tecnologia Educacional',
        'EFEX Centro', 'Equipe GTE', 4, 30,
        18, 4, 3, 2, 0, 0, '', '',
        'Linha de exemplo — edite ou apague quando inserir dados reais.'
      ]
    ];
    sheet.getRange(2, 1, exemplos.length, FORM_HEADERS.length).setValues(exemplos);
  }

  // Fórmulas automáticas de total_participantes (Q) e taxa_frequencia_pct (R)
  var lastRow = Math.max(sheet.getLastRow(), 2);
  for (var r = 2; r <= lastRow; r++) {
    aplicarFormulasFormacao_(sheet, r);
  }

  var widths = [115, 100, 100, 130, 210, 250, 150, 160, 88, 80, 90, 90, 80, 96, 86, 118, 122, 118, 220];
  widths.forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
}

function aplicarFormulasFormacao_(sheet, rowNumber) {
  sheet.getRange(rowNumber, 17).setFormula('=SUM(K' + rowNumber + ':P' + rowNumber + ')');
  sheet.getRange(rowNumber, 18).setFormula('=IFERROR(IF(J' + rowNumber + '>0, ROUND(Q' + rowNumber + '/J' + rowNumber + '*100, 1), ""), "")');
}

function configurarAbaFrequencia_(sheet, inserirExemplos) {
  sheet.getRange(1, 1, 1, FREQ_HEADERS.length).setValues([FREQ_HEADERS]);
  sheet.getRange(1, 1, 1, FREQ_HEADERS.length)
    .setBackground('#1d4ed8')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setWrap(true);
  sheet.setFrozenRows(1);

  var eixoRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['ddpm_pedagogica', 'gte_te'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('C2:C2000').setDataValidation(eixoRule);

  var perfilRule = SpreadsheetApp.newDataValidation()
    .requireValueInList([
      'Professor',
      'Pedagogo / Coordenador',
      'Gestor / Diretor',
      'Técnico / Apoio Adm.',
      'Estudante',
      'Comunidade / Outros'
    ], true)
    .setAllowInvalid(true)
    .build();
  sheet.getRange('J2:J2000').setDataValidation(perfilRule);

  var presenteRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Sim', 'Não'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('K2:K2000').setDataValidation(presenteRule);

  sheet.getRange('A2:A2000').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('H2:H2000').setNumberFormat('@');
  sheet.getRange('G2:G2000').setNumberFormat('0.##');

  if (inserirExemplos && sheet.getLastRow() < 2) {
    var exemplos = [
      ['2026-03-12', 'ex_ddpm_01', 'ddpm_pedagogica', 'GFC — Gerência de Formação Continuada', 'Exemplo — Encontro Pedagógico Mensal', 'Auditório DDPM', 4, 'MAT-001', 'Servidor Exemplo 01', 'Professor', 'Sim'],
      ['2026-03-19', 'ex_gte_01', 'gte_te', 'GTE / EFEX — Espaços Formativos', 'Exemplo — Oficina de Tecnologia Educacional', 'EFEX Centro', 4, 'MAT-001', 'Servidor Exemplo 01', 'Professor', 'Sim'],
      ['2026-03-19', 'ex_gte_01', 'gte_te', 'GTE / EFEX — Espaços Formativos', 'Exemplo — Oficina de Tecnologia Educacional', 'EFEX Centro', 4, 'MAT-002', 'Servidor Exemplo 02', 'Pedagogo / Coordenador', 'Sim']
    ];
    sheet.getRange(2, 1, exemplos.length, FREQ_HEADERS.length).setValues(exemplos);
  }

  var widths = [100, 110, 128, 200, 240, 150, 92, 130, 210, 165, 86];
  widths.forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
}

function configurarAbaConsulta_(sheet) {
  sheet.clear();
  sheet.getRange('A1:H1').merge()
    .setValue('CONSULTA DE PARTICIPAÇÃO POR CURSISTA (ACESSO RESTRITO — LGPD)')
    .setBackground('#0f172a')
    .setFontColor('#ffffff')
    .setFontSize(13)
    .setFontWeight('bold')
    .setHorizontalAlignment('left')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 34);

  sheet.getRange('A2:H2').merge()
    .setValue('Digite a Matrícula Funcional ou parte do Nome em B4. Use D4 e F4 para filtrar por qualquer período (mensal, bimestral, trimestral, semestral, anual ou data livre). Os dados nominais permanecem apenas nesta planilha privada.')
    .setBackground('#f1f5f9')
    .setFontColor('#334155')
    .setWrap(true);
  sheet.setRowHeight(2, 34);

  // Filtros na linha 4
  sheet.getRange('A4').setValue('Matrícula ou Nome:').setFontWeight('bold').setHorizontalAlignment('right');
  sheet.getRange('B4').setValue('').setBackground('#fef9c3').setBorder(true, true, true, true, false, false);

  sheet.getRange('C4').setValue('Data Início:').setFontWeight('bold').setHorizontalAlignment('right');
  sheet.getRange('D4').setNumberFormat('yyyy-mm-dd').setBackground('#fef9c3').setBorder(true, true, true, true, false, false);

  sheet.getRange('E4').setValue('Data Fim:').setFontWeight('bold').setHorizontalAlignment('right');
  sheet.getRange('F4').setNumberFormat('yyyy-mm-dd').setBackground('#fef9c3').setBorder(true, true, true, true, false, false);

  // Cartões resumo (linhas 6 e 7)
  sheet.getRange('A6:B6').merge().setValue('TOTAL DE PARTICIPAÇÕES').setBackground('#e2e8f0').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange('C6:D6').merge().setValue('DDPM PEDAGÓGICA (GFC)').setBackground('#d1fae5').setFontColor('#065f46').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange('E6:F6').merge().setValue('GTE (TEC. EDUCACIONAL)').setBackground('#dbeafe').setFontColor('#1e40af').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange('G6:H6').merge().setValue('CARGA HORÁRIA TOTAL (h)').setBackground('#e0f2fe').setFontColor('#075985').setFontWeight('bold').setHorizontalAlignment('center');

  sheet.getRange('A7:B7').merge()
    .setFormula('=IF(OR(A10="", A10="Nenhum registro encontrado"), 0, COUNTA(A10:A))')
    .setFontSize(18).setFontWeight('bold').setHorizontalAlignment('center');
  sheet.getRange('C7:D7').merge()
    .setFormula('=COUNTIF(B10:B, "ddpm_pedagogica")')
    .setFontSize(18).setFontWeight('bold').setFontColor('#047857').setHorizontalAlignment('center');
  sheet.getRange('E7:F7').merge()
    .setFormula('=COUNTIF(B10:B, "gte_te")')
    .setFontSize(18).setFontWeight('bold').setFontColor('#1d4ed8').setHorizontalAlignment('center');
  sheet.getRange('G7:H7').merge()
    .setFormula('=SUM(F10:F)')
    .setFontSize(18).setFontWeight('bold').setFontColor('#0369a1').setHorizontalAlignment('center');

  // Cabeçalho da tabela de resultados (linha 9)
  var cols = ['Data', 'Eixo', 'Equipe', 'Formação', 'Local', 'Carga (h)', 'Matrícula', 'Nome do Cursista'];
  sheet.getRange(9, 1, 1, cols.length).setValues([cols])
    .setBackground('#0f766e').setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.setFrozenRows(9);

  // Fórmula FILTER compatível com Google Sheets (setFormula exige nomes em inglês)
  var filterFormula =
    '=IFERROR(FILTER(' +
    '{' + SHEET_FREQUENCIA + '!A2:A, ' + SHEET_FREQUENCIA + '!C2:C, ' + SHEET_FREQUENCIA + '!D2:D, ' +
    SHEET_FREQUENCIA + '!E2:E, ' + SHEET_FREQUENCIA + '!F2:F, ' + SHEET_FREQUENCIA + '!G2:G, ' +
    SHEET_FREQUENCIA + '!H2:H, ' + SHEET_FREQUENCIA + '!I2:I}, ' +
    SHEET_FREQUENCIA + '!A2:A<>"", ' +
    SHEET_FREQUENCIA + '!K2:K="Sim", ' +
    'IF(LEN(B4)=0, ' + SHEET_FREQUENCIA + '!A2:A<>"", ISNUMBER(SEARCH(B4, ' + SHEET_FREQUENCIA + '!H2:H & " " & ' + SHEET_FREQUENCIA + '!I2:I))), ' +
    'IF(LEN(D4)=0, ' + SHEET_FREQUENCIA + '!A2:A<>"", ' + SHEET_FREQUENCIA + '!A2:A>=D4), ' +
    'IF(LEN(F4)=0, ' + SHEET_FREQUENCIA + '!A2:A<>"", ' + SHEET_FREQUENCIA + '!A2:A<=F4)' +
    '), "Nenhum registro encontrado")';

  sheet.getRange('A10').setFormula(filterFormula);
  sheet.getRange('A10:A500').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('F10:F500').setNumberFormat('0.##');

  var widths = [110, 125, 190, 240, 145, 90, 125, 210];
  widths.forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
}

/* ==================== SINCRONIZAR TOTAIS DA LISTA → FORMACOES ==================== */
function classificarPerfil_(raw) {
  var norm = normalizeStr_(raw);
  if (/(professor|docente|educador|regente)/.test(norm)) return 'professores';
  if (/(pedagog|coordenad|supervis|orientad)/.test(norm)) return 'pedagogos';
  if (/(gestor|diretor|vice|gerente|chefe)/.test(norm)) return 'gestores';
  if (/(tecnic|administrativ|adm|secretar|apoio|auxiliar)/.test(norm)) return 'tecnicos_adm';
  if (/(estudant|aluno|discent)/.test(norm)) return 'estudantes';
  return 'comunidade_outros';
}

function sincronizarTotaisDaLista() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var shForm = ss.getSheetByName(SHEET_FORMACOES);
  var shFreq = ss.getSheetByName(SHEET_FREQUENCIA);
  if (!shForm || !shFreq) {
    SpreadsheetApp.getUi().alert('Execute primeiro "1. Criar / Configurar Abas Automaticamente".');
    return;
  }

  var freqData = shFreq.getDataRange().getValues();
  if (freqData.length < 2) {
    SpreadsheetApp.getUi().alert('Não há registros em Frequencia_Lista.');
    return;
  }

  var contagem = {};
  for (var i = 1; i < freqData.length; i++) {
    var row = freqData[i];
    var idForm = String(row[1] || '').trim();
    var presente = normalizeStr_(row[10]);
    if (!idForm || (presente !== 'sim' && presente !== 's' && presente !== 'presente' && presente !== 'true' && presente !== '1')) {
      continue;
    }
    if (!contagem[idForm]) {
      contagem[idForm] = {
        professores: 0, pedagogos: 0, gestores: 0,
        tecnicos_adm: 0, estudantes: 0, comunidade_outros: 0
      };
    }
    var perfil = classificarPerfil_(row[9]);
    contagem[idForm][perfil] += 1;
  }

  var formData = shForm.getDataRange().getValues();
  var atualizadas = 0;
  for (var r = 1; r < formData.length; r++) {
    var id = String(formData[r][0] || '').trim();
    if (id && contagem[id]) {
      var c = contagem[id];
      shForm.getRange(r + 1, 11, 1, 6).setValues([[
        c.professores, c.pedagogos, c.gestores,
        c.tecnicos_adm, c.estudantes, c.comunidade_outros
      ]]);
      aplicarFormulasFormacao_(shForm, r + 1);
      atualizadas += 1;
    }
  }

  SpreadsheetApp.getUi().alert('Totais recalculados para ' + atualizadas + ' formação(ões) com base em Frequencia_Lista!');
}

/* ========================= TOKEN E SEGURANÇA / LGPD ========================= */
function configurarTokenSeguro() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt(
    'Configurar Token de Acesso da Equipe',
    'Digite uma senha/chave forte para proteger o Web App (deixe em branco para remover):',
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var token = String(res.getResponseText() || '').trim();
  if (token) {
    PropertiesService.getScriptProperties().setProperty('HUB_TOKEN', token);
    ui.alert('Token salvo com segurança nas Propriedades do Script!');
  } else {
    PropertiesService.getScriptProperties().deleteProperty('HUB_TOKEN');
    ui.alert('Token removido.');
  }
}

function getOrCreateSalt_() {
  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('HUB_LGPD_SALT');
  if (!salt) {
    salt = Utilities.getUuid() + '_' + Date.now();
    props.setProperty('HUB_LGPD_SALT', salt);
  }
  return salt;
}

function hashAnonimo_(valor) {
  var clean = normalizeStr_(valor);
  if (!clean) return '';
  var salt = getOrCreateSalt_();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + clean, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < 8; i++) {
    var b = (digest[i] < 0 ? digest[i] + 256 : digest[i]).toString(16);
    hex += (b.length === 1 ? '0' : '') + b;
  }
  return 'h_' + hex;
}

function normalizeStr_(val) {
  return String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function isColunaProibidaLGPD_(header) {
  var norm = normalizeStr_(header);
  if (!norm) return true;
  if (norm === 'nome' || norm === 'nome completo' || norm === 'participante' || norm === 'servidor' || norm === 'aluno') {
    return true;
  }
  return BLOQUEIO_LGPD_COLUNAS.some(function (termo) {
    return norm.indexOf(termo) !== -1;
  });
}

function redactText_(val) {
  return String(val || '')
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF REMOVIDO]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL REMOVIDO]')
    .replace(/(?:\+?55\s?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g, '[TEL REMOVIDO]');
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function validarAcesso_(tokenFornecido, gerencia) {
  if (EMAILS_CREDENCIADOS.length > 0) {
    var activeEmail = String(Session.getActiveUser().getEmail() || '').toLowerCase().trim();
    var allowed = EMAILS_CREDENCIADOS.map(function (em) { return em.toLowerCase().trim(); });
    if (!activeEmail || allowed.indexOf(activeEmail) === -1) {
      return { ok: false, error: 'Acesso negado: conta Google não credenciada.' };
    }
  }

  var props = PropertiesService.getScriptProperties();
  var tokenGeral = props.getProperty('HUB_TOKEN') || TOKEN_SECRETO_PADRAO;
  var provided = String(tokenFornecido || '').trim();
  var gerKey = String(gerencia || '').toUpperCase().replace(/[^A-Z0-9_]/g, '');
  var mapGerencia = {
    GFC: 'HUB_TOKEN_GFC',
    GTE: 'HUB_TOKEN_GTE',
    DDPM_DIRECAO: 'HUB_TOKEN_DDPM',
    DDPM: 'HUB_TOKEN_DDPM'
  };
  var tokenGerencia = mapGerencia[gerKey] ? props.getProperty(mapGerencia[gerKey]) : '';

  if (tokenGerencia) {
    if (provided !== tokenGerencia && (!tokenGeral || provided !== tokenGeral)) {
      return { ok: false, error: 'Acesso negado: token inválido para a gerência ' + gerKey + '.' };
    }
    return { ok: true };
  }

  if (tokenGeral) {
    if (provided !== tokenGeral) {
      return { ok: false, error: 'Acesso negado: token inválido ou ausente.' };
    }
  }
  return { ok: true };
}

function formatDateIso_(value) {
  if (!value) return '';
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone() || 'America/Manaus', 'yyyy-MM-dd');
  }
  var s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return s;
}

/* ==================== API LEITURA (doGet) ==================== */
function doGet(e) {
  try {
    var token = (e && e.parameter && e.parameter.token) ? e.parameter.token : '';
    var gerencia = (e && e.parameter && e.parameter.gerencia) ? e.parameter.gerencia : '';
    var auth = validarAcesso_(token, gerencia);
    if (!auth.ok) return jsonResponse_({ error: auth.error });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var shForm = ss.getSheetByName(SHEET_FORMACOES) || ss.getSheetByName('Formacoes_Consolidadas');
    if (!shForm) {
      return jsonResponse_({ error: 'Aba "' + SHEET_FORMACOES + '" não encontrada. Execute o menu HUB DDPM & GTE.' });
    }

    var values = shForm.getDataRange().getValues();
    var colunasBloqueadas = [];
    var formacoes = [];

    if (values.length >= 2) {
      var headers = values[0];
      var permitidas = [];
      headers.forEach(function (h, idx) {
        if (isColunaProibidaLGPD_(h)) {
          colunasBloqueadas.push(h);
        } else {
          permitidas.push({ idx: idx, name: String(h).trim() });
        }
      });

      for (var r = 1; r < values.length; r++) {
        var row = values[r];
        var hasData = row.some(function (cell) { return String(cell || '').trim() !== ''; });
        if (!hasData) continue;
        var obj = {};
        permitidas.forEach(function (col) {
          var v = row[col.idx];
          obj[col.name] = (col.name === 'data') ? formatDateIso_(v) : v;
        });
        if (obj.observacoes) obj.observacoes = redactText_(obj.observacoes);
        formacoes.push(obj);
      }
    }

    // Presenças anonimizadas por hash irreversível (permite contar cursistas únicos em qualquer data!)
    var presencasAnonimas = [];
    var shFreq = ss.getSheetByName(SHEET_FREQUENCIA);
    if (shFreq && shFreq.getLastRow() >= 2) {
      var fVals = shFreq.getDataRange().getValues();
      for (var i = 1; i < fVals.length; i++) {
        var fr = fVals[i];
        var presente = normalizeStr_(fr[10]);
        if (presente !== 'sim' && presente !== 's' && presente !== 'presente' && presente !== 'true' && presente !== '1') {
          continue;
        }
        var identificador = String(fr[7] || '').trim() || String(fr[8] || '').trim();
        var hash = hashAnonimo_(identificador);
        if (!hash) continue;
        presencasAnonimas.push({
          id_formacao: String(fr[1] || '').trim(),
          data: formatDateIso_(fr[0]),
          eixo: normalizeStr_(fr[2]).indexOf('gte') !== -1 ? 'gte_te' : 'ddpm_pedagogica',
          hash_cursista: hash
        });
      }
    }

    return jsonResponse_({
      sistema: 'HUB DDPM & GTE',
      gerado_em: new Date().toISOString(),
      contem_dados_pessoais: false,
      colunas_bloqueadas_lgpd: colunasBloqueadas,
      total: formacoes.length,
      total_presencas_anonimas: presencasAnonimas.length,
      formacoes: formacoes,
      presencas_anonimas: presencasAnonimas
    });
  } catch (err) {
    return jsonResponse_({ error: String(err && err.message ? err.message : err) });
  }
}

/* ==================== API GRAVAÇÃO (doPost) ==================== */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    var auth = validarAcesso_(payload.token || (e && e.parameter && e.parameter.token), payload.gerencia || (e && e.parameter && e.parameter.gerencia));
    if (!auth.ok) return jsonResponse_({ error: auth.error });

    var incoming = Array.isArray(payload.records)
      ? payload.records
      : (payload.record ? [payload.record] : []);

    if (incoming.length === 0) {
      return jsonResponse_({ error: 'Nenhum registro enviado para gravação.' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var shForm = ss.getSheetByName(SHEET_FORMACOES);
    if (!shForm) {
      return jsonResponse_({ error: 'Aba "' + SHEET_FORMACOES + '" não encontrada.' });
    }

    // Indexa IDs existentes
    var existingMap = {};
    var lastRow = shForm.getLastRow();
    if (lastRow >= 2) {
      var idValues = shForm.getRange(2, 1, lastRow - 1, 1).getValues();
      idValues.forEach(function (r, idx) {
        var existingId = String(r[0] || '').trim();
        if (existingId) existingMap[existingId] = idx + 2;
      });
    }

    var inserted = 0;
    var updated = 0;

    incoming.forEach(function (rec) {
      if (!rec || typeof rec !== 'object') return;
      var id = String(rec.id || '').trim() || ('frm_' + Date.now());
      var dataIso = formatDateIso_(rec.data) || new Date().toISOString().slice(0, 10);
      var mesRef = String(rec.mes_referencia || dataIso.slice(0, 7)).slice(0, 7);
      var eixo = rec.eixo === 'gte_te' ? 'gte_te' : 'ddpm_pedagogica';
      var pub = rec.publico || rec;

      var rowVals = [
        id,
        dataIso,
        mesRef,
        eixo,
        redactText_(rec.equipe || ''),
        redactText_(rec.titulo || ''),
        redactText_(rec.local || ''),
        redactText_(rec.formador || ''),
        Number(rec.carga_horaria) || 0,
        Math.max(0, Math.floor(Number(rec.inscritos) || 0)),
        Math.max(0, Math.floor(Number(pub.professores) || 0)),
        Math.max(0, Math.floor(Number(pub.pedagogos) || 0)),
        Math.max(0, Math.floor(Number(pub.gestores) || 0)),
        Math.max(0, Math.floor(Number(pub.tecnicos_adm) || 0)),
        Math.max(0, Math.floor(Number(pub.estudantes) || 0)),
        Math.max(0, Math.floor(Number(pub.comunidade_outros) || 0)),
        '', // fórmula Q
        '', // fórmula R
        redactText_(rec.observacoes || '')
      ];

      var targetRow;
      if (existingMap[id]) {
        targetRow = existingMap[id];
        updated += 1;
      } else {
        targetRow = Math.max(shForm.getLastRow() + 1, 2);
        existingMap[id] = targetRow;
        inserted += 1;
      }
      shForm.getRange(targetRow, 1, 1, FORM_HEADERS.length).setValues([rowVals]);
      aplicarFormulasFormacao_(shForm, targetRow);
    });

    return jsonResponse_({
      ok: true,
      inserted: inserted,
      updated: updated,
      total_recebido: incoming.length
    });
  } catch (err) {
    return jsonResponse_({ error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/* ==================== AUDITORIA INTERNA LGPD ==================== */
function testarAuditoriaLGPD() {
  var result = doGet({ parameter: { token: PropertiesService.getScriptProperties().getProperty('HUB_TOKEN') || TOKEN_SECRETO_PADRAO } });
  var json = JSON.parse(result.getContent());
  if (json.error) {
    SpreadsheetApp.getUi().alert('Erro na auditoria: ' + json.error);
    return;
  }
  SpreadsheetApp.getUi().alert(
    'Auditoria LGPD OK!\n\n' +
    '• Formações enviadas ao HUB: ' + json.total + '\n' +
    '• Presenças anonimizadas (hash): ' + json.total_presencas_anonimas + '\n' +
    '• Contém dados pessoais: ' + (json.contem_dados_pessoais ? 'SIM' : 'NÃO') + '\n' +
    '• Colunas bloqueadas automaticamente: ' + (json.colunas_bloqueadas_lgpd.join(', ') || 'nenhuma')
  );
}
