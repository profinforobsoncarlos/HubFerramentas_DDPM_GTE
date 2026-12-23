/* ==========================================================================
   HUB DDPM — Configurações Centrais (Edite aqui para produção)
   Zero PHP • Nenhuma senha deve ser colocada neste arquivo!
   ========================================================================== */
(function (global) {
  'use strict';

  global.HUB_CONFIG = {
    // URL do Web App publicado no Google Apps Script (termina em /exec).
    // Se deixar vazio, o administrador pode configurar pelo ícone ⚙️ na tela de login.
    APPS_SCRIPT_URL: '',

    // Permite os botões de "Demonstração Local" na tela de login (use false em produção).
    ALLOW_LOCAL_DEMO: true,

    // E-mail institucional padrão da DDPM para convites/notificações da Agenda.
    DEFAULT_DDPM_EMAIL: 'ddpm@rede.edu.br',

    // Catálogo de Salas e Laboratórios da DDPM (capacidade usada pelo alerta inteligente).
    SPACES: [
      { id: 'auditorio_ddpm', nome: 'Auditório DDPM', tipo: 'Auditório', capacidade: 180 },
      { id: 'sala_01', nome: 'Sala de Formação 01', tipo: 'Sala', capacidade: 45 },
      { id: 'sala_02', nome: 'Sala de Formação 02', tipo: 'Sala', capacidade: 40 },
      { id: 'sala_03', nome: 'Sala de Formação 03', tipo: 'Sala', capacidade: 35 },
      { id: 'lab_efex_01', nome: 'Lab. EFEX / Informática 01', tipo: 'Laboratório', capacidade: 32 },
      { id: 'lab_steam_maker', nome: 'Lab. STEAM & Cultura Maker', tipo: 'Laboratório', capacidade: 28 },
      { id: 'lab_robotica', nome: 'Lab. Robótica & Mídias', tipo: 'Laboratório', capacidade: 30 },
      { id: 'externo_online', nome: 'Ambiente Virtual / Escola Externa', tipo: 'Externo / Online', capacidade: 500 }
    ],

    // Divisões Distritais Zonais (DDZs) — ajuste conforme a rede.
    DDZS: [
      'DDZ Norte',
      'DDZ Sul',
      'DDZ Leste I',
      'DDZ Leste II',
      'DDZ Oeste',
      'DDZ Centro-Sul',
      'DDZ Rural',
      'Sede / Equipes DDPM'
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
