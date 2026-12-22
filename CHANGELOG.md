# Changelog — Escala FC

Pequenos ajustes e correções pontuais ficam registrados em **Em preparação** até comporem uma nova versão oficial em `public/js/app.js` (`VERSAO_APP`) e `public/js/views/config.js` (`HISTORICO_VERSOES`).

## [Em preparação]

- Simplificado o campo de busca de grupos para exibir apenas `"Buscar grupo"` e adicionada animação fluida ao alternar entre **Exceção / Período** e **Trocar folga** (destaque deslizante no seletor, entrada suave do formulário e ajuste animado de altura do card).
- Ao tocar em um mês no **Calendário anual**, a tela agora volta automaticamente para o topo ao abrir a visão mensal.
- Reativada a opção **Trocar folga** na aba **Exceções** para trocas pontuais alinhadas com a liderança (as duas datas ficam vinculadas na mesma troca e as próximas semanas continuam seguindo o ciclo normal).

- Adicionada animação entre o ícone de lua e sol no card **Aparência** em **Configurações**, com transição suave de cores ao alternar entre tema escuro, claro e automático.
- Ao trocar de aba, a rolagem das abas anteriores agora volta automaticamente para o topo (ao terminar a transição), evitando reabrir uma aba parada no fim da tela.
- Animação fluida no indicador verde da barra de abas inferior (acompanha o arraste lateral e desliza suavemente ao tocar em outra aba), animação de abertura e fechamento em todos os botões expansíveis (como **Ver ciclo completo** e **Alterar grupo**) e remoção do traço desalinhado acima de **Ver ciclo completo** na tela **Início**.
- Removida a repetição do aviso de aplicativo não oficial no card **Sobre, privacidade e termos** em **Configurações** (mantendo o banner em destaque no topo e o aviso discreto no rodapé).

- Corrigidas regressões da v1.8.0: restaurado o deslize fluido entre abas (removida renderização *lazy* que mostrava abas vazias durante o arraste), restaurada a tela de abertura verde ao voltar após 30 minutos de inatividade e removido o toast ao tocar na logo **Escala FC** (mantendo retorno ao Início e verificação silenciosa de atualização).
- Removidos o botão **Copiar folgas** e o salto rápido no título do Calendário, revertido o card **Exportar para agenda** para o formato direto (30 ou 90 dias com lembrete às 19:00), adicionado o acordeão recolhível **Ver ciclo completo** também na tela **Início** (com destaque na semana atual) e reescritas as novidades da v1.8.0 em linguagem simples para o usuário.
- Corrigido erro `ERR_FAILED` ao abrir o app na v1.8.0: restaurado `"./"` em `PRECACHE_ASSETS` no `sw.js` (no lugar de `"./index.html"`, que a Cloudflare redireciona com HTTP 307 e fazia o navegador bloquear a resposta de navegação) e adicionada normalização defensiva de redirecionamentos + teste de regressão em `tests/pwa.test.js`.

## [1.8.0] - 2026-12-20

- Adicionada animação de deslize (swipe) ao tocar no botão **Hoje** no Calendário, tanto para meses/anos vizinhos quanto ao voltar de períodos mais distantes.
- Adicionada a logo do aplicativo ao lado do nome **Escala FC** no topo: tocar na logo ou no nome leva de volta ao **Início** (ou ao topo da tela) e força a verificação/aplicação imediata de atualizações do app; também adicionada checagem automática de atualização ao retornar para o app em primeiro plano.
- Refinada a tela **Início**: card principal de **Hoje** clicável (com feedback de toque em todas as situações, semântica acessível, etiqueta `Hoje` e ciclo), remoção das badges redundantes (`F`, `Fer`) com chevron de navegação em **Próximos 7 dias**, destaque neutro para o dia atual (verde exclusivo para folgas), datas formatadas naturalmente e cards de KPI equilibrados (com contagem de dias seguidos na próxima folga, tag `Parcial` e nota de período corrigida também para grupos com `vigenteAte`).
- Uniformizado o rótulo **Trabalha** em todo o app (tela Início, legenda do Calendário, modal de detalhes e Exceções).
- Removido o botão de registrar exceção do modal de detalhes do dia (concentrando exceções na aba **Exceções**) e adicionado o atalho **Ver no calendário** ao abrir detalhes pela tela Início, levando direto ao mês da data selecionada.
- Reforçado o aviso de aplicativo independente e não oficial de forma permanente no rodapé de todas as telas (créditos no topo, divisor discreto, aviso abaixo com espaçamento confortável e sem linha divisória desconectada) e em destaque no topo de **Configurações**, além de removidos todos os travessões dos textos da interface.
- Refinado o bloco **Comparar folga em comum** no Calendário: reposicionado abaixo da legenda, substituído o `<select>` nativo pelo seletor visual em grade com busca rápida, auto-fechamento após seleção, persistência no `localStorage`, próxima folga em comum e aviso de `vigenteAte` também na visão anual.
- Adicionados **Copiar folgas** (compartilhamento/cópia das folgas do mês), **salto rápido para mês/ano** ao tocar no título do Calendário e **Ver ciclo completo** em **Configurações → Grupo da escala**.
- Evoluída a exportação `.ics`: períodos de **30 dias**, **90 dias** ou **1 ano**, lembrete configurável na véspera (19:00, 20:00, 21:00 ou sem lembrete), opção de incluir domingos trabalhados, aviso quando limitado por `vigenteAte`, *line folding* RFC 5545 (≤75 octetos UTF-8), `LAST-MODIFIED` e `SEQUENCE`.
- Na aba **Exceções**: agrupamento automático de períodos consecutivos (mesmo tipo e observação), remoção de período inteiro, seção recolhível **Histórico anterior** e preservação de foco ao editar o formulário.
- Performance e PWA: otimização dos ícones PNG (~58% menores, incluindo `icon-64.png` para o topo), `js/tema-init.js` externo para eliminar flash de tema escuro no tema claro sob CSP estrita, cache de timestamps em `motor.js`, renderização *lazy* das abas fora da tela, unificação dos listeners de `visibilitychange`, splash restrita ao carregamento inicial, `Cache-Control: no-cache` em `/sw.js`, deduplicação de `./` e `{ ignoreSearch: true }` no Service Worker e toast de retorno ao tocar na logo.
- Acessibilidade e visual: contraste WCAG AA ajustado (`--texto-fraco` no escuro/claro e `.btn-primario` no claro), `inert` nas abas inativas, animação de abertura do modal, subtítulo natural sem capitalização forçada em `de`, indicador de aba ativa na navegação inferior, correção de `box-shadow` na visão anual e remoção de CSS morto (`.cal-marcadores`/`.cal-badge-*`).
- Organização e correções: módulo compartilhado `public/js/ui.js`, limpeza de `inputArquivo.value` para reimportar backup com mesmo nome, uso de `nome` em vez de `id` na mensagem de troca de grupo, ajuste do texto de privacidade (LGPD), atualização de `NOVIDADE_ATUAL`, sincronização dos READMEs (`v1.8.0` e 49 testes) e teste automatizado de consistência de versão.

