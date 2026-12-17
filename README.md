# Escala FC

[![CI](https://github.com/elton-marques/escala-fc/actions/workflows/ci.yml/badge.svg)](https://github.com/elton-marques/escala-fc/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-22c55e.svg)](./LICENSE)

🇧🇷 **Português (Brasil)** · 🇺🇸 [English](./README.en.md)

> **Aviso:** Este aplicativo é independente e não oficial. As datas exibidas são uma previsão — em caso de dúvida, confirme sempre na escala oficial da empresa.

PWA gratuita, offline-first e sem dependências externas para consulta de dias de trabalho e folga da Prevenção de Perdas.

**Acesso ao aplicativo:** https://escala.eltonmarques.com

---

## Capturas de tela

| Início (tema escuro) | Calendário (tema escuro) | Configurações (tema claro) |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/inicio-dark.png?raw=true&v=1.2.0" alt="Tela Início no tema escuro" width="240" /> | <img src="./docs/screenshots/calendario-dark.png?raw=true&v=1.2.0" alt="Calendário mensal no tema escuro" width="240" /> | <img src="./docs/screenshots/config-light.png?raw=true&v=1.2.0" alt="Configurações no tema claro" width="240" /> |

## Recursos da versão atual (v1.2.0)

- **Configuração inicial guiada:** no primeiro acesso, a pessoa escolhe seu turno principal (**Abertura** ou **Fechamento**) e seu grupo (**Masculino: D1–D4** e **Feminino: HP1, HP2, I1** — com **D4** ativo e os demais exibidos como *Em breve*), seguida do convite de instalação do PWA.
- **Início:** situação de hoje (com horário e intervalo em dias de trabalho), grupo e semana atual do ciclo (1 a 4), próxima folga, próximos 7 dias (com feriados quando houver) e indicadores do mês atual (folgas e domingos trabalhados, com indicação de contagem parcial quando a escala começa no meio do mês).
- **Calendário mensal e anual:** visão mensal com semana iniciando na segunda-feira, deslize horizontal interativo (**swipe** estilo app nativo) nas abas e no calendário, botões anterior/próximo/Hoje, visual limpo sem siglas nas células (usando cores da caixa e do número para folgas, domingos, feriados confirmados/previstos/com folga, exceções pessoais e Hoje), card de feriados do mês acima da legenda, visão anual com os 12 meses clicáveis e modal de detalhes do dia.
- **Aparência configurável:** tema **Escuro** (padrão), **Claro** ou **Automático** seguindo o sistema do celular.
- **Exceções e troca de folga:** cadastro de `folga_extra`, `trabalho_extra`, `ferias` e `afastamento` por data única ou período, detecção de conflitos com confirmação explícita e troca de folga atômica vinculada por `trocaId` (com edição em par e remoção conjunta).
- **Horários personalizados:** em **Configurações → Meus horários**, troca rápida entre **Abertura** (`07:45–17:39`, dom/feriado `08:45–18:19` com intervalo `12:00–13:10`) e **Fechamento** (`11:00–20:54`), além de atalho para **Intermédio** (`09:00–18:54`) e edição livre de entrada, saída e intervalo.
- **Backup e privacidade:** sem login, sem backend, sem cookies de rastreamento e sem analytics; todos os dados ficam apenas no `localStorage` do navegador (`escala-fc:dados`), com exportação e importação atômica em JSON com prévia.
- **PWA offline e atualização controlada:** ícones próprios (`192×192`, `512×512`, `maskable` e `apple-touch-icon` `180×180`), funcionamento offline após o primeiro cache completo e atualização controlada pelo banner **“Atualização disponível”** sem apagar dados locais.

## Arquitetura e estrutura

HTML, CSS e JavaScript com módulos ES puros, sem framework e sem etapa de build.

```text
escala-fc/
  public/
    index.html
    manifest.webmanifest
    sw.js
    _headers
    css/styles.css
    js/
      app.js
      motor.js
      storage.js
      views/
        inicio.js
        calendario.js
        excecoes.js
        config.js
    data/
      grupos.json
      feriados.json
    icons/
  tests/
    motor.test.js
    calendario.test.js
    inicio.test.js
    storage.test.js
    pwa.test.js
  package.json
  wrangler.jsonc
  CHANGELOG.md
  README.md
  README.en.md
```

## Executando testes e servidor local

Requisitos: **Node.js 20+** (testado em Node 24). Não há dependências externas (`npm install` não é necessário).

```bash
# Rodar toda a suíte de testes (39 testes com node --test)
npm test
```

Para testar localmente via HTTP (necessário para módulos ES e Service Worker):

```bash
# Usando Wrangler (Cloudflare)
npx wrangler dev

# Ou qualquer servidor estático apontando para public/
npx serve public
```

## Como cadastrar um novo grupo

Os grupos ficam configurados em `public/data/grupos.json`, sem necessidade de alterar o motor de cálculo ou as telas.

1. Remova o grupo da lista `gruposEmBreve` (se estiver listado lá) e adicione-o ao array `grupos` em `public/data/grupos.json`:

```json
{
  "id": "d1",
  "nome": "D1",
  "categoria": "Masculino",
  "escalas": [
    {
      "vigenteDesde": "2027-01-04",
      "ancora": "2027-01-04",
      "semanas": [
        [3, 7],
        [1, 7],
        [2, 4],
        [2, 3]
      ],
      "entrada": "07:45",
      "saida": "17:39",
      "intervalo": ["11:30", "13:00"]
    }
  ]
}
```

2. Regras de validação obrigatórias:
   - `id`: único, minúsculo e simples (ex.: `d1`, `d4`, `hp1`, `i1`).
   - `vigenteDesde` e `ancora`: datas válidas `AAAA-MM-DD`; `ancora` **deve ser uma segunda-feira** e não pode ser posterior a `vigenteDesde`.
   - `semanas`: exatamente 4 semanas; cada semana lista os dias de folga entre `1` (segunda) e `7` (domingo), sem duplicatas.
   - `entrada`, `saida` e `intervalo`: formato `HH:mm` com `entrada < intervalo[0] < intervalo[1] < saida`.
   - Para alterar uma escala no futuro **sem mudar o histórico**, adicione uma nova versão em `escalas` com `vigenteDesde` posterior (ordenadas de forma crescente), podendo manter a `ancora` anterior para preservar a fase do ciclo.

3. Execute `npm test` para validar o arquivo antes de publicar.

## Como atualizar feriados

Os feriados ficam em `public/data/feriados.json`, indexados por data `AAAA-MM-DD`:

```json
{
  "2026-12-25": {
    "nome": "Natal",
    "status": "loja_fechada",
    "previsto": false
  }
}
```

- `status`: `"trabalhado"` ou `"loja_fechada"`.
- `previsto`: booleano obrigatório.
  - `previsto: true` é apenas informativo e **nunca altera a escala-base**.
  - `previsto: false` com `status: "loja_fechada"` transforma o dia em folga (respeitando exceções pessoais).
- Após editar, rode `npm test` e atualize `CACHE_NAME` em `public/sw.js` e `VERSAO_APP` em `public/js/app.js`.

## Publicação (Cloudflare Workers Static Assets)

O projeto publica apenas os arquivos estáticos de `./public/` (incluindo `public/_headers` com CSP restritiva, `X-Frame-Options: DENY` e `X-Robots-Tag: noindex`) conforme configurado em `wrangler.jsonc`.

```bash
# 1. Autenticar na Cloudflare (primeira vez)
npx wrangler login

# 2. Publicar
npx wrangler deploy
```

> **Lembrete:** antes de publicar uma nova versão, incremente `CACHE_NAME` (`public/sw.js`) e `VERSAO_APP` (`public/js/app.js`) para que os usuários recebam o banner **“Atualização disponível”**.

## Checklist de validação em celular

- **Android (Chrome):** abrir a URL HTTPS, escolher turno e grupo, instalar pelo botão **Instalar app**, ativar o modo avião e confirmar o uso offline em todas as abas.
- **iPhone (Safari):** abrir a URL HTTPS, usar **Compartilhar → Adicionar à Tela de Início**, abrir pelo ícone e testar no modo avião.
- **Atualização controlada:** ao publicar nova versão, validar que aparece **“Atualização disponível”**, que tocar em **Atualizar** recarrega uma única vez e que as exceções salvas no `localStorage` permanecem intactas.

## Planos futuros (roadmap)

1. **Novos grupos confirmados:** cadastrar as escalas oficiais de **D1–D3** (Masculino) e **HP1, HP2, I1** (Feminino) em `public/data/grupos.json`, além do horário padrão de **Fechamento** nos domingos e feriados.
2. **Gestão ampliada de escalas e horários individuais:** evoluir o cadastro de turnos conforme as particularidades de cada grupo/setor.
3. **Demandas e atividades por dia:** permitir registrar tarefas/demandas em datas específicas, integradas ao calendário e ao resumo do dia.
4. **Exportação `.ics` (Google Agenda):** gerar arquivo de calendário com as folgas do ciclo para lembretes nativos.
5. **Refino visual e de experiência:** nova rodada dedicada de design após o uso inicial pela equipe.

## Licença

Distribuído sob a licença [MIT](./LICENSE).

## Autor

Desenvolvido por [Elton Marques](https://eltonmarques.com).
