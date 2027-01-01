# 01 — Documento de Especificação Funcional

**Sistema:** Caixinha Fácil  
**Versão:** 1.0.0  
**Data de referência:** 30/12/2026  
**Natureza:** Aplicação Web Progressiva (PWA) para gestão reutilizável de caixinhas coletivas com Firebase Auth e Cloud Firestore.

---

## 1. Objetivo e Escopo

O **Caixinha Fácil** permite organizar múltiplas caixinhas coletivas (edições anuais ou grupos distintos), com regras financeiras configuráveis por caixinha, controle de participantes e cotas, geração automática de cronograma, envio e aprovação de comprovantes, gestão de empréstimos e agendamentos, rifas e sorteios, apuração de fechamento e painel de administração Master.

---

## 2. Perfis de Acesso (RBAC em 3 Níveis)

| Perfil | Escopo de Acesso | Principais Responsabilidades |
|---|---|---|
| **Master** (`alan.henryq@gmail.com`) | Global (todas as caixinhas e usuários) | Criar e excluir caixinhas, nomear administradores, configurar permissões granulares (incluindo permissão de perdão por tipo de lançamento), gerenciar usuários globais (editar/desativar/excluir perfil), gerir pré-cadastros de todas as caixinhas e executar limpeza parcial ou reset total do sistema. |
| **Administrador (ADM)** | Exclusivo das caixinhas em que foi vinculado | Operar a caixinha conforme permissões liberadas pelo Master: editar regras/PIX oficial, publicar avisos no quadro, aprovar/recusar pré-cadastros, cadastrar/importar participantes, gerar cronogramas, lançar débitos/baixas manuais, aprovar/recusar comprovantes, gerir empréstimos e agendamentos, criar rifas/sorteios e encerrar ciclo. |
| **Participante** | Exclusivo dos próprios dados em cada caixinha | Consultar painel pessoal, PIX oficial e QR Code, acompanhar seus lançamentos e metas, enviar comprovantes (JPG/PNG/PDF até 300 KB), amortizar/quitar empréstimos com comprovante, agendar empréstimos (sem data retroativa), solicitar desistência do próprio agendamento, realizar pré-cadastro por link de convite e manter telefone/chaves PIX atualizados. |

### 2.1 Permissões Granulares do Administrador
Definidas pelo Master por caixinha (`adminPermissions`):
- `canEditRules` — editar nome, ano e regras financeiras da caixinha.
- `canEditPix` — editar dados do PIX oficial de recebimento.
- `canManageMembers` — cadastrar/editar participantes e aprovar/recusar pré-cadastros.
- `canManageLoans` — registrar empréstimos, amortizações, efetivar, reagendar, cancelar expirados e definir forma de cobrança da multa de desistência.
- `canManageRaffles` — criar rifas e registrar ganhadores.
- `canApproveReceipts` — aprovar ou recusar comprovantes enviados.
- `canCloseCycle` — encerrar o ciclo da caixinha.
- `forgiveByType` — libera perdão de débito por tipo (`installment`, `min_interest`, `raffle`, `loan_interest`, `loan_principal`, `schedule_penalty`, `adjustment`). Por padrão, todos vêm desabilitados (`false`) para ADM; o **Master sempre pode perdoar e reverter perdões**.

### 2.2 Isolamento e Segurança
- E-mail obrigatório verificado (`emailVerified`) antes de acessar os dados.
- Contas desativadas pelo Master (`disabled = true`) são bloqueadas no login, preservando o histórico em caixinhas anteriores.
- Regras do Firestore (`firestore.rules`) reforçam validação de esquema, imutabilidade de campos críticos, timestamps do servidor e acesso restrito por papel e titularidade.

---

## 3. Módulos e Funcionalidades

### 3.1 Autenticação e Verificação de E-mail (`LoginView`, `EmailVerificationView`)
- Cadastro de conta, login com e-mail/senha, recuperação de senha e envio/reenvio de verificação de e-mail.
- Sincronização do perfil global em `users/{uid}` após verificação.
- Suporte a tema claro e escuro com persistência local (`cf_theme`).
- Tratamento de erro global (`ErrorBoundary`), notificações toast e indicador offline (`OfflineIndicator`).

