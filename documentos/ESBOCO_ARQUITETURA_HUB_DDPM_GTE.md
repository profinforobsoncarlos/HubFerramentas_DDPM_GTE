# Esboço Inicial — HUB de Ferramentas de Gestão (DDPM & GTE)

> **Status:** Em concepção (rascunho inicial)  
> **Pasta do projeto:** `C:\DEV\HubFerramentas_DDPM_GTE`

---

## 1. Propósito do Novo HUB
Criar um **portal central de ferramentas práticas de gestão e produtividade** voltado especificamente para as equipes da **DDPM** e da **GTE**, com foco em:
- Agilizar rotinas administrativas, pedagógicas e formativas sem depender de armazenamento de dados pessoais sensíveis de servidores externos (conformidade nativa com LGPD).
- Interface moderna, rápida, responsiva (desktop + celular) e modular (cada ferramenta funciona como um card/módulo plugável).

---

## 2. Organização Modular Proposta

### A. Eixo DDPM / GFC (`modulos/ddpm/`)
*Espaço reservado para ferramentas específicas da DDPM e Formação Continuada:*
- [ ] *(A definir com o usuário — ex.: gerador de relatórios executivos / apresentações a partir de planilhas locais, cronograma/planejamento de formações, calculadora de carga horária/frequência, modelos padronizados de ofícios/atas/pautas, etc.)*

### B. Eixo GTE / EFEX / STEAM (`modulos/gte/`)
*Espaço reservado para ferramentas específicas das equipes GTE:*
- [ ] *(A definir com o usuário — ex.: gestão/agendamento de espaços e equipamentos EFEX, controle de estoque/filamentos Maker, gerador de QR Codes e cartazes A4/A5 para eventos e formações, checklist de visitas/oficinas, etc.)*

### C. Ferramentas Compartilhadas (`modulos/compartilhado/`)
*Utilitários úteis tanto para a DDPM quanto para a GTE:*
- [ ] *(A definir com o usuário — ex.: gerador de QR Code em PNG/PDF, gerador de links e quadros de avisos, consolidador/validador de planilhas Excel no próprio navegador sem enviar dados ao servidor, gerador de certificados em PDF no navegador, etc.)*

---

## 3. Decisões Técnicas a Definir
1. **Arquitetura de execução:**
   - Ferramentas **100% no navegador (Client-Side HTML/CSS/JS — zero dados trafegando em servidor particular)**, ou
   - **Híbrido (PHP + banco leve apenas para configurações/recursos internos)**, ou
   - **Pronto para deploy na infraestrutura oficial (SEMED/DGTI)**.
2. **Identidade Visual:**
   - Paleta unificada DDPM (Verde Esmeralda) + GTE (Azul Tecnológico) com tema claro/escuro.
3. **Prioridade da Fase 1 (MVP):**
   - Definir as 3 a 5 primeiras ferramentas que trazem maior ganho imediato para a equipe.
