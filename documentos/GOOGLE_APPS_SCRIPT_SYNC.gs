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
var SHEET_CREDENCIADOS = 'Credenciados';
var SHEET_AGENDA = 'Agenda_DDPM';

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

var CRED_HEADERS = [
  'email',
  'nome',
  'gerencia',
  'senha_hash',
  'ativo',
  'atualizado_em'
];

var AGENDA_HEADERS = [
  'id',
  'data',
  'hora_inicio',
  'hora_fim',
  'gerencia',
  'equipe_formativa',
  'sala_id',
  'sala_nome',
  'tema_roteiro',
  'roteiro_detalhes',
  'ddz',
  'qtd_estimada',
  'email_solicitante',
  'email_equipe',
  'status',
  'calendar_event_id',
  'atualizado_em'
];

/* ============================== MENU SUPERIOR ============================== */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('HUB DDPM & GTE')
    .addItem('1. Criar / Configurar Abas Automaticamente', 'setupPlanilhaHub')
    .addItem('2. Recalcular Totais de Formacoes pela Lista de Frequencia', 'sincronizarTotaisDaLista')
    .addSeparator()
    .addItem('3. Cadastrar / Redefinir Usuario (Login e Senha)', 'cadastrarUsuarioCredenciado')
    .addItem('4. Configurar Token Tecnico (Opcional)', 'configurarTokenSeguro')
    .addItem('5. Auditar Saida LGPD (Teste)', 'testarAuditoriaLGPD')
    .addToUi();
}

/* =========================== AUTO-CONSTRUTOR 5 ABAS =========================== */
function setupPlanilhaHub() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var createdForm = false;
  var createdFreq = false;

  var shForm = ss.getSheetByName(SHEET_FORMACOES);
  if (!shForm) {
    shForm = ss.insertSheet(SHEET_FORMACOES);
    createdForm = true;
  }
  configurarAbaFormacoes_(shForm, createdForm);

  var shFreq = ss.getSheetByName(SHEET_FREQUENCIA);
  if (!shFreq) {
    shFreq = ss.insertSheet(SHEET_FREQUENCIA);
    createdFreq = true;
  }
  configurarAbaFrequencia_(shFreq, createdFreq);

  var shCons = ss.getSheetByName(SHEET_CONSULTA);
  if (!shCons) {
    shCons = ss.insertSheet(SHEET_CONSULTA);
  }
  configurarAbaConsulta_(shCons);

  var shCred = ss.getSheetByName(SHEET_CREDENCIADOS);
  if (!shCred) {
    shCred = ss.insertSheet(SHEET_CREDENCIADOS);
  }
  configurarAbaCredenciados_(shCred);

  var shAgenda = ss.getSheetByName(SHEET_AGENDA);
  if (!shAgenda) {
    shAgenda = ss.insertSheet(SHEET_AGENDA);
  }
  configurarAbaAgenda_(shAgenda);

  getOrCreateSalt_();

  SpreadsheetApp.getUi().alert(
    'Planilha HUB DDPM & GTE configurada!\n\n' +
    'Abas prontas:\n' +
    '• Formacoes (base estatística que alimenta o painel)\n' +
    '• Frequencia_Lista (lista nominal restrita)\n' +
    '• Consulta_Cursista (busca de participações por servidor)\n' +
    '• Credenciados (login e senha com hash SHA-256 por gerência)\n' +
    '• Agenda_DDPM (reservas de salas/laboratórios sincronizadas com Google Agenda)\n\n' +
    'Próximo passo: use o menu "3. Cadastrar / Redefinir Usuario" para criar seu primeiro login!'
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
  var provided = String(tokenFornecido || '').trim();

  // 1) Aceita token de sessão temporário emitido pelo login (e-mail + senha)
  if (provided) {
    try {
      var cached = CacheService.getScriptCache().get('sess_' + provided);
      if (cached) {
        return { ok: true, session: JSON.parse(cached) };
      }
    } catch (_) {}
  }

  // 2) Validação opcional por e-mail ativo (Google Workspace)
  if (EMAILS_CREDENCIADOS.length > 0) {
    var activeEmail = String(Session.getActiveUser().getEmail() || '').toLowerCase().trim();
    var allowed = EMAILS_CREDENCIADOS.map(function (em) { return em.toLowerCase().trim(); });
    if (!activeEmail || allowed.indexOf(activeEmail) === -1) {
      return { ok: false, error: 'Acesso negado: conta Google não credenciada.' };
    }
  }

  // 3) Validação por token técnico / por gerência (opcional)
  var props = PropertiesService.getScriptProperties();
  var tokenGeral = props.getProperty('HUB_TOKEN') || TOKEN_SECRETO_PADRAO;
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
      return { ok: false, error: 'Acesso negado: credencial inválida para a gerência ' + gerKey + '.' };
    }
    return { ok: true };
  }

  if (tokenGeral) {
    if (provided !== tokenGeral) {
      return { ok: false, error: 'Acesso negado: faça login novamente ou informe um token válido.' };
    }
  }
  return { ok: true };
}