### 3.2 Tela Inicial (`HomeView`)
- Visão rápida das caixinhas acessíveis ao usuário (com código identificador `#XXXX` e ano).
- Atalhos rápidos por perfil (criar caixinha para Master, pré-cadastro para não-Master, pendências de pré-cadastro).

### 3.3 Criação e Configuração de Caixinha (`CreateCaixinhaModal`, `SettingsView`)
Campos de regras configuráveis por caixinha (`buildDefaultRules(year)`):
- **Ciclo e mensalidades:** nome, ano, mês inicial (padrão: **Janeiro**), quantidade de parcelas (1–60; padrão 10), valor mensal por cota (mínimo R$ 1; padrão R$ 200), dia de vencimento (1–28; padrão dia 2).
- **Juros de atraso e empréstimos:** taxa de juros de atraso compostos (% a.m.; padrão 15%), taxa de juros de empréstimo (% a.m.; padrão 15%), limite de empréstimo por cota (padrão R$ 2.000), dia de corte para 1º juro (1–30; padrão dia 25), mês de exceção do corte (0 = nenhum; padrão Outubro), permitir empréstimos para terceiros (padrão: sim), multa por desistência de agendamento (% sobre os juros previstos; padrão 50%).
- **Meta mínima de juros obrigatórios (para quem não emprestar):** valor por cota (padrão R$ 400), nº de parcelas (1–12; padrão 2) e datas de vencimento específicas.
- **Desistência, administração e fechamento:** atraso para alerta de desistência (1–12 meses; padrão 2), percentual de reembolso ao desistente (padrão 50%), taxa de administração por cota (padrão R$ 30), data limite de quitação e data de abertura.
- **Rifas programadas:** meses de ocorrência e valor do bilhete por cota (padrão R$ 60).
- **PIX oficial da caixinha:** tipo de chave (`cpf`, `email`, `phone`, `random`), chave com máscara/validação por expressão regular, titular formatado, banco, agência, conta e tipo de conta.
- **Validação de campos numéricos (`IntInput`, `DecimalInput`):** campos inteiros permitem apagar completamente sem travar em `1`; campos monetários/percentuais aceitam `,` ou `.` e removem zeros à esquerda indevidos (ex.: `050` → `50`), mantendo `min={1}` apenas no valor mensal.
- **Alertas de coerência do ciclo:** avisa caso datas de quitação, abertura, mês de exceção, metas de juros ou rifas fiquem fora do período das mensalidades.
- **Status da caixinha:** `active` (ativa), `closed` (encerrada) ou `archived` (arquivada).

### 3.4 Painel / Dashboard (`DashboardView`)
- Filtros por nome do participante (ADM), mês, ano e situação do lançamento.
- Cards de resumo financeiro (arrecadado, pendente/atrasado, em análise, empréstimos ativos, previsão).
- Gráfico de barras comparativo (Recharts).
- **Alertas operacionais para o ADM:** sinaliza agendamentos **expirados** e **pedidos de desistência** de participantes, com atalho direto para a aba **Agendamentos**.
- **Badge no menu lateral:** contador em **Participantes** (pré-cadastros pendentes), **Comprovantes** (pendentes), **Empréstimos** (agendamentos expirados ou com pedido de desistência) e **Gestão de usuários** (Master).
- **Quadro de avisos (`NoticeBoardBanner`):** aviso textual editável pelo ADM/Master exibido aos participantes.
- **PIX oficial (`OfficialPixBanner` + `PixQrModal`):** cópia rápida da chave e geração de QR Code / PIX Copia e Cola com valor opcional.
- Atalho para **Link de convite** (`InviteLinkModal`) e **Simulador** (`SimulatorModal`).

### 3.5 Link de Convite e Pré-cadastro (`InviteLinkModal`, `PreRegisterView`, `JoinRequestsPanel`)
- Geração de link com parâmetro `?convite=<caixinhaId>` que persiste no navegador até concluir login/verificação e direciona automaticamente o usuário ao pré-cadastro da caixinha.
- Formulário de pré-cadastro com nome, telefone formatado, cotas desejadas, até duas chaves PIX (principal e reserva) e observações.
- Sincronização dos dados informados com o perfil global do usuário.
- Usuário pode editar o próprio pré-cadastro enquanto estiver `pending`.
- ADM/Master pode aprovar (com ajuste de cotas, papel e opção de gerar cronograma), recusar com justificativa, editar detalhes, reatribuir para outra caixinha (Master) ou excluir (Master).

