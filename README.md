# HUB DDPM — Painel de Formações & Agenda Inteligente (Zero PHP)

Portal integrado de gestão da **DDPM (GFC, GTE e futuras gerências)** construído **100% em HTML5, CSS moderno e JavaScript puro (sem PHP)**, com **Login e Senha**, **Agenda Inteligente de Salas/Laboratórios**, **LGPD nativa** e temas **Claro ("Soft Tonal Mist")** e **Escuro ("Deep Midnight Slate")**.

## Principais Recursos
- **Login e Senha por Gerência:** tela de acesso restrito validando e-mail institucional e senha (hash SHA-256 na aba `Credenciados` do Google Planilhas). Ao autenticar, o usuário entra automaticamente no escopo da sua gerência (**GFC**, **GTE** ou **Direção DDPM Consolidado**).
- **Painel de Formações:**
  - Separação clara entre **GFC • Formação Pedagógica** (Verde Esmeralda), **GTE • Tecnologia Educacional** (Azul Tecnológico) e **Direção DDPM (Consolidado)**.
  - Filtros de período: **Todos**, **Mensal**, **Bimestral**, **Trimestral**, **Semestral**, **Anual** e **Datas Personalizadas**.
  - Indicadores de frequência (`Presentes ÷ Inscritos`), **Cursistas Únicos** (hash anônimo LGPD), locais, formadores e perfil de público.
- **Agenda Inteligente DDPM:**
  - Calendário mensal e lista com todas as formações da DDPM: **Equipe Formativa**, **Sala ou Laboratório**, **Tema / Roteiro Formativo**, **DDZ**, **Quantidade estimada**, **E-mail do Solicitante** e **E-mail da DDPM / Equipe**.
  - **Prevenção de conflito em tempo real** com **sugestão automática de salas livres** e **alerta de lotação**.
  - **Sincronização com Google Agenda e e-mail institucional** (via Apps Script `CalendarApp`/`MailApp`) + download de convite **`.ics`** offline.
  - Botão **Registrar no Painel** para transformar uma formação agendada em registro realizado.
- **Configuração central fácil:** edite salas/laboratórios, capacidades, DDZs, URL do Apps Script e modo de demonstração em [`assets/js/config.js`](./assets/js/config.js).
- **Backup em SQLite (`.sqlite`):** exportação e restauração via WebAssembly contendo apenas dados estatísticos agregados e hashes anônimos, além de CSV/JSON offline.

## Como Configurar o Google Planilhas (Login, Formações e Agenda)
Siga o passo a passo em [`documentos/GUIA_GOOGLE_PLANILHAS_E_APPS_SCRIPT.md`](./documentos/GUIA_GOOGLE_PLANILHAS_E_APPS_SCRIPT.md) usando [`documentos/GOOGLE_APPS_SCRIPT_SYNC.gs`](./documentos/GOOGLE_APPS_SCRIPT_SYNC.gs).

## Como Usar Localmente
Abra [`index.html`](./index.html) no navegador e expanda **Modo Demonstração Local** na tela de login para testar como **GFC**, **GTE** ou **Direção DDPM** com dados fictícios.

## Segurança & Git
O `.gitignore` já bloqueia arquivos `*.sqlite`, `*.db`, `*.csv`, `*.xlsx`, `.env` e backups. **Nunca** salve senhas em `assets/js/config.js`.
