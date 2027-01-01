# 03 — Relatório de Testes e Homologação

**Sistema:** Caixinha Fácil  
**Versão:** 1.0.0  
**Data do relatório:** 30/12/2026  
**Ambiente analisado:** Banco compartilhado (dev e produção utilizam o mesmo banco Cloud Firestore `ai-studio-e7881453-f2e8-4ef6-ba4b-79325cdf9bd8`, projeto `quiet-comfort-09v0l`).

---

## 1. Resumo Executivo

As verificações técnicas automatizadas do projeto atual (**compilação de produção**, **checagem estática de tipos TypeScript**, **lint de segurança das regras do Firestore** e **publicação das regras no Firebase**) foram concluídas sem erros.  

Durante a homologação assistida com o responsável pelo sistema, foram identificados e corrigidos **9 ajustes funcionais e de usabilidade**. Os testes manuais ponta a ponta no aplicativo publicado permanecem abertos para confirmação final do responsável (preferencialmente em uma caixinha de teste **2027**).

---

## 2. Verificações Técnicas Executadas

| Verificação | Comando / Ação | Resultado | Observação |
|---|---|---|---|
| Compilação de produção | `vite build` | ✅ Aprovado | Bundle gerado sem erros. |
| Checagem de tipos | `tsc --noEmit` | ✅ Aprovado | Zero erros de TypeScript. |
| Auditoria de regras Firestore | `npx eslint firestore.rules` | ✅ Aprovado | Zero erros ou avisos após incluir `loan_principal` (`in_review`), `cancel_requested`, `cancelled_by_admin`, `targetDate` e campos de terceiro em `schedules`. |
| Publicação de regras | Deploy no projeto Firebase | ✅ Concluído | Regras publicadas e ativas no banco. |

---

## 3. Problemas Identificados na Homologação e Correções Aplicadas

| ID | Problema encontrado durante os testes | Causa raiz | Correção aplicada | Status |
|---|---|---|---|---|
| H-01 | Impossível apagar completamente **Dia de vencimento** e **Nº de parcelas (meta mínima)** ao criar/editar caixinha (ficava travado em `1`) | Input numérico convertia vazio diretamente para o valor mínimo durante a digitação | Criado componente `IntInput` com estado de rascunho livre enquanto focado e ajuste apenas ao sair do campo (`blur`). | ✅ Corrigido |
| H-02 | Campos monetários e de juros (%) mantinham zero à esquerda (ex.: `050`) ao redigitar | Conversão numérica sem normalização de zeros à esquerda | Criado componente `DecimalInput` que remove zeros à esquerda mantendo decimais (`0,5`) e preserva mínimo `1` apenas no **Valor mensal**. | ✅ Corrigido |
| H-03 | Campo de chave PIX oficial na criação da caixinha sem máscara/validação padrão | `CreateCaixinhaModal` não aplicava os formatadores/validadores existentes | Integrados `formatPixKey`, `getPixPlaceholder`, `validatePixKey`, `formatPersonName` e `normalizePersonName` ao PIX oficial. | ✅ Corrigido |
| H-04 | Mês inicial da nova caixinha não iniciava em Janeiro por padrão | `buildDefaultRules` estava configurado com outro mês inicial | Ajustado `startMonth: 1` (Janeiro) e datas padrão coerentes do ciclo sem alertas de inconsistência. | ✅ Corrigido |
| H-05 | Participante não via botão **Desistir** nos próprios agendamentos, e ADM via botão Desistir | Fluxo antigo não diferenciava solicitação do participante da decisão do ADM | Separados os fluxos: **Desistir** exclusivo do participante (`cancel_requested`); ADM define apenas a forma da multa (`Definir multa`), mantendo a trava de perdão (`forgiveByType.schedule_penalty`). | ✅ Corrigido |
| H-06 | Agendamento aceitava apenas mês previsto em vez de data exata e não alertava vencidos | Formulário e modelo armazenavam apenas `targetMonth`/`targetYear` | Adicionado `targetDate` (calendário), detecção de **Expirado**, alertas no Painel/menu/aba Agendamentos e ações do ADM (**Efetivar**, **Reagendar**, **Cancelar sem multa**). | ✅ Corrigido |
| H-07 | Ao **Efetivar** agendamento com data antiga (ex.: `01/08/2026`), não gerava parcelas de juros | `convertScheduleToLoan` ignorava `targetDate` e sempre usava a data de hoje (após `06/12/2026`) | Criado modal de confirmação ao **Efetivar** com escolha da **data efetiva do empréstimo** (sugerindo a data agendada + atalho **Usar hoje**) e prévia ao vivo dos juros gerados. | ✅ Corrigido |
| H-08 | Participante podia agendar ou receber empréstimos acima do limite por cota (ex.: R$ 2.500) | Formulários mostravam apenas aviso amarelo no Novo empréstimo e não somavam agendamentos pendentes | Implementada trava real do limite por cota no **Agendar** (ativos + agendados), no **Efetivar** (ativos) e no **Novo empréstimo** (ativos). | ✅ Corrigido |
| H-09 | Agendamento não permitia informar se o empréstimo era para terceiro quando habilitado | `LoanSchedule` e modal de agendamento não possuíam campos de tomador | Adicionados `borrowerType`, `thirdPartyName` e `thirdPartyPhone` (tipos, regras Firestore, formulário, tabela e repasse automático ao efetivar). | ✅ Corrigido |
| H-10 | Amortização/quitação pelo participante sem fluxo direto com comprovante em Empréstimos | Faltava ação dedicada com upload e validação cruzada nas regras | Adicionado `submitLoanAmortization` em Empréstimos com upload obrigatório para conferência e regra `getAfter` no Firestore. | ✅ Corrigido |

