# Guia Passo a Passo — Google Planilhas + Apps Script (HUB DDPM)

Este guia mostra como criar a **Base Central Única** no Google Planilhas em poucos minutos — com **Login e Senha**, **5 abas automáticas**, **Consulta de Cursista** e **Agenda Inteligente sincronizada com Google Agenda e e-mail institucional**.

---

## Passo 1 — Criar a Planilha Privada
1. Acesse [sheets.google.com](https://sheets.google.com) com a conta Google institucional (ou da coordenação/gerência).
2. Clique em **Planilha em branco**.
3. Dê o nome: **`HUB DDPM — Base Central (Formações, Login e Agenda)`**.
4. Mantenha o compartilhamento **Restrito** (somente administradores).

---

## Passo 2 — Colar o Script Pronto
1. Na planilha aberta, vá em **Extensões → Apps Script**.
2. Apague o código padrão e cole todo o conteúdo de [`GOOGLE_APPS_SCRIPT_SYNC.gs`](./GOOGLE_APPS_SCRIPT_SYNC.gs).
3. Salve (`Ctrl + S`), feche a aba do Apps Script e **recarregue (F5)** a planilha.

---

## Passo 3 — Criar as 5 Abas com 1 Clique
No menu superior da planilha aparecerá **`HUB DDPM & GTE`**:
1. Clique em **`HUB DDPM & GTE → 1. Criar / Configurar Abas Automaticamente`**.
2. Autorize o script na primeira execução (*Revisar permissões → sua conta → Avançado → Acessar → Permitir*).
3. As **5 abas** serão criadas automaticamente:
   - **`Formacoes`**: dados estatísticos que alimentam o painel (com fórmulas automáticas de `total_participantes` e `taxa_frequencia_pct`).
   - **`Frequencia_Lista`**: lista nominal restrita (matrícula funcional, nome, perfil, `presente = Sim/Não`). **Nunca sai da planilha com nomes.**
   - **`Consulta_Cursista`**: tela pronta para a GFC/GTE pesquisar quantas vezes um servidor participou (por período livre).
   - **`Credenciados`**: controle de **Login e Senha** por gerência (`GFC`, `GTE` ou `DDPM`). A senha é salva **somente como hash SHA-256**.
   - **`Agenda_DDPM`**: reservas de salas e laboratórios com verificação de conflito no servidor, criação de evento no **Google Agenda** e envio de **e-mail institucional** ao solicitante e à DDPM/equipe.

---

## Passo 4 — Cadastrar Usuários (Login e Senha)
1. Clique em **`HUB DDPM & GTE → 3. Cadastrar / Redefinir Usuario (Login e Senha)`**.
2. Informe:
   - E-mail institucional (ex.: `coordenacao.gfc@rede.edu.br`)
   - Nome ou setor
   - Gerência: **`GFC`**, **`GTE`** ou **`DDPM`** *(DDPM vê tudo consolidado)*
   - Senha (mínimo 6 caracteres)
3. Para revogar o acesso de alguém depois, basta trocar a coluna `ativo` de **`Sim`** para **`Não`** na aba `Credenciados`.

---

## Passo 5 — Publicar e Conectar ao HUB
1. Em **Extensões → Apps Script**, clique em **Implantar → Nova implantação → App da Web**:
   - **Executar como:** `Eu`
   - **Quem pode acessar:** `Qualquer pessoa` *(a segurança fica por conta do Login e Senha validados na aba `Credenciados`)*
2. Copie a **URL do app da Web** (termina em `/exec`).
3. Para que toda a equipe não precise digitar a URL, cole essa URL em `APPS_SCRIPT_URL` no arquivo [`assets/js/config.js`](../assets/js/config.js) (e mude `ALLOW_LOCAL_DEMO` para `false` quando publicar).
   - Para testar antes de editar o arquivo, clique em **⚙ Configurar conexão** no rodapé da tela de login.
4. Na primeira vez que alguém agendar uma sala pela **Agenda Inteligente**, o Apps Script usará o seu Google Agenda (`CalendarApp`) e Gmail (`MailApp`) para disparar o convite automaticamente para o **e-mail do solicitante** e o **e-mail da DDPM / equipe formativa**.

---

## Dica LGPD
Use **`HUB DDPM & GTE → 5. Auditar Saida LGPD (Teste)`** para confirmar que **zero nomes, matrículas, CPFs ou senhas** saem da planilha para o painel HUB.
