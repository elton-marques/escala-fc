# Escala FC

> **Aviso:** Ferramenta independente e não oficial. Escala prevista. Em caso de dúvida, vale a escala oficial da empresa.

PWA gratuita e sem dependências externas para consulta de dias de trabalho e folga da Prevenção de Perdas (versão 1 atendendo ao grupo **D4**, preparada para novos grupos por configuração).

## Recursos da versão 1

- **Início:** situação de hoje (com horário e intervalo em dias de trabalho), grupo e semana do ciclo, próxima folga, próximos 7 dias e indicadores do mês atual (folgas e domingos trabalhados).
- **Calendário:** visão mensal (semana iniciando na segunda-feira, botões anterior/próximo/Hoje, lista de feriados do mês) e visão anual (12 meses clicáveis), com legenda acessível (`F`, `D`, `T`/`T*`, `Fer`/`Fer*`, exceção pessoal, Hoje e sem escala) e detalhes do dia.
- **Exceções e troca de folga:** cadastro de `folga_extra`, `trabalho_extra`, `ferias` e `afastamento` por data única ou período, detecção de conflitos com confirmação explícita e troca de folga atômica vinculada por `trocaId`.
- **Horários personalizados:** em **Configurações**, cada usuário pode personalizar opcionalmente seu horário padrão (segunda a sábado) e um horário próprio para domingos e feriados trabalhados (por exemplo, com intervalo menor de 1h10), sem alterar a escala-base do grupo.
- **Backup e privacidade:** dados salvos apenas no `localStorage` do aparelho/navegador (`escala-fc:dados`), sem login, sem backend e sem analytics; exportação e importação atômica de backup em JSON com prévia.
- **PWA offline:** instalável no Android e iPhone, funcionamento offline após o primeiro cache completo e atualização controlada pelo botão **Atualizar**.

## Estrutura do projeto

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
  package.json
  wrangler.jsonc
  README.md
```

## Executando testes e servidor local

Requisitos: **Node.js 20+** (testado em Node 24). Não é necessário `npm install`.

```bash
# Rodar toda a suíte de testes
npm test
```

Para testar localmente no navegador (necessário servir via HTTP para módulos ES e Service Worker):

```bash
# Usando Wrangler (Cloudflare)
npx wrangler dev

# Ou qualquer servidor estático local apontando para public/, por exemplo:
npx serve public
```

## Como cadastrar um novo grupo

Os grupos ficam em `public/data/grupos.json`. Não é necessário alterar o motor de cálculo nem as telas.

1. Adicione um novo objeto dentro do array `grupos` em `public/data/grupos.json`:

```json
{
  "id": "d1",
  "nome": "D1",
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

2. Respeite as regras obrigatórias de validação:
   - `id`: único, minúsculo e simples (ex.: `d1`, `d4`, `fem1`).
   - `vigenteDesde` e `ancora`: datas válidas `AAAA-MM-DD`; `ancora` **precisa ser uma segunda-feira** e não pode ser posterior a `vigenteDesde`.
   - `semanas`: exatamente 4 semanas; cada semana lista os dias de folga entre `1` (segunda) e `7` (domingo), sem duplicatas.
   - `entrada`, `saida` e `intervalo`: formato `HH:mm` com `entrada < intervalo[0] < intervalo[1] < saida`.
   - Para alterar a escala de um grupo no futuro **sem mudar o histórico**, adicione uma nova entrada em `escalas` com `vigenteDesde` posterior (mantendo as versões ordenadas por `vigenteDesde` crescente). Você pode manter a `ancora` anterior se quiser preservar a fase do ciclo.

3. Rode `npm test` para validar o arquivo antes de publicar. Quando houver dois ou mais grupos válidos, o seletor de grupo aparece automaticamente em **Configurações**.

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
- Após editar, rode `npm test` e incremente `CACHE_NAME` em `public/sw.js` para que os aparelhos recebam a atualização.

## Publicação (Cloudflare Workers Static Assets)

O projeto está configurado em `wrangler.jsonc` para publicar apenas os arquivos estáticos de `./public/` (incluindo `public/_headers` com CSP restritiva e `X-Robots-Tag: noindex`).

```bash
# 1. Autenticar na sua conta Cloudflare (primeira vez)
npx wrangler login

# 2. Publicar
npx wrangler deploy
```

> **Lembrete antes de publicar uma nova versão:** sempre incremente a versão em `CACHE_NAME` (`public/sw.js`) e `VERSAO_APP` (`public/js/app.js`) para que os usuários vejam o aviso **“Atualização disponível”**.

## Checklist de validação em celular

- **Android (Chrome):** abrir a URL HTTPS publicada, aguardar o carregamento inicial, instalar via botão **Instalar app** (ou menu do navegador), ativar o modo avião e confirmar abertura offline navegando entre Início, Calendário, Exceções e Configurações.
- **iPhone (Safari):** abrir a URL HTTPS, usar **Compartilhar → Adicionar à Tela de Início**, abrir pelo ícone na tela inicial e testar o modo avião.
- **Atualização controlada:** ao publicar uma versão com novo `CACHE_NAME`, verificar que aparece o banner **Atualização disponível**, que tocar em **Atualizar** recarrega uma única vez e que as exceções cadastradas no `localStorage` permanecem intactas.

## Planos futuros (roadmap)

Ideias registradas para versões posteriores (fora do escopo da v1):

1. **Novos grupos confirmados:** cadastrar as escalas oficiais de **D1–D3** (Masculino) e **HP1, HP2, I1** (Feminino) em `public/data/grupos.json`.
2. **Gestão ampliada de escalas e horários individuais:** evoluir o cadastro de horários e turnos das pessoas conforme as particularidades de cada grupo/equipe.
3. **Demandas e atividades por dia:** permitir registrar tarefas/demandas que a pessoa precisa executar em datas específicas, integradas ao calendário e ao resumo do dia.
4. **Exportação `.ics` (Google Agenda):** gerar arquivo de calendário com as folgas do ciclo para lembretes nativos.
5. **Refino visual e de experiência:** nova rodada dedicada de design e usabilidade após o uso inicial pela equipe.
