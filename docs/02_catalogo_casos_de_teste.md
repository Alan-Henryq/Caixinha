# 02 — Catálogo de Casos de Teste

**Sistema:** Caixinha Fácil  
**Versão:** 1.0.0  
**Data de referência:** 30/12/2026

> **Recomendação para testes:** como o ambiente atual e o publicado compartilham o mesmo banco de dados Firestore, prefira executar testes com uma **caixinha de teste dedicada** (ex.: ciclo **2027**, início em Janeiro/2027 e quitação em Novembro/Dezembro/2027) e contas de teste separadas para Master, ADM e Participante.

---

## 1. Autenticação e Perfis

| ID | Cenário | Pré-condição | Passos | Resultado Esperado |
|---|---|---|---|---|
| CT-01 | Cadastro e verificação de e-mail | E-mail não cadastrado | Criar conta, tentar entrar antes de verificar, clicar no link enviado por e-mail e confirmar | Bloqueia acesso antes da verificação; libera acesso após confirmação criando perfil global `user`. |
| CT-02 | Login de usuário desativado | Master desativou perfil | Tentar entrar com a conta desativada | Exibe tela de **Acesso desativado** com opção de sair, preservando histórico anterior. |
| CT-03 | Login Master | Conta `alan.henryq@gmail.com` | Entrar e verificar menu lateral | Exibe opções exclusivas: **Criar caixinha** e **Gestão de usuários**. |
| CT-04 | Tema claro/escuro | Usuário logado | Alternar botão Claro/Escuro e recarregar | Tema é aplicado e mantido após recarregar a página. |

## 2. Criação e Configuração da Caixinha

| ID | Cenário | Passos | Resultado Esperado |
|---|---|---|---|
| CT-05 | Mês inicial padrão | Abrir **Criar caixinha** | Campo **Mês inicial** vem selecionado como **Janeiro**. |
| CT-06 | Apagar e redigitar campos inteiros | Em **Dia de vencimento** e **Nº de parcelas (meta mínima)**, apagar todo o conteúdo e digitar `5` ou `3` | Campo aceita ficar temporariamente vazio durante a digitação e salva `5` / `3` sem travar em `1`. |
| CT-07 | Zeros à esquerda em valores e juros | Apagar campo monetário/% e digitar `50` (ex.: em taxa de juros ou valor de rifa) | Não mantém zero à esquerda (`050`); registra `50`. No **Valor mensal**, respeita mínimo `1` ao sair do campo. |
| CT-08 | Validação do PIX oficial | Inserir chave inválida para CPF/e-mail/celular e depois válida | Barra/alerta chave fora do padrão e aplica máscara correta conforme tipo selecionado. |
| CT-09 | Alertas de coerência do ciclo | Configurar data de quitação anterior à última mensalidade ou rifa fora do período | Sistema exibe alerta de inconsistência antes de salvar. |
| CT-10 | Permissões granulares do ADM | Master desmarca `canManageLoans` ou `canApproveReceipts` | ADM deixa de ver/executar as ações bloqueadas naquela caixinha. |

## 3. Link de Convite, Pré-cadastro e Participantes

| ID | Cenário | Passos | Resultado Esperado |
|---|---|---|---|
| CT-11 | Link de convite | ADM copia link em **Convidar** (`?convite=...`) e novo usuário abre após verificar e-mail | Usuário é direcionado automaticamente para o pré-cadastro da caixinha correta. |
| CT-12 | Edição de pré-cadastro pendente | Participante envia pré-cadastro e edita telefone/PIX/cotas enquanto `pending` | Alterações são salvas e refletidas na fila do ADM/Master. |
| CT-13 | Aprovação de pré-cadastro | ADM aprova com opção **Gerar cronograma** marcada | Participante entra na caixinha com suas cotas e recebe mensalidades, meta de juros e rifas programadas. |
| CT-14 | Recusa de pré-cadastro | ADM recusa informando justificativa | Status muda para `rejected` e motivo fica visível ao usuário. |
| CT-15 | Importação de participantes | ADM com acesso a 2 caixinhas importa cotistas de uma para outra | Participantes selecionados são copiados com opções escolhidas sem duplicação indevida. |
| CT-16 | Reatribuição / exclusão (Master) | Master move pré-cadastro para outra caixinha ou exclui | Solicitação aparece na caixinha destino ou é removida definitivamente. |

## 4. Lançamentos, Meta de Juros e Perdão Auditável

