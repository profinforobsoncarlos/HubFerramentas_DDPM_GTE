# Arquitetura — HUB de Ferramentas de Gestão (DDPM & GTE)

> **Status:** MVP do Painel Mensal de Formações implementado (Zero PHP)  
> **Pasta do projeto:** `C:\DEV\HubFerramentas_DDPM_GTE`

---

## 1. Propósito e Separação Institucional
O **HUB DDPM & GTE** centraliza os indicadores mensais de formações respeitando a estrutura real das equipes:
- **Visão Geral — DDPM (Consolidado):** soma todas as formações da divisão (**Formação Pedagógica + GTE**).
- **DDPM • Formação Pedagógica (Verde Esmeralda):** **GFC** e demais equipes pedagógicas da DDPM (Educação Infantil, Ensino Fundamental, EJA/Inclusão, Gestão Escolar, etc.).
- **GTE • Tecnologia Educacional (Azul Tecnológico):** **Gerência de Tecnologia Educacional** — formações específicas em TE (EFEX, STEAM/Maker, Cultura Digital/IA, Robótica e Recursos Digitais).

---

## 2. Decisões Técnicas Consolidadas
1. **Stack Zero PHP:** 100% **HTML5 + CSS moderno (`@layer`, `oklch()`, nesting, Container Queries, `:has()`) + JavaScript puro**. Funciona abrindo `index.html` diretamente (`file://`) ou hospedado em HTTPS.
2. **Distribuição Online e Instalável no Windows:**
   - **PWA (Progressive Web App):** `manifest.webmanifest` + `sw.js` permitem instalar o HUB no Windows via Edge/Chrome (janela própria e ícone no Menu Iniciar, sem esbarrar em bloqueios de instalador `.exe`).
   - **Instalador Windows nativo (opcional futuro):** a mesma base HTML/CSS/JS pode ser empacotada com **Tauri** (`.msi` / `.exe`).
3. **Conformidade Nativa com a LGPD (Art. 12 — Dados Anonimizados):**
   - Apenas dados estatísticos agregados são persistidos (`IndexedDB`/`localStorage`, `.sqlite`, Google Sheets consolidado): data/mês, eixo, equipe, título, local, formador/núcleo, carga horária e quantidades por perfil de público (`professores`, `pedagogos`, `gestores`, `tecnicos_adm`, `estudantes`, `comunidade_outros`).
   - Nenhum dado pessoal de participante (nome, CPF, RG, matrícula, e-mail, telefone, assinatura) é armazenado.
   - Listas de presença importadas são processadas **somente em memória**: o motor LGPD (`assets/js/lgpd.js`) conta os participantes por perfil e descarta imediatamente as colunas pessoais.
   - Textos extraídos de Word/PDF passam por redação automática de CPF, e-mail, telefone e RG.
4. **Backup SQLite no Navegador:**
   - Via **sql.js (WebAssembly)** sob demanda, o sistema gera e restaura arquivos `.sqlite` reais contendo a tabela `formacoes` e a tabela de auditoria `metadados_lgpd` (`contem_dados_pessoais = 'NAO'`).
   - Alternativas **100% offline**: exportação/importação em **CSV** e **JSON**.
5. **Controle de Acesso para Pessoas Credenciadas:**
   - Sem senhas fixas no JavaScript (inseguras em front-end estático).
   - Integração preparada com **Google Sheets privado via Google Apps Script** ([GOOGLE_APPS_SCRIPT_SYNC.gs](./GOOGLE_APPS_SCRIPT_SYNC.gs)), com validação por e-mails credenciados / token e bloqueio preventivo de colunas LGPD.

---

## 3. Fontes de Alimentação Suportadas
- Cadastro manual direto no painel (`+ Nova Formação`).
- **Excel (`.xlsx` / `.xls`) e CSV / JSON** (planilha consolidada ou lista de presença com anonimização automática em memória).
- **Google Sheets** (via Apps Script Web App ou CSV publicado).
- **Word (`.docx`) e PDF (`.pdf` com texto selecionável)** para relatórios padronizados, com revisão humana antes de salvar.

---

## 4. Roadmap dos Próximos Módulos
- [x] **Painel Mensal de Formações (DDPM Pedagógica vs. GTE TE + Consolidado)**
- [ ] **Eixo DDPM (`modulos/ddpm/`):** gerador de relatórios executivos mensais e modelos padronizados de atas/pautas.
- [ ] **Eixo GTE (`modulos/gte/`):** agendamento de espaços EFEX/Maker e controle de estoque/filamentos.
- [ ] **Compartilhado (`modulos/compartilhado/`):** gerador de QR Codes e cartazes A4/A5 para formações e eventos.
