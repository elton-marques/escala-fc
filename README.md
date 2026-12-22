# Escala FC

[![CI](https://github.com/elton-marques/escala-fc/actions/workflows/ci.yml/badge.svg)](https://github.com/elton-marques/escala-fc/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-22c55e.svg)](./LICENSE)

🇧🇷 **Português (Brasil)** · 🇺🇸 [English](./README.en.md)

> **Aviso:** Este aplicativo é independente e não oficial. As datas exibidas são uma previsão — em caso de dúvida, confirme sempre na escala oficial da empresa.

PWA gratuita, offline-first e sem dependências externas para consulta de dias de trabalho, folgas, feriados e exceções pessoais na escala 5×2.

**Acesso ao aplicativo:** https://escala.eltonmarques.com

---

## Capturas de tela

| Início (tema escuro) | Calendário (tema escuro) | Configurações (tema claro) |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/inicio-dark.png?raw=true&v=1.2.0" alt="Tela Início no tema escuro" width="240" /> | <img src="./docs/screenshots/calendario-dark.png?raw=true&v=1.2.0" alt="Calendário mensal no tema escuro" width="240" /> | <img src="./docs/screenshots/config-light.png?raw=true&v=1.2.0" alt="Configurações no tema claro" width="240" /> |

## Recursos da versão atual (v1.8.0)

- **30 grupos cadastrados com busca rápida:** no primeiro acesso e em **Configurações → Grupo da escala**, o usuário escolhe entre os 30 grupos disponíveis (`D1–D4`, `HP1`, `HP2`, `I1`, `N1–N7`, `Q1–Q4`, `QE1–QE4`, `S`, `W1–W4`, `X`, `Y` e `Z`), com campo de busca instantânea.
  - **14 grupos completos para o ano inteiro:** `D1`, `D4`, `HP1` (4 semanas), `S` e `N7` (folga fixa), `X`, `Y`, `Z` (3 semanas) e `N1–N6` (6 semanas).
  - **16 grupos com 3 semanas confirmadas (`14/12/2026` a `03/01/2027`):** `D2`, `D3`, `HP2`, `I1`, `Q1–Q4`, `QE1–QE4` e `W1–W4`, limitados por `vigenteAte` até a confirmação da 4ª semana do ciclo (sem projeção fictícia).
- **Início:** situação de hoje (**Trabalha** / **Folga**), semana atual do ciclo (ou *Folga fixa*), próxima folga (com indicação de dias seguidos), indicadores do mês atual (folgas e domingos trabalhados, com indicação de contagem parcial quando o mês tem dias sem escala cadastrada), próximos 7 dias (com feriados quando houver) e resumo recolhível **Ver ciclo completo** do grupo.
- **Calendário mensal e anual:** visão mensal com semana iniciando na segunda-feira, deslize horizontal interativo (**swipe** estilo app nativo) nas abas e no calendário, botões anterior/próximo/Hoje (com animação de swipe), resumo do período (folgas e domingos trabalhados), comparação de **folga em comum** com outro grupo (persistida localmente, com próxima folga juntos e aviso de `vigenteAte` também no modo anual), visual limpo sem siglas nas células, card de feriados do mês acima da legenda, visão anual com os 12 meses clicáveis e modal de detalhes do dia.
- **Aparência configurável:** tema **Escuro** (padrão), **Claro** ou **Automático** seguindo o sistema do celular, com carregamento sem flash de tema (`tema-init.js`).
- **Exceções pessoais e troca de folga:** cadastro de **Folga de banco de horas**, **Folga de feriado**, **Folga extra**, **Trabalho extra**, **Férias** e **Afastamento** por data única ou período, **Trocar folga** pontual (vinculando as duas datas atomicamente sem alterar o restante do ciclo), agrupamento automático de períodos consecutivos na lista, histórico recolhível para datas passadas, detecção de conflitos e confirmação explícita. *(Recursos de horários personalizados e setores permanecem em standby no código para ativação futura.)*
- **Exportação para agenda (`.ics`):** geração de arquivo RFC 5545 para os próximos **30** ou **90 dias** com lembrete automático na véspera às 19:00 e aviso quando limitado por `vigenteAte`.
- **Visão do ciclo completo:** disponível na tela **Início** e em **Configurações → Grupo da escala → Ver ciclo completo**, permitindo consultar o padrão repetitivo semanal de folgas do grupo ativo.
- **Backup e privacidade:** sem login, sem backend, sem cookies de rastreamento e sem analytics; todos os dados ficam apenas no `localStorage` do navegador (`escala-fc:dados`), com exportação e importação atômica em JSON com prévia.
- **PWA offline e atualização controlada:** ícones próprios otimizados (`64×64` para o topo, `192×192`, `512×512`, `maskable` e `apple-touch-icon` `180×180`), funcionamento offline após o primeiro cache completo, indicador em Configurações quando o app já está instalado e atualização controlada pelo banner **“Atualização disponível”** (ou checagem imediata ao tocar na logo) sem apagar dados locais.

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
      tema-init.js
      ui.js
      app.js
      motor.js
      storage.js
      ics.js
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
    ics.test.js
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
# Rodar toda a suíte de testes (49 testes com node --test)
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
   - `vigenteDesde` e `ancora`: datas válidas `AAAA-MM-DD`; `ancora` **deve ser uma segunda-feira** e não pode ser posterior a `vigenteDesde`. Opcionalmente, `vigenteAte` limita o fim de uma escala parcial.
   - `semanas`: entre 1 e 12 semanas (ex.: 1 para folga fixa, 3, 4 ou 6 para ciclos rotativos); cada semana lista os dias de folga entre `1` (segunda) e `7` (domingo), sem duplicatas.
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

- **Android (Chrome):** abrir a URL HTTPS, escolher o grupo, instalar pelo botão **Instalar app**, ativar o modo avião e confirmar o uso offline em todas as abas.
- **iPhone (Safari):** abrir a URL HTTPS, usar **Compartilhar → Adicionar à Tela de Início**, abrir pelo ícone e testar no modo avião.
- **Atualização controlada:** ao publicar nova versão, validar que aparece **“Atualização disponível”**, que tocar em **Atualizar** recarrega uma única vez e que as exceções salvas no `localStorage` permanecem intactas.

## Planos futuros (roadmap)

1. **Completar a 4ª semana dos grupos parciais:** assim que sair a 4ª semana oficial de `D2`, `D3`, `HP2`, `I1`, `Q1–Q4`, `QE1–QE4` e `W1–W4`, remover o limite `vigenteAte` para liberar o cálculo do ano inteiro.
2. **Confirmar feriados de 2027:** atualizar `previsto: false` conforme a convenção coletiva for publicada.
3. **Organização por setores e horários (opcional):** reativar filtros por setor e horários individuais quando os turnos e vínculos de cada filial/setor forem mapeados.
4. **Demandas e atividades por dia:** permitir registrar tarefas/demandas em datas específicas, integradas ao calendário e ao resumo do dia.
5. **Refino visual e de experiência:** ajustes contínuos com base no uso real pela equipe (incluindo atualização das capturas de tela em `docs/screenshots/`).

## Licença

Distribuído sob a licença [MIT](./LICENSE).

## Autor

Desenvolvido por [Elton Marques](https://eltonmarques.com).