| ID | Cenário | Passos | Resultado Esperado |
|---|---|---|---|
| CT-17 | Baixa manual parcial e total | ADM registra pagamento parcial e depois completa o valor | Status permanece `pending` enquanto parcial; muda para `paid` ao atingir o valor total. |
| CT-18 | Juros de atraso compostos | Ter lançamento vencido há mais de 1 dia com `lateInterestRate > 0` | Sistema calcula encargos proporcionais aos meses em atraso. |
| CT-19 | Trava da meta mínima com empréstimo ativo | Participante com empréstimo ativo **antes** da `settlementDate` | Parcelas da meta de juros ficam suspensas (`suspended_by_loan`) sem gerar atraso indevido. |
| CT-20 | Abatimento da meta por juros pagos | Pagar parcela de `loan_interest` | Valor pago abate automaticamente a meta mínima de juros até quitar (`met_by_loans`). |
| CT-21 | Meta após data de quitação | Acessar após `settlementDate` com meta ainda em aberto | Parcelas da meta deixam de ficar suspensas e passam a exibir saldo faltante. |
| CT-22 | Trava de perdão para ADM | Master deixa `forgiveByType.schedule_penalty = false` | ADM **não** consegue perdoar multa de agendamento; Master consegue perdoar e reverter. |
| CT-23 | Perdão com justificativa | Master perdoa lançamento com menos de 3 caracteres e depois com justificativa válida | Bloqueia motivo curto; registra `waived`, responsável, data/hora e valor auditável ao confirmar. |

## 5. Comprovantes e Limite de Arquivo

| ID | Cenário | Passos | Resultado Esperado |
|---|---|---|---|
| CT-24 | Upload de imagem válida | Participante anexa JPG/PNG em lançamento aberto | Imagem é comprimida, pré-visualizada e enviada; lançamento muda para `in_review`. |
| CT-25 | Upload de PDF válido (≤ 300 KB) | Participante anexa PDF leve válido | Arquivo é aceito, pré-visualizado e enviado para conferência. |
| CT-26 | Bloqueio de PDF > 300 KB | Participante tenta anexar PDF maior que 300 KB | Exibe erro orientando a enviar PDF mais leve ou foto/print; bloqueia envio. |
| CT-27 | Bloqueio de arquivo inválido/corrompido | Renomear arquivo comum para `.pdf` ou enviar formato não suportado | Recusa por validação de cabeçalho `%PDF-` ou formato não aceito. |
| CT-28 | Aprovação de comprovante | ADM clica em **Aprovar** | Comprovante vira `approved`, lançamento vira `paid` e empréstimo vinculado é atualizado. |
| CT-29 | Recusa de comprovante | ADM recusa informando motivo | Comprovante vira `rejected`, lançamento vira `rejected` e permite novo envio pelo participante. |

## 6. Empréstimos, Amortização e Agendamentos

