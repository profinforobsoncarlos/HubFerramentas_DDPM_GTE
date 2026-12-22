# HUB DDPM & GTE — Painel Mensal de Formações (Zero PHP)

Nova versão do Sistema de Gestão GTE, agora **HUB de Ferramentas e Gestão DDPM/GTE**, construído **100% em HTML5, CSS moderno e JavaScript puro (sem PHP)**, com conformidade nativa com a **LGPD**.

## Entrada por Gerência (Portal com Trava de Acesso)
O painel **não abre exposto diretamente**: ao acessar `index.html`, o usuário vê o **Portal por Gerência** com cards separados:
- **GFC** — Gerência de Formação Continuada (Formação Pedagógica • Equipes DDPM)
- **GTE** — Gerência de Tecnologia Educacional (TE / EFEX / STEAM & Cultura Digital)
- **DDPM** — Direção DDPM (Visão Consolidada: GFC + GTE + futuras gerências)
- **Em breve** — espaço reservado para outras gerências da DDPM

Os dados e gráficos só são exibidos após autenticar/conectar na gerência escolhida (via **Google Planilhas credenciado** ou **Modo Local** para testes offline).

## Separação Institucional no Painel
- **Visão Geral — DDPM (Consolidado):** soma das formações da GFC/equipes pedagógicas e da GTE.
- **GFC • Formação Pedagógica (Verde Esmeralda):** formações pedagógicas da DDPM.
- **GTE • Tecnologia Educacional (Azul Tecnológico):** formações em TE (EFEX, STEAM/Maker, Cultura Digital/IA, Robótica).

## Recursos Principais
- **Filtros de período flexíveis:** **Todos**, **Mensal**, **Bimestral** (1º–6º), **Trimestral** (1º–4º), **Semestral** (1º/2º), **Anual** e **Datas Personalizadas**.
- **Indicadores de frequência e público:** total de formações, participações × **cursistas únicos (hash anônimo LGPD)**, **taxa de frequência (`Presentes ÷ Inscritos`)**, locais atendidos, formadores/equipes e perfil de público (`Professores`, `Pedagogos/Coordenadores`, `Gestores`, `Técnicos/Adm.`, `Estudantes`, `Comunidade/Outros`).
- **LGPD-by-Design (Art. 12):** nenhum nome, CPF, RG, matrícula, e-mail ou telefone de participante é salvo no painel ou no SQLite. A lista nominal fica restrita no Google Planilhas (`Frequencia_Lista` e `Consulta_Cursista`).
- **Sincronização bidirecional com Google Planilhas:** leia e grave direto na planilha central única, com auto-construtor de 3 abas em 1 clique ([Guia passo a passo](./documentos/GUIA_GOOGLE_PLANILHAS_E_APPS_SCRIPT.md)).
- **Outras fontes de dados:** cadastro manual, **Excel/CSV/JSON** e **Word (`.docx`) / PDF** padronizados.
- **Backup em SQLite (`.sqlite`):** geração e restauração direta no navegador via `sql.js` (WebAssembly), contendo somente registros estatísticos agregados e hashes anônimos, além de backup offline em CSV/JSON.
- **Relatório mensal para PDF:** botão **PDF Mensal** com folha de estilos `@media print` dedicada.
- **Tema Claro/Escuro** e layout responsivo (desktop, tablet e celular).

## Como Usar Localmente
Basta abrir o arquivo [`index.html`](./index.html) em qualquer navegador moderno (Edge, Chrome, Firefox). O núcleo funciona **100% offline** (os leitores opcionais de `.xlsx`, `.docx`, `.pdf` e `.sqlite` são carregados sob demanda quando há internet).

## Como Publicar Online e Instalar no Windows (PWA)
1. Publique o repositório em HTTPS (**GitHub Pages** em Organização ou **Cloudflare Pages** com repositório privado).
2. Abra o link no **Microsoft Edge** ou **Google Chrome**.
3. Clique em **Instalar no Windows** (ou no ícone de instalação na barra de endereços) para criar o aplicativo na Área de Trabalho e Menu Iniciar.

## Como Criar as Planilhas e Sincronizar (Google Sheets + Apps Script)
Siga o passo a passo completo em [`documentos/GUIA_GOOGLE_PLANILHAS_E_APPS_SCRIPT.md`](./documentos/GUIA_GOOGLE_PLANILHAS_E_APPS_SCRIPT.md) usando o script [`documentos/GOOGLE_APPS_SCRIPT_SYNC.gs`](./documentos/GOOGLE_APPS_SCRIPT_SYNC.gs).

## Segurança & Git
O `.gitignore` já bloqueia arquivos `*.sqlite`, `*.db`, `*.csv`, `*.xlsx`, `.env` e backups para evitar envio acidental de dados para o repositório.