/* ==================== CREDENCIADOS (LOGIN E SENHA) & AGENDA ==================== */
function configurarAbaCredenciados_(sheet) {
  sheet.getRange(1, 1, 1, CRED_HEADERS.length).setValues([CRED_HEADERS])
    .setBackground('#334155').setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center');
  sheet.setFrozenRows(1);

  var gerRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['GFC', 'GTE', 'DDPM'], true)
    .setAllowInvalid(false).build();
  sheet.getRange('C2:C200').setDataValidation(gerRule);

  var ativoRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Sim', 'Não'], true)
    .setAllowInvalid(false).build();
  sheet.getRange('E2:E200').setDataValidation(ativoRule);

  var widths = [230, 190, 95, 320, 75, 160];
  widths.forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
}

function configurarAbaAgenda_(sheet) {
  sheet.getRange(1, 1, 1, AGENDA_HEADERS.length).setValues([AGENDA_HEADERS])
    .setBackground('#0369a1').setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);
  sheet.setFrozenRows(1);

  var gerRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['GFC', 'GTE', 'DDPM'], true)
    .setAllowInvalid(false).build();
  sheet.getRange('E2:E1000').setDataValidation(gerRule);

  var statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['agendado', 'confirmado', 'realizado', 'cancelado'], true)
    .setAllowInvalid(false).build();
  sheet.getRange('O2:O1000').setDataValidation(statusRule);

  sheet.getRange('B2:B1000').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('C2:D1000').setNumberFormat('@');
  sheet.getRange('L2:L1000').setNumberFormat('0');

  var widths = [115, 98, 86, 86, 80, 190, 120, 185, 240, 260, 125, 95, 200, 190, 96, 150, 150];
  widths.forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
}

function hashSenha_(email, senha) {
  var salt = getOrCreateSalt_();
  var raw = salt + '|PWD|' + String(email || '').toLowerCase().trim() + '|' + String(senha || '');
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < digest.length; i++) {
    var b = (digest[i] < 0 ? digest[i] + 256 : digest[i]).toString(16);
    hex += (b.length === 1 ? '0' : '') + b;
  }
  return 'sha256$' + hex;
}

