# Guia Passo a Passo — Google Planilhas + Apps Script (HUB DDPM & GTE)

Este guia mostra como criar a **Base Central Única** no Google Planilhas em poucos minutos — **sem precisar digitar fórmulas na mão** e sem usar PHP.

---

## Passo 1 — Criar a Planilha Privada
1. Acesse [sheets.google.com](https://sheets.google.com) com a conta Google institucional (ou a conta da coordenação/gerência).
2. Clique em **Planilha em branco**.
3. Dê o nome: **`HUB DDPM & GTE — Base Central de Formações`**.
4. Mantenha o compartilhamento **Restrito** (somente pessoas credenciadas da DDPM/GFC e GTE).

---

## Passo 2 — Colar o Script Pronto
1. Na planilha aberta, clique no menu **Extensões → Apps Script**.
2. Apague qualquer texto que já esteja lá (`function myFunction() {}`).
3. Abra o arquivo [`GOOGLE_APPS_SCRIPT_SYNC.gs`](./GOOGLE_APPS_SCRIPT_SYNC.gs) aqui do projeto, copie **todo** o conteúdo e cole no editor do Apps Script.
4. Clique no ícone de **Salvar** (`Ctrl + S`).
5. **Feche a aba do Apps Script** e **recarregue (F5)** a página da planilha.

---

## Passo 3 — Criar as 3 Abas com 1 Clique
Depois de recarregar a planilha, aparecerá no menu superior a opção **`HUB DDPM & GTE`**:
1. Clique em **`HUB DDPM & GTE → 1. Criar / Configurar Abas Automaticamente`**.
2. Na primeira vez, o Google pedirá permissão (clique em *Revisar permissões → Escolha sua conta → Avançado → Acessar (não seguro) → Permitir*). Isso acontece apenas porque o script foi criado por você mesmo.
3. Pronto! O script cria e formata automaticamente as **3 abas**:
   - **`Formacoes`**: tabela estatística consolidada que alimenta o painel HUB (com fórmulas automáticas de `total_participantes` e `taxa_frequencia_pct`).
   - **`Frequencia_Lista`**: lista nominal restrita (data, `id_formacao`, eixo, equipe, formação, local, carga horária, **matrícula funcional**, nome, perfil/cargo e `presente = Sim/Não`). **Nunca é enviada com nomes para o painel.**
   - **`Consulta_Cursista`**: tela pronta para a **GFC** ou **GTE** descobrir **quantas vezes um cursista participou** no período desejado.

*(Opcional)* No menu **`HUB DDPM & GTE → 3. Configurar Token de Acesso da Equipe`**, crie uma senha/chave forte para proteger a sincronização com o painel HUB.

---

## Passo 4 — Como Usar no Dia a Dia
### A) Consultar quantas vezes um cursista participou (GFC / GTE)
1. Abra a aba **`Consulta_Cursista`**.
2. Em **`B4`**, digite a **Matrícula** (ex.: `MAT-001`) ou parte do **Nome** do servidor.
3. Se quiser filtrar por período (mensal, bimestral, trimestral, semestral, anual ou data livre), preencha **`D4` (Data Início)** e **`F4` (Data Fim)**.
4. Os cartões no topo mostram automaticamente:
   - **Total de Participações**
   - **DDPM Pedagógica (GFC)**
   - **GTE (Tecnologia Educacional)**
   - **Carga Horária Total (h)**

### B) Recalcular os totais de `Formacoes` pela lista de presença
Sempre que lançar novas presenças na aba **`Frequencia_Lista`** (usando o mesmo `id_formacao` da aba `Formacoes`), clique em:
**`HUB DDPM & GTE → 2. Recalcular Totais de Formacoes pela Lista de Frequencia`**.

### C) Conectar Google Forms (QR Code de presença)
Você pode criar um Google Forms para os cursistas registrarem presença e apontar as respostas para esta planilha (copiando ou usando fórmulas para a aba `Frequencia_Lista`). Prefira pedir **Matrícula funcional** em vez de CPF.

---

## Passo 5 — Conectar a Planilha ao Painel HUB (Leitura + Gravação)
1. Na planilha, vá em **Extensões → Apps Script**.
2. Clique em **Implantar → Nova implantação**.
3. Clique na engrenagem ao lado de "Selecionar tipo" e escolha **App da Web**.
4. Configure:
   - **Descrição:** `API HUB DDPM GTE`
   - **Executar como:** `Eu`
   - **Quem pode acessar:** `Qualquer pessoa` *(se você configurou o Token no Passo 3)* **ou** `Qualquer pessoa em <seu domínio>` *(se usar Google Workspace institucional)*.
5. Clique em **Implantar** e copie a **URL do app da Web** (termina em `/exec`).
6. Abra o painel HUB (`index.html`), clique em **Importar / Sincronizar → Google Sheets (Sync)**:
   - Cole a URL e o Token (se configurado).
   - Clique em **Salvar configuração local**.
   - Clique em **Sincronizar agora** para puxar as formações + a contagem anônima de **Cursistas Únicos**!
   - Marque **"Enviar automaticamente novas formações..."** para que qualquer cadastro feito no HUB já seja gravado na planilha única.

---

## Dica LGPD Importante
Clique em **`HUB DDPM & GTE → 4. Auditar Saida LGPD (Teste)`** sempre que quiser comprovar que **zero nomes, matrículas, CPFs ou e-mails** saem da planilha para o painel HUB.
