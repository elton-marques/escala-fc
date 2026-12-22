# AGENTS.md — Escala FC

Instruções para agentes de código que trabalharem neste repositório.

## Visão geral e stack
- **Projeto:** Escala FC, PWA independente e não oficial, offline-first, para consulta de escalas 5×2, folgas, feriados e exceções pessoais.
- **Stack:** HTML, CSS e ES Modules nativos em `public/`, zero dependências externas e sem etapa de build.
- **Testes:** `npm test` (`node --test`). Todos os testes (atualmente 49) devem passar antes de commitar ou publicar.
- **Produção:** `https://escala.eltonmarques.com` (Cloudflare Workers Static Assets via `wrangler.jsonc`).

## Regras técnicas obrigatórias
- **CSP estrita:** nunca use `<script>` inline, atributos `style=""` inline nem `innerHTML` com dados dinâmicos. Construa DOM com `document.createElement` e `textContent`. Scripts críticos de inicialização ficam em arquivos externos (ex.: `public/js/tema-init.js`).
- **Textos da interface:** escreva em português do Brasil natural, **sem travessões (`—`)** e **sem citar "familiar"**. Use `"Trabalha"` (e não `"Trabalho"`) para dias normais de trabalho.
- **Integridade das escalas:** nunca invente ou complete semanas que não foram confirmadas oficialmente. Os 16 grupos com apenas 3 semanas confirmadas permanecem limitados por `vigenteAte: "2027-01-03"` em `public/data/grupos.json`.
- **Funcionalidades em standby:** mantenha o código subjacente intacto e controlado pelas flags:
  - `HORARIOS_ATIVOS = false`, `SETORES_ATIVOS = false`, `CATEGORIAS_ATIVAS = false` em `public/js/views/config.js`
  - *(Nota: `TROCA_FOLGA_ATIVA = true` em `public/js/views/excecoes.js` está ativa.)*

## Service Worker (`public/sw.js`) e precache
- **REGRA CRÍTICA (Cloudflare `HTTP 307`):** mantenha `"./"` em `PRECACHE_ASSETS` e **nunca** adicione `"./index.html"`. A Cloudflare redireciona `/index.html` para `/` com `307`, e navegadores bloqueiam respostas redirecionadas em requisições de navegação (`ERR_FAILED`). O teste em `tests/pwa.test.js` valida essa regra.
- Ao adicionar, remover ou renomear arquivos em `public/`, mantenha `PRECACHE_ASSETS` sincronizado.
- Não chame `self.skipWaiting()` diretamente no evento `install` (a atualização é controlada pelo usuário via mensagem `ATIVAR_ATUALIZACAO`).
- Ao responder navegações (`request.mode === "navigate"`), preserve `normalizarRespostaNavegacao()` para nunca retornar resposta com `redirected === true`.

## Changelog e versionamento
1. **Ajustes pequenos, correções e refinamentos visuais:**
   - **Não** altere `VERSAO_APP`, `HISTORICO_VERSOES` nem `package.json`.
   - Registre o item em `## [Em preparação]` no `CHANGELOG.md`.
   - Incremente apenas o sufixo `-rN` de `CACHE_NAME` em `public/sw.js` (ex.: `escala-fc-v1.8.0-r2` → `escala-fc-v1.8.0-r3`) para que o PWA detecte e ofereça a atualização.
2. **Nova versão oficial (quando acumular mudanças relevantes ou uma funcionalidade grande):**
   - Atualize a versão de forma sincronizada em:
     - `package.json` (`version`)
     - `public/js/app.js` (`VERSAO_APP`)
     - `public/js/views/config.js` (nova entrada no topo de `HISTORICO_VERSOES` com `versao`, `data` em `DD/MM/AAAA` e `itens`)
   - Mova os itens de `## [Em preparação]` para uma nova seção `## [X.Y.Z] - AAAA-MM-DD` no `CHANGELOG.md`.
   - Atualize `CACHE_NAME` em `public/sw.js` para `escala-fc-vX.Y.Z-r1` (o teste de consistência de versão em `tests/pwa.test.js` exige esse alinhamento).

## Fluxo de commit e deploy
1. Valide os testes:
   ```bash
   npm test
   ```
2. Faça commit usando Conventional Commits em português (`feat:`, `fix:`, `style:`, `docs:`, etc.) e envie para `origin/main`:
   ```bash
   git status
   git add <arquivos>
   git commit -m "tipo: resumo curto"
   git push origin main
   ```
3. **Publicação na Cloudflare (obrigatória para mudanças em `public/`):**
   - O `git push` para o GitHub **não** dispara deploy automático.
   - Sempre que alterar qualquer arquivo em `public/`, execute:
     ```bash
     npx --yes wrangler deploy
     ```
   - Após o deploy, confirme o `Current Version ID` e valide que `https://escala.eltonmarques.com` responde `HTTP 200`.
4. Na resposta final ao usuário, informe: resumo das mudanças, resultado de `npm test`, hash do commit, `CACHE_NAME` (quando alterado) e `Current Version ID` do Wrangler (quando houver deploy).

## Ambiente local
- Em Windows PowerShell 5.1, encadeie comandos com `;` (não `&&`) e verifique `$LASTEXITCODE`.