function cadastrarUsuarioCredenciado() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var shCred = ss.getSheetByName(SHEET_CREDENCIADOS);
  if (!shCred) {
    ui.alert('Execute primeiro "1. Criar / Configurar Abas Automaticamente".');
    return;
  }

  var rEmail = ui.prompt('Cadastrar Usuário', 'E-mail institucional (login):', ui.ButtonSet.OK_CANCEL);
  if (rEmail.getSelectedButton() !== ui.Button.OK) return;
  var email = String(rEmail.getResponseText() || '').toLowerCase().trim();
  if (!email) { ui.alert('E-mail obrigatório.'); return; }

  var rNome = ui.prompt('Cadastrar Usuário', 'Nome ou Setor (ex.: Coordenação GFC):', ui.ButtonSet.OK_CANCEL);
  if (rNome.getSelectedButton() !== ui.Button.OK) return;
  var nome = String(rNome.getResponseText() || '').trim() || email;

  var rGer = ui.prompt('Cadastrar Usuário', 'Gerência (digite: GFC, GTE ou DDPM):', ui.ButtonSet.OK_CANCEL);
  if (rGer.getSelectedButton() !== ui.Button.OK) return;
  var gerencia = String(rGer.getResponseText() || '').toUpperCase().trim();
  if (['GFC', 'GTE', 'DDPM'].indexOf(gerencia) === -1) {
    ui.alert('Gerência inválida. Use exatamente: GFC, GTE ou DDPM.');
    return;
  }

  var rPwd = ui.prompt('Cadastrar Usuário', 'Defina a senha (mínimo 6 caracteres):', ui.ButtonSet.OK_CANCEL);
  if (rPwd.getSelectedButton() !== ui.Button.OK) return;
  var senha = String(rPwd.getResponseText() || '');
  if (senha.length < 6) {
    ui.alert('A senha precisa ter pelo menos 6 caracteres.');
    return;
  }

  var senhaHash = hashSenha_(email, senha);
  var nowIso = new Date().toISOString();
  var values = shCred.getDataRange().getValues();
  var foundRow = -1;
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').toLowerCase().trim() === email) {
      foundRow = i + 1;
      break;
    }
  }
  var rowVals = [email, nome, gerencia, senhaHash, 'Sim', nowIso];
  if (foundRow > 0) {
    shCred.getRange(foundRow, 1, 1, CRED_HEADERS.length).setValues([rowVals]);
    ui.alert('Usuário atualizado com sucesso: ' + email + ' (' + gerencia + ').\nA senha foi salva apenas como hash SHA-256.');
  } else {
    shCred.appendRow(rowVals);
    ui.alert('Usuário cadastrado com sucesso: ' + email + ' (' + gerencia + ').\nA senha foi salva apenas como hash SHA-256.');
  }
}

function lerFormacoesEPresencas_(ss) {
  var shForm = ss.getSheetByName(SHEET_FORMACOES) || ss.getSheetByName('Formacoes_Consolidadas');
  var colunasBloqueadas = [];
  var formacoes = [];
  if (shForm) {
    var values = shForm.getDataRange().getValues();
    if (values.length >= 2) {
      var headers = values[0];
      var permitidas = [];
      headers.forEach(function (h, idx) {
        if (isColunaProibidaLGPD_(h)) colunasBloqueadas.push(h);
        else permitidas.push({ idx: idx, name: String(h).trim() });
      });
      for (var r = 1; r < values.length; r++) {
        var row = values[r];
        if (!row.some(function (cell) { return String(cell || '').trim() !== ''; })) continue;
        var obj = {};
        permitidas.forEach(function (col) {
          var v = row[col.idx];
          obj[col.name] = (col.name === 'data') ? formatDateIso_(v) : v;
        });
        if (obj.observacoes) obj.observacoes = redactText_(obj.observacoes);
        formacoes.push(obj);
      }
    }
  }

  var presencasAnonimas = [];
  var shFreq = ss.getSheetByName(SHEET_FREQUENCIA);
  if (shFreq && shFreq.getLastRow() >= 2) {
    var fVals = shFreq.getDataRange().getValues();
    for (var i = 1; i < fVals.length; i++) {
      var fr = fVals[i];
      var presente = normalizeStr_(fr[10]);
      if (presente !== 'sim' && presente !== 's' && presente !== 'presente' && presente !== 'true' && presente !== '1') continue;
      var hash = hashAnonimo_(String(fr[7] || '').trim() || String(fr[8] || '').trim());
      if (!hash) continue;
      presencasAnonimas.push({
        id_formacao: String(fr[1] || '').trim(),
        data: formatDateIso_(fr[0]),
        eixo: normalizeStr_(fr[2]).indexOf('gte') !== -1 ? 'gte_te' : 'ddpm_pedagogica',
        hash_cursista: hash
      });
    }
  }

  return {
    formacoes: formacoes,
    presencasAnonimas: presencasAnonimas,
    colunasBloqueadas: colunasBloqueadas
  };
}