### 3.6 Participantes e Importação (`MembersView`, `ImportMembersModal`)
- Cadastro manual e edição de participantes (nome, e-mail, telefone, papel, cotas, status `active`/`withdrawn`/`removed`, até duas chaves PIX e observações).
- Importação de participantes de outra caixinha acessível ao ADM/Master (com seleção de itens e opções de importação).
- Geração automática do cronograma de lançamentos (`installment`, `min_interest`, `raffle`) para cada participante conforme suas cotas.
- Alerta visual para participantes com atrasos ≥ `dropoutDelayMonths`.
- Exclusão de participante (Master / conforme regras).

### 3.7 Lançamentos e Perdão Auditável (`LedgerView`)
Tipos de lançamento (`LedgerType`):
- `installment` — Mensalidade
- `min_interest` — Meta de juros
- `raffle` — Rifa
- `loan_interest` — Juros de empréstimo
- `loan_principal` — Amortização / Quitação de empréstimo
- `schedule_penalty` — Multa por desistência de agendamento
- `adjustment` — Ajuste

Situações (`LedgerStatus`): `pending`, `in_review`, `paid`, `overdue`, `rejected`, `waived`.

Recursos:
- Baixa manual pelo ADM/Master (total ou parcial).
- Adição de lançamento avulso/personalizado (com validação para `loan_principal` não ultrapassar saldo devedor).
- Cálculo de juros de atraso compostos (`calculateLateInterest`) após o vencimento.
- **Compensação e trava da Meta Mínima de Juros (`computeMinInterestOffsetMap`):**
  - Juros pagos em empréstimos (`loan_interest`) abatem automaticamente a meta mínima de juros.
  - Enquanto o participante possuir empréstimo ativo **e** a data atual for anterior à `settlementDate`, parcelas restantes da meta ficam suspensas (`suspended_by_loan`) para evitar cobrança em duplicidade.
  - Se a meta já foi coberta pelos juros pagos, fica marcada como cumprida (`met_by_loans`).
  - Após atingir `settlementDate`, a meta volta a ser exigível pelo saldo restante.
- **Perdão de débito auditável (`waived`):** exige justificativa (mínimo 3 caracteres), registra `waivedAmount`, `waivedReason`, `waivedByUid`, `waivedByName` e `waivedAt`. Respeita a trava `forgiveByType` para ADM; **Master pode perdoar e reverter perdões**.

### 3.8 Comprovantes (`UploadReceiptModal`, `ReceiptsView`)
- Envio vinculado diretamente ao lançamento aberto ou via compartilhamento Android (**Web Share Target**).
- Formatos aceitos: **JPG, PNG, WebP** (comprimidos no cliente) e **PDF** (validado por assinatura `%PDF-`).
- **Limite máximo do PDF/imagem codificada:** ~**300 KB** brutos (armazenados de forma segura no Firestore).
- Formas de pagamento: `pix` ou `deposit`.
- Pré-visualização de imagem e PDF (`ReceiptPreviewFrame`).
- Conferência pelo ADM (`canApproveReceipts`): **aprovar** (dá baixa automática no lançamento e atualiza `totalInterestPaid` ou `remainingPrincipal` do empréstimo) ou **recusar** com justificativa (libera o lançamento para novo envio).

### 3.9 Empréstimos, Amortizações e Agendamentos (`LoansView`)

#### Empréstimos
- Registro pelo ADM/Master (`canManageLoans`) para **próprio cotista** ou **terceiro** (quando `allowThirdPartyLoans` estiver ativo), com nome e telefone do terceiro.
- **Regra de corte (`calculateFirstInterestDueDate`):**
  - Até `loanCutoffDay`: 1º juro vence no `dueDay` do mês seguinte.
  - Após `loanCutoffDay`: pula 1 mês (vence em +2 meses), **exceto** no `loanCutoffExceptionMonth` (cobra já no mês seguinte).
