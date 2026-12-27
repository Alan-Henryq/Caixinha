# Especificação de Segurança — Firestore (`Caixinha Fácil`)

## 1. Invariantes de Dados e Acesso
1. **Master único bootstrapado:** somente o e-mail `alan.henryq@gmail.com` com `email_verified == true` é reconhecido como **Master** global (sem claims não confiáveis).
2. **Isolamento de PII:** `/users/{uid}` só pode ser lido pelo próprio dono (`request.auth.uid == uid`) ou pelo **Master**.
3. **Administrador de caixinha:** acesso concedido apenas quando o usuário é o **Master** OU seu `email` verificado consta em `adminEmails` da caixinha pai (limitado a 10).
4. **Isolamento do Participante:** em `members`, `ledger`, `receipts`, `loans` e `schedules`, um participante só lê registros cujo `memberEmail` corresponda exatamente ao seu e-mail verificado (`request.auth.token.email.lower()`).
5. **Prevenção de auto-promoção:** nenhum usuário comum pode alterar `globalRole`, `adminUids`, `adminEmails`, `adminPermissions` ou `role` de membro.
6. **Validação estrita (Anti-Update-Gap):** todas as escritas (`create` e `update`) passam por helpers `isValid[Entity]`, com limites de tamanho em todas as strings, checagem de `keys().hasOnly(...)` e `affectedKeys().hasOnly(...)`, e timestamps obrigatórios iguais a `request.time`.
7. **Comprovantes protegidos:** participante só cria comprovante (`status == 'pending'`) para o seu próprio e-mail com `uploadedByUid == request.auth.uid`; aprovação/rejeição só pode ser feita por Master ou Administrador.

## 2. "Dirty Dozen" Payloads de Teste
1. Auto-promoção de `globalRole: "master"` ao criar `/users/{uid}`.
2. Spoofing de e-mail admin com `email_verified: false`.
3. Leitura de `/users/{outroUid}` por um participante comum.
4. Atualização de `adminPermissions` por um Administrador não-Master.
5. Injeção de campo fantasma (`isApproved: true`) em `ledger` via `create`.
6. Criação de `receipt` diretamente com `status: "approved"` pelo participante.
7. Listagem global de `ledger` por participante sem filtro de `memberEmail`.
8. Injeção de ID longo (>128 chars) ou com caracteres especiais em `caixinhaId`.
9. Injeção de imagem > 450 KB em `receipts.imageDataUrl`.
10. Alteração de `createdAt` ou `createdBy` em `update`.
11. Criação de `loan` com `principalAmount <= 0` ou por um participante comum.
12. Alteração de `status` de um comprovante já `approved` por usuário não-admin.