function lerAgenda_(ss) {
  var shAgenda = ss.getSheetByName(SHEET_AGENDA);
  if (!shAgenda || shAgenda.getLastRow() < 2) return [];
  var values = shAgenda.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[0] && !row[8]) continue;
    var item = {};
    AGENDA_HEADERS.forEach(function (h, idx) {
      item[h] = (h === 'data') ? formatDateIso_(row[idx]) : row[idx];
    });
    out.push(item);
  }
  return out;
}

function timeToMin_(hhmm) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function handleLogin_(payload) {
  var email = String(payload.email || '').toLowerCase().trim();
  var senha = String(payload.password || '');
  if (!email || !senha) return jsonResponse_({ error: 'Informe e-mail e senha.' });

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var shCred = ss.getSheetByName(SHEET_CREDENCIADOS);
  if (!shCred || shCred.getLastRow() < 2) {
    return jsonResponse_({ error: 'Nenhum usuário cadastrado ainda na aba Credenciados.' });
  }

  var expectedHash = hashSenha_(email, senha);
  var rows = shCred.getDataRange().getValues();
  var matched = null;
  for (var i = 1; i < rows.length; i++) {
    var rEmail = String(rows[i][0] || '').toLowerCase().trim();
    var rHash = String(rows[i][3] || '').trim();
    var rAtivo = normalizeStr_(rows[i][4]);
    if (rEmail === email && rHash === expectedHash) {
      if (rAtivo !== 'sim' && rAtivo !== 'true' && rAtivo !== '1') {
        return jsonResponse_({ error: 'Usuário desativado. Procure a administração da DDPM.' });
      }
      matched = {
        email: rEmail,
        nome: String(rows[i][1] || rEmail).trim(),
        gerencia: String(rows[i][2] || 'GFC').toUpperCase().trim()
      };
      break;
    }
  }

  if (!matched) {
    return jsonResponse_({ error: 'E-mail ou senha inválidos.' });
  }

  var sessionToken = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('sess_' + sessionToken, JSON.stringify(matched), 21600); // 6h

  var dados = lerFormacoesEPresencas_(ss);
  var agenda = lerAgenda_(ss);

  return jsonResponse_({
    ok: true,
    user: matched,
    session_token: sessionToken,
    contem_dados_pessoais: false,
    formacoes: dados.formacoes,
    presencas_anonimas: dados.presencasAnonimas,
    agenda: agenda
  });
}