- **Geração automática de parcelas de juros (`calculateLoanInterestSchedule`):** gera lançamentos `loan_interest` mês a mês até `settlementDate`. Caso o 1º vencimento ultrapasse `settlementDate`, nenhuma parcela é gerada (com aviso na prévia).
- Botão **Gerar juros faltantes** para sincronizar parcelas mensais ausentes em empréstimos ativos.
- **Limite real por cota (`getMemberLoanLimit`):** `cotas × loanLimitPerQuota`.
  - No **Novo empréstimo**: exibe limite total, em uso, agendado e disponível; **bloqueia** se o valor ultrapassar `limite - empréstimos ativos`.
- **Amortização e quitação direta na tela de Empréstimos (`submitLoanAmortization`):**
  - ADM/Master pode aprovar imediatamente (dando baixa, atualizando saldo e removendo/recalculando juros futuros em aberto) ou enviar para conferência com comprovante obrigatório.
  - Participante pode pagar/amortizar o próprio empréstimo enviando comprovante obrigatório (lançamento `loan_principal` com status `in_review` + recibo `pending`, validados via `getAfter` nas regras do Firestore).
  - Na quitação total, parcelas futuras em aberto de `loan_interest` são removidas; na amortização parcial, são recalculadas sobre o novo saldo.

#### Agendamentos (`LoanSchedule`)
- Utiliza **data exata no calendário** (`targetDate`), mantendo `targetMonth`/`targetYear` derivados para compatibilidade.
- **Tomador:** quando `allowThirdPartyLoans` está ativo, permite escolher **Próprio cotista** ou **Terceiro** (nome e telefone formatados), exibido na tabela e repassado ao efetivar.
- **Trava de datas retroativas por perfil:**
  - **Participante:** bloqueado para datas anteriores a hoje (e limitado a `settlementDate` quando futura).
  - **ADM / Master:** pode escolher qualquer data (inclusive retroativa), exibindo aviso caso a data já tenha passado.
- **Trava de limite por cota no agendamento:** considera `empréstimos ativos + agendamentos com status scheduled`; bloqueia se exceder o disponível.
- **Fluxo de status e ações exclusivas por perfil:**
  - `scheduled` (dentro do prazo):
    - **Participante (titular):** vê **Desistir** → altera para `cancel_requested` (sem criar multa/empréstimo diretamente).
    - **ADM:** vê **Efetivar** e **Reagendar** (**não possui botão Desistir**).
  - `scheduled` (**Expirado**, `targetDate < hoje`):
    - Sinalizado com alerta no Painel, badge no menu Empréstimos e banner na aba Agendamentos.
    - **ADM:** vê **Efetivar**, **Reagendar** e **Cancelar sem multa** (`cancelled_by_admin`).
    - **Participante:** exibe `Aguardando ADM`.
  - `cancel_requested` (desistência solicitada pelo participante):
    - **ADM:** vê **Definir multa** → escolhe entre **Lançar multa para pagamento** (`schedule_penalty`, status `cancelled_paid_penalty`) ou **Converter multa em empréstimo** (`from_penalty`, status `cancelled_converted_penalty`). A trava de perdão de multa continua regida exclusivamente por `forgiveByType.schedule_penalty` em Lançamentos.
    - **Participante:** exibe `Aguardando ADM`.
  - `converted_to_loan`: agendamento efetivado como empréstimo.
- **Modal de Efetivação (ADM):**
  - Bloqueia efetivação se o valor ultrapassar `limite - empréstimos ativos`.
  - Permite confirmar/alterar a **data efetiva do empréstimo** (pré-preenchida com a data agendada, com atalho **Usar hoje**).
  - Exibe prévia ao vivo do 1º vencimento, último vencimento, juros mensais e quantidade de parcelas que serão geradas.
  - Repassa automaticamente os dados de terceiro (se houver) ao empréstimo criado.

### 3.10 Rifas e Sorteios (`RafflesView`)
- Criação de rifas programadas (`scheduled`) ou extras (`extra`), com valor do bilhete, total arrecadado, modo de prêmio (`fixed`, `percent` ou `object`), descrição de objeto e opção de gerar cobranças automáticas (`raffle`) no extrato dos participantes ativos.
- Registro de ganhadores apenas entre participantes ativos que ainda não venceram sorteio no ciclo (`!hasWonRaffle`), atualizando `hasWonRaffle` e `wonRaffleCount`.
- Cálculo automático do prêmio total e saldo líquido revertido ao bolo geral.

