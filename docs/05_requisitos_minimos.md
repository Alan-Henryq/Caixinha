# 05 — Requisitos Mínimos para o Sistema Funcionar

**Sistema:** Caixinha Fácil  
**Versão:** 1.0.0  
**Data de referência:** 30/12/2026

---

## 1. Requisitos para Usuários Finais (Celular e Computador)

### 1.1 Navegadores compatíveis
Qualquer navegador moderno atualizado (com suporte a JavaScript, HTTPS, Service Worker e LocalStorage):
- **Android:** Google Chrome (recomendado) ou Microsoft Edge.
- **iPhone / iPad (iOS):** Safari (necessário para instalação na Tela de Início via *Compartilhar → Adicionar à Tela de Início*).
- **Computador (Windows / macOS / Linux):** Chrome, Edge, Firefox ou Safari atualizados.

### 1.2 Hardware e Tela
- **Celular:** smartphone Android ou iOS com espaço mínimo livre para cache do app (~20 MB) e câmera ou galeria para anexar comprovantes.
- **Tela:** responsivo para celulares, tablets e computadores (largura mínima recomendada: **360 px**).

### 1.3 Conectividade
- **Conexão com internet obrigatória** para login, envio de comprovantes, sincronização e gravação de dados no Firebase.
- O aplicativo carrega recursos em cache (PWA) e exibe aviso quando está offline, mas **não sincroniza operações offline**.

### 1.4 Conta de Usuário
- **Endereço de e-mail válido e acessível** (o sistema exige confirmação de e-mail antes de liberar o acesso).
- Conta ativa (não desativada pelo Master).

### 1.5 Arquivos de Comprovante
- **Formatos aceitos:** imagem (`JPG`, `JPEG`, `PNG`, `WebP`) ou documento `PDF` válido (assinatura interna `%PDF-`).
- **Tamanho máximo:** **300 KB** para PDF (imagens são redimensionadas e comprimidas automaticamente no navegador até ~400 KB em base64, equivalente a ~300 KB reais).

### 1.6 Recursos Opcionais no Celular
- **Instalação como aplicativo (PWA):** disponível em HTTPS via Chrome/Edge (Android) ou Safari (iOS).
- **Compartilhar comprovante direto do banco (Web Share Target):** funciona no **Android** com o app **Caixinha Fácil instalado** via Chrome/Edge. No iOS, o upload deve ser feito de dentro do aplicativo.
- **Compartilhamento nativo de mensagens/PIX:** usa `navigator.share` quando disponível; caso contrário, copia automaticamente para a área de transferência.

---

## 2. Requisitos de Infraestrutura e Serviços em Nuvem

### 2.1 Firebase
- **Projeto Firebase ativo** com:
  - **Firebase Authentication:** provedor **E-mail/Senha** habilitado e envio de e-mail de verificação funcionando.
  - **Cloud Firestore:** banco de dados criado e **regras de segurança (`firestore.rules`) publicadas**.
  - Conta **Master** configurada (`alan.henryq@gmail.com`).
- **Observação sobre cotas:** o armazenamento de comprovantes ocorre diretamente nos documentos do Firestore (com compressão/limite de 300 KB); é importante monitorar o uso de armazenamento e leituras/escritas conforme o número de caixinhas e participantes crescer.

### 2.2 Hospedagem / Publicação
- Ambiente com **HTTPS obrigatório** (exigido para PWA, Service Worker e Web Share Target).
- Servidor estático SPA capaz de servir o build Vite (`dist/`) com fallback para `index.html`.
- No ambiente de desenvolvimento: execução na porta `3000`.

### 2.3 Separação de Ambientes (Recomendação Operacional)
- Atualmente desenvolvimento e produção compartilham o mesmo banco Firestore.
- Para evitar risco de afetar dados reais em testes futuros, recomenda-se manter uma **caixinha de teste identificada** ou, em evolução futura, provisionar um segundo projeto Firebase exclusivo para homologação.

---

## 3. Requisitos de Desenvolvimento e Manutenção (Equipe Técnica)

- **Node.js:** versão LTS recente compatível com Vite 8 e TypeScript 7.
- **Dependências principais:** React 19, Vite 8, Tailwind CSS 4, Firebase SDK 13, `vite-plugin-pwa`, `recharts`, `lucide-react`, `qrcode`.
- **Ferramentas de verificação:**
  - `npm run lint` (`tsc --noEmit`) — checagem de tipos.
  - `npm run build` (`vite build`) — geração do build de produção.
  - `npx eslint firestore.rules` — validação sintática e de segurança das regras do Firestore antes de cada publicação de regras.
- **Ciclo de atualização:** sempre que houver alteração de regras, validar e publicar `firestore.rules`; sempre que houver alteração de código, compilar e **republicar o aplicativo**.