| ID | Cenário | Passos | Resultado Esperado |
|---|---|---|---|
| CT-30 | Regra de corte normal vs. pós-corte | Criar empréstimo antes e depois do `loanCutoffDay` (ex.: dia 10 e dia 26) | Dia 10 vence no mês seguinte; dia 26 pula 1 mês (+2 meses). |
| CT-31 | Mês de exceção do corte | Criar empréstimo após dia 25 no `loanCutoffExceptionMonth` | 1º juro vence já no mês seguinte (não pula). |
| CT-32 | Geração de todas as parcelas de juros | Criar empréstimo no meio do ciclo (antes da `settlementDate`) | Gera todos os lançamentos mensais `loan_interest` até `settlementDate`. |
| CT-33 | Data pós-quitação sem juros | Informar data cujo 1º vencimento ultrapassa `settlementDate` | Prévia avisa claramente que **nenhuma parcela de juros** será gerada. |
| CT-34 | Sincronizar juros faltantes | Ter empréstimo ativo sem todas as parcelas geradas | Botão **Gerar juros faltantes** cria apenas as parcelas ausentes. |
| CT-35 | Limite por cota no Novo empréstimo | Cotista com 1 cota e limite R$ 2.500; tentar lançar R$ 2.600 ou somar empréstimos > R$ 2.500 | Exibe alerta vermelho e **bloqueia** envio acima do limite disponível. |
| CT-36 | Limite por cota no Agendamento | Cotista com R$ 2.500 de limite agenda R$ 1.500 e tenta agendar mais R$ 1.200 | Exibe `Agendado: R$ 1.500,00 · Disponível: R$ 1.000,00` e **bloqueia** o segundo agendamento. |
| CT-37 | Tomador terceiro no Agendamento | Com `allowThirdPartyLoans = true`, agendar para **Terceiro** (nome e telefone) | Exibe `Terceiro: Nome` na tabela e repassa automaticamente ao empréstimo ao efetivar. |
| CT-38 | Bloqueio de data retroativa (Participante) | Logado como Participante, abrir **Agendar** | Campo de data bloqueia datas anteriores a hoje (e após `settlementDate` quando futura). |
| CT-39 | Data retroativa permitida (ADM/Master) | Logado como ADM, agendar com data passada | Permite salvar com aviso de que aparecerá como **Expirado**. |
| CT-40 | Desistência exclusiva do Participante | Verificar coluna Ações de agendamento ativo como ADM e como Participante | **ADM não vê Desistir**; Participante vê **Desistir**, confirma e status vira `cancel_requested`. |
| CT-41 | Definição da multa pelo ADM | ADM abre **Definir multa** em agendamento `cancel_requested` | Escolhe **Lançar multa para pagamento** (cria `schedule_penalty`) ou **Converter em empréstimo** (cria empréstimo `from_penalty`). |
| CT-42 | Alertas de agendamento expirado | Ter agendamento `scheduled` com data `< hoje` | ADM vê alerta no **Painel**, contador no menu **Empréstimos** e banner na aba **Agendamentos**. |
| CT-43 | Ações do ADM em expirado | No agendamento expirado, testar **Reagendar** e **Cancelar sem multa** | **Reagendar** atualiza data e volta para `Agendado`; **Cancelar sem multa** muda para `cancelled_by_admin` sem gerar lançamento. |
| CT-44 | Efetivar com escolha de data e prévia | ADM clica em **Efetivar** num agendamento (ex.: `01/08/2026` ou data atual) | Abre modal com limite disponível, data efetiva (atalho **Usar hoje**) e prévia exata das parcelas de juros; bloqueia se exceder limite. |
| CT-45 | Amortização parcial (ADM) | ADM amortiza parte do empréstimo com aprovação imediata | Abate saldo devedor e recalcula parcelas futuras em aberto de `loan_interest`. |
| CT-46 | Quitação total com comprovante (Participante) | Participante envia quitação total com comprovante | Cria `loan_principal` `in_review` + recibo `pending`; após aprovação do ADM, quita empréstimo e remove juros futuros em aberto. |

## 7. Rifas, Fechamento, PIX e Reset

| ID | Cenário | Passos | Resultado Esperado |
|---|---|---|---|
| CT-47 | Rifa com cobrança automática | Criar rifa marcando geração de cobranças para ativos | Cria lançamento `raffle` proporcional às cotas de cada participante ativo. |
| CT-48 | Sorteio sem repetição no ciclo | Registrar ganhador em uma rifa e abrir novo sorteio | Participante que já ganhou deixa de aparecer na lista de elegíveis. |
| CT-49 | Fechamento e compartilhamento | Abrir **Fechamento**, conferir cálculos e clicar em **Compartilhar resumo** | Exibe bolo geral, base/cota, rateio extra, descontos, taxa admin e gera texto copiável/compartilhável. |
| CT-50 | QR Code PIX | Abrir QR Code no banner de PIX oficial com valor preenchido | Gera imagem de QR Code e código Copia e Cola válidos. |
| CT-51 | Reset parcial e total | Master abre **Gestão de usuários → Reset** | Parcial remove apenas itens selecionados; total exige checkbox + digitar `RESETAR TUDO` e mantém perfil Master. |

## 8. PWA e Compartilhamento Android

| ID | Cenário | Passos | Resultado Esperado |
|---|---|---|---|
| CT-52 | Instalação PWA | Abrir no Chrome (Android) ou Safari (iPhone) | Botão **Instalar app** ou *Adicionar à Tela de Início* instala o app com ícone e nome **Caixinha Fácil**. |
| CT-53 | Web Share Target (Android) | Compartilhar comprovante JPG/PDF de outro app para o **Caixinha Fácil** | App abre com aviso **Comprovante recebido** e permite vincular a um lançamento em aberto. |
| CT-54 | Indicador offline | Desligar internet no dispositivo | Exibe banner discreto avisando que está sem conexão. |