## [1.7.0] - 2026-12-18

- Resumo do período diretamente no Calendário (folgas e domingos trabalhados no mês ou no ano), atualizado ao deslizar.
- Comparação de folga em comum: seletor para escolher outro grupo e destacar os dias de folga juntos (com lista de datas no mês, contagem anual, marcador na legenda e detalhe no modal do dia).
- Tela de abertura animada em verde ao iniciar nova sessão (após 30 minutos de inatividade).
- Otimizada a fluidez do deslize no Calendário (cache de posições dos slides e atualização sob demanda).

## [1.6.0] - 2026-12-18

- Adicionada exportação de folgas para a agenda do celular (`.ics`) em **Configurações → Exportar para agenda** (próximos 30 ou 90 dias), com lembrete automático na véspera às 19:00.
- Atualizados metadados (`index.html`, `manifest.webmanifest`, `package.json`) e documentação (`README.md` e `README.en.md`) para refletir os 30 grupos ativos e remover referências antigas a "apenas D4" ou "apenas Prevenção de Perdas".

## [1.5.0] - 2026-12-18

- Adicionados 27 novos grupos em `grupos.json` (total de 30 grupos: `D1–D4`, `HP1`, `HP2`, `I1`, `N1–N7`, `Q1–Q4`, `QE1–QE4`, `S`, `W1–W4`, `X`, `Y` e `Z`).
- Motor atualizado com suporte a ciclos de 1 a 12 semanas e limite opcional `vigenteAte` para grupos com apenas 3 semanas confirmadas (`14/12/2026` a `03/01/2027`).
- Adicionada busca rápida de grupos no seletor e remoção temporária de filtro por setor/categoria (em standby).
- Banner de novidade atualizado para anunciar todos os novos grupos disponíveis.

## [1.4.0] - 2026-12-17

- Adicionadas as escalas dos grupos **D1** (Masculino) e **HP1** (Feminino) em Prevenção de Perdas, vigentes a partir de 14/12/2026.
- Exibida a data de lançamento ao lado de cada versão em **Configurações → Novidades da versão**.

## [1.3.0] - 2026-12-17

- Seleção de setor em 2 etapas no primeiro acesso (Prevenção de Perdas disponível e outros setores em breve), também editável em Configurações.
- Novos tipos em Exceções: **Folga de banco de horas** e **Folga de feriado**; opção **Trocar folga** e seção de horários/turno mantidas em standby fora da interface.
- Legenda do Calendário simplificada apenas com as cores/bordas das caixas e número em amarelo preservado nos domingos de folga.
- Aviso em **Configurações → Instalar aplicativo** quando o app já está instalado, correção do botão instalar ao receber `beforeinstallprompt` em qualquer aba e destaque amarelo no banner inicial de aviso não oficial.

## [1.2.0] - 2026-12-16

- Deslize horizontal interativo (estilo app nativo) nas abas e no Calendário, acompanhando o toque.
- Calendário mais limpo e sem siglas nas células: cores da caixa e do número destacam folgas, domingos, feriados (confirmados, previstos e com folga) e o dia atual.
- Card de feriados exibido acima da legenda e indicação de contagem parcial no Início quando a escala começa no meio do mês.

## [1.1.3] - 2026-12-16

- Tela de Configurações reorganizada e compacta, com rótulos claros em Meus horários e histórico de novidades.
- Termos de uso e Política de privacidade (LGPD) reforçados.

## [1.1.0] - 2026-12-16

- Tema claro, escuro ou automático em Configurações.
- Navegação por deslize lateral (swipe) no Calendário.

## [1.0.8] - 2026-12-16

- Escolha de turno principal (Abertura ou Fechamento) e atalho de Abertura para domingos e feriados (08:45–18:19).
- Seleção de grupos Masculino (D1–D4) e Feminino (HP1, HP2, I1), novo ícone do app e convite de instalação.

## [1.0.0] - 2026-12-16

- Lançamento inicial com escala D4, calendário mensal e anual, feriados, exceções pessoais, troca de folga, backup JSON e funcionamento offline.