### 3.11 Fechamento (`ClosingView`)
Apuração automática (`calculateClosingSummary`):
- **Bolo geral:** mensalidades pagas + juros de empréstimo pagos + metas diretas pagas + saldo líquido de rifas + multas pagas + retenções de desistentes.
- **Valor base por cota:** `bolo geral ÷ total de cotas ativas`.
- **Fundo extra:** soma do que faltou da meta mínima de juros, rateado entre cotas de participantes 100% em dia (`isFullyInOrder`).
- **Descontos por participante:** meta de juros faltante, rifas abertas, principal e juros de empréstimo abertos, multas abertas e taxa de administração (`cotas × adminFeePerQuota`).
- **Desistentes/removidos:** reembolso proporcional às mensalidades pagas × `dropoutRefundRate`, descontados débitos de empréstimo em aberto.
- **Total perdoado:** exibido para transparência/auditoria quando `> 0`.
- **Compartilhamento do resumo (`ShareMessageModal`)** em texto pronto para WhatsApp/copiar.
- **Encerramento do ciclo:** altera status da caixinha para `closed` (com modal de confirmação).

### 3.12 Simulador Rápido (`SimulatorModal`)
- Acessível no topo, em Empréstimos e em Fechamento.
- Permite simular cenários de empréstimo (corte e juros) e projeções de fechamento sem alterar dados reais.

### 3.13 Gestão de Usuários e Reset do Sistema (`MasterAdminsView`, `UserManagementPanel`, `SystemResetPanel`)
Exclusivo do Master:
- Gestão de administradores por caixinha e matriz de permissões (`adminPermissions` e `forgiveByType`).
- Gestão da base global de usuários (editar cadastro/PIX, vincular a uma caixinha, desativar/reativar acesso, excluir perfil da lista).
- Fila consolidada de pré-cadastros de todas as caixinhas.
- **Reset parcial ou total (`SystemResetPanel`):**
  - Parcial: seleciona caixinhas específicas, comprovantes, pré-cadastros ou perfis não-Master.
  - Total: exige confirmação por checkbox + digitação da frase `RESETAR TUDO`; remove registros do Firestore preservando o perfil Master (não apaga contas do Firebase Auth).

### 3.14 Meu PIX e Perfil (`MyProfileView`)
- Edição de nome, telefone e até duas chaves PIX (principal e reserva) com banco e validação de formato.
- Sincroniza tanto o perfil global quanto o vínculo do participante na caixinha ativa.

### 3.15 Recursos PWA e Compartilhamento
- Instalável no Android/iOS/desktop via `vite-plugin-pwa` (manifesto `pt-BR`, ícones 192/512/maskable, tema `#0f766e`).
- **Web Share Target (`/share-receipt`):** no Android com app instalado, permite compartilhar uma imagem ou PDF direto de outro app (ex.: app do banco) para vincular a um lançamento em aberto no Caixinha Fácil.
- Botão de instalação (`PWAInstallButton`) e aviso de status offline (`OfflineIndicator`).

---

## 4. Modelo de Dados (Firestore)

Coleções principais:
- `users/{uid}` — perfis globais e papel global (`master`/`user`).
- `memberships/{caixinhaId}_{memberId}` — índice de vínculos por e-mail.
- `caixinhaDirectory/{caixinhaId}` — catálogo resumido para pré-cadastro.
- `joinRequests/{requestId}` — solicitações de pré-cadastro.
- `caixinhas/{caixinhaId}` — configurações, regras, PIX oficial, quadro de avisos e permissões.
  - `members/{memberId}` — participantes e cotas.
  - `ledger/{entryId}` — lançamentos financeiros.
  - `receipts/{receiptId}` — comprovantes (base64 comprimido/PDF até ~300 KB).
  - `loans/{loanId}` — contratos de empréstimo.
  - `schedules/{scheduleId}` — agendamentos de empréstimo.
  - `raffles/{raffleId}` — rifas e sorteios.