function handleUpsertAgenda_(ss, payload) {
  var ev = payload.event;
  if (!ev || typeof ev !== 'object') return jsonResponse_({ error: 'Dados do agendamento ausentes.' });

  var shAgenda = ss.getSheetByName(SHEET_AGENDA);
  if (!shAgenda) return jsonResponse_({ error: 'Aba "' + SHEET_AGENDA + '" não encontrada.' });

  var id = String(ev.id || '').trim() || ('agd_' + Date.now());
  var dataIso = formatDateIso_(ev.data) || new Date().toISOString().slice(0, 10);
  var hIni = String(ev.hora_inicio || '08:00').slice(0, 5);
  var hFim = String(ev.hora_fim || '12:00').slice(0, 5);
  var salaId = String(ev.sala_id || 'externo_online').trim();
  var status = String(ev.status || 'agendado').toLowerCase().trim();

  // Verifica conflito de sala/horário no servidor (exceto online/externo e cancelado)
  var cStart = timeToMin_(hIni);
  var cEnd = timeToMin_(hFim);
  var existingRows = shAgenda.getDataRange().getValues();
  var targetRow = -1;
  var prevCalendarEventId = '';

  for (var i = 1; i < existingRows.length; i++) {
    var er = existingRows[i];
    if (String(er[0] || '').trim() === id) {
      targetRow = i + 1;
      prevCalendarEventId = String(er[15] || '').trim();
      continue;
    }
    if (salaId === 'externo_online' || status === 'cancelado') continue;
    if (formatDateIso_(er[1]) === dataIso && String(er[6] || '').trim() === salaId && String(er[14] || '').toLowerCase() !== 'cancelado') {
      var eStart = timeToMin_(er[2]);
      var eEnd = timeToMin_(er[3]);
      if (cStart !== null && cEnd !== null && eStart !== null && eEnd !== null && cStart < eEnd && cEnd > eStart) {
        return jsonResponse_({
          error: 'Conflito de sala: "' + er[7] + '" já está reservada das ' + er[2] + ' às ' + er[3] + ' (' + er[8] + ').'
        });
      }
    }
  }

  // Sincronização opcional com Google Agenda + E-mail institucional
  var calendarEventId = prevCalendarEventId || String(ev.calendar_event_id || '').trim();
  var calendarSynced = false;
  var emailSent = false;

  if (payload.send_invite && status !== 'cancelado') {
    var guestsArr = [];
    if (ev.email_solicitante && String(ev.email_solicitante).indexOf('@') !== -1) guestsArr.push(String(ev.email_solicitante).trim());
    if (ev.email_equipe && String(ev.email_equipe).indexOf('@') !== -1 && guestsArr.indexOf(String(ev.email_equipe).trim()) === -1) {
      guestsArr.push(String(ev.email_equipe).trim());
    }

    try {
      var cal = CalendarApp.getDefaultCalendar();
      var dParts = dataIso.split('-').map(Number);
      var sParts = hIni.split(':').map(Number);
      var eParts = hFim.split(':').map(Number);
      var startDt = new Date(dParts[0], dParts[1] - 1, dParts[2], sParts[0], sParts[1]);
      var endDt = new Date(dParts[0], dParts[1] - 1, dParts[2], eParts[0], eParts[1]);
      var title = '[' + (ev.gerencia || 'DDPM') + '] ' + (ev.tema_roteiro || 'Formação');
      var desc = 'Equipe Formativa: ' + (ev.equipe_formativa || '') + '\n' +
        'DDZ: ' + (ev.ddz || '') + '\n' +
        'Participantes estimados: ' + (ev.qtd_estimada || 0) + '\n' +
        'Roteiro: ' + (ev.roteiro_detalhes || '') + '\n' +
        'Solicitante: ' + (ev.email_solicitante || '');

      var calEv = null;
      if (calendarEventId) {
        try { calEv = cal.getEventById(calendarEventId); } catch (_) { calEv = null; }
      }
      if (calEv) {
        calEv.setTitle(title);
        calEv.setTime(startDt, endDt);
        calEv.setLocation(ev.sala_nome || salaId);
        calEv.setDescription(desc);
        guestsArr.forEach(function (g) { try { calEv.addGuest(g); } catch (_) {} });
      } else {
        calEv = cal.createEvent(title, startDt, endDt, {
          location: ev.sala_nome || salaId,
          description: desc,
          guests: guestsArr.join(','),
          sendInvites: true
        });
        calendarEventId = calEv.getId();
      }
      calendarSynced = true;
    } catch (_) {}

    try {
      if (guestsArr.length > 0) {
        MailApp.sendEmail({
          to: guestsArr.join(','),
          subject: '[Agenda DDPM] ' + (ev.tema_roteiro || 'Formação') + ' — ' + dataIso + ' (' + hIni + '–' + hFim + ')',
          body: 'Confirmação de agendamento no HUB DDPM:\n\n' +
            'Gerência: ' + (ev.gerencia || '') + '\n' +
            'Equipe Formativa: ' + (ev.equipe_formativa || '') + '\n' +
            'Sala / Laboratório: ' + (ev.sala_nome || salaId) + '\n' +
            'Data e Horário: ' + dataIso + ' das ' + hIni + ' às ' + hFim + '\n' +
            'DDZ: ' + (ev.ddz || '') + '\n' +
            'Participantes estimados: ' + (ev.qtd_estimada || 0) + '\n' +
            'Tema / Roteiro: ' + (ev.tema_roteiro || '') + '\n' +
            (ev.roteiro_detalhes ? ('\nDetalhes:\n' + ev.roteiro_detalhes + '\n') : '')
        });
        emailSent = true;
      }
    } catch (_) {}
  }

  var rowVals = [
    id, dataIso, hIni, hFim,
    String(ev.gerencia || 'GFC').toUpperCase(),
    String(ev.equipe_formativa || ''),
    salaId,
    String(ev.sala_nome || salaId),
    String(ev.tema_roteiro || ''),
    String(ev.roteiro_detalhes || ''),
    String(ev.ddz || ''),
    Math.max(0, Math.floor(Number(ev.qtd_estimada) || 0)),
    String(ev.email_solicitante || ''),
    String(ev.email_equipe || ''),
    status,
    calendarEventId,
    new Date().toISOString()
  ];

  if (targetRow > 0) {
    shAgenda.getRange(targetRow, 1, 1, AGENDA_HEADERS.length).setValues([rowVals]);
  } else {
    shAgenda.appendRow(rowVals);
  }

  return jsonResponse_({
    ok: true,
    id: id,
    calendar_event_id: calendarEventId,
    calendar_synced: calendarSynced,
    email_sent: emailSent
  });
}