---

## 4. Pontos de Atenção e Limitações Conhecidas

1. **Banco compartilhado entre dev e produção:** ambos apontam para o mesmo banco Firestore. Qualquer cadastro, teste ou reset executado em um ambiente afeta o outro imediatamente.
2. **Efeito do calendário na caixinha de teste 2026:** como a data atual é **30/12/2026** e a caixinha de teste foi configurada com quitação até **06/12/2026**, empréstimos lançados com a data de hoje geram 1º vencimento em 2027 (zero parcelas de juros) e a meta mínima de juros deixa de ficar suspensa. Para testes realistas de produção, recomenda-se criar uma caixinha de teste **2027**.
3. **Reset total do sistema:** apaga todos os documentos do Firestore (exceto perfil Master), mas **não remove contas de login do Firebase Authentication** (usuários podem continuar entrando com e-mail/senha existentes e refazer o vínculo).
4. **Limite de PDF e imagem:** mantido em **300 KB** para garantir armazenamento seguro dentro dos limites de documento do Firestore (não há Cloud Storage externo configurado).
5. **Notificações:** alertas de agendamentos expirados, pedidos de desistência, comprovantes e pré-cadastros são **internos ao aplicativo** (Painel, badges do menu e banners); notificações push externas não fazem parte da versão 1.0.0.
6. **Publicação necessária:** sempre que o código do aplicativo é atualizado, é necessário **publicar o aplicativo novamente** para que o link compartilhado receba as alterações.

---

## 5. Checklist de Homologação Manual (A Executar no App Publicado)

| Bloco | Casos de Teste | Status | Responsável | Data / Observações |
|---|---|---|---|---|
| Autenticação e perfis | CT-01 a CT-04 | ⏳ Pendente | | |
| Criação e regras da caixinha | CT-05 a CT-10 | ⏳ Pendente | | |
| Convite, pré-cadastro e participantes | CT-11 a CT-16 | ⏳ Pendente | | |
| Lançamentos, meta de juros e perdão | CT-17 a CT-23 | ⏳ Pendente | | |
| Comprovantes e PDF 300 KB | CT-24 a CT-29 | ⏳ Pendente | | |
| Empréstimos, limites, terceiros e agendamentos | CT-30 a CT-46 | ⏳ Pendente | | |
| Rifas, fechamento, PIX e reset | CT-47 a CT-51 | ⏳ Pendente | | |
| PWA e Share Target Android | CT-52 a CT-54 | ⏳ Pendente | | |

---

## 6. Decisão de Homologação

- **Situação atual:** Em homologação final — aguardando execução da bateria manual acima após republicação do aplicativo.
- **Assinatura / Aprovação:** `___________________________`   **Data:** `___/___/202_`