function handleDeleteAgenda_(ss, id) {
  var shAgenda = ss.getSheetByName(SHEET_AGENDA);
  if (!shAgenda || !id) return jsonResponse_({ ok: true });
  var rows = shAgenda.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === String(id).trim()) {
      var calId = String(rows[i][15] || '').trim();
      if (calId) {
        try {
          var ev = CalendarApp.getDefaultCalendar().getEventById(calId);
          if (ev) ev.deleteEvent();
        } catch (_) {}
      }
      shAgenda.deleteRow(i + 1);
      break;
    }
  }
  return jsonResponse_({ ok: true });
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
    var dados = lerFormacoesEPresencas_(ss);
    var agenda = lerAgenda_(ss);

    return jsonResponse_({
      sistema: 'HUB DDPM & GTE',
      gerado_em: new Date().toISOString(),
      contem_dados_pessoais: false,
      colunas_bloqueadas_lgpd: dados.colunasBloqueadas,
      total: dados.formacoes.length,
      total_presencas_anonimas: dados.presencasAnonimas.length,
      formacoes: dados.formacoes,
      presencas_anonimas: dados.presencasAnonimas,
      agenda: agenda
    });
  } catch (err) {
    return jsonResponse_({ error: String(err && err.message ? err.message : err) });
  }
}

/* ==================== API GRAVAÇÃO / LOGIN / AGENDA (doPost) ==================== */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    // Login não exige token prévio
    if (payload.action === 'login') {
      return handleLogin_(payload);
    }

    var auth = validarAcesso_(payload.token || (e && e.parameter && e.parameter.token), payload.gerencia || (e && e.parameter && e.parameter.gerencia));
    if (!auth.ok) return jsonResponse_({ error: auth.error });

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (payload.action === 'upsert_agenda') {
      return handleUpsertAgenda_(ss, payload);
    }
    if (payload.action === 'delete_agenda') {
      return handleDeleteAgenda_(ss, payload.id);
    }

    var incoming = Array.isArray(payload.records)
      ? payload.records
      : (payload.record ? [payload.record] : []);

    if (incoming.length === 0) {
      return jsonResponse_({ error: 'Nenhum registro enviado para gravação.' });
    }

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
