# Changelog — Escala FC

Pequenos ajustes e correções pontuais ficam registrados em **Em preparação** até comporem uma nova versão oficial em `public/js/app.js` (`VERSAO_APP`) e `public/js/views/config.js` (`HISTORICO_VERSOES`).

## [Em preparação]

- Legenda do Calendário simplificada apenas com as cores/bordas das caixas (sem números dentro) e número em amarelo preservado nos domingos de folga.
- Corrigida atualização do botão **Instalar app** em Configurações quando o evento `beforeinstallprompt` chega enquanto o usuário está em outra aba.
- Exibido aviso claro em **Configurações → Instalar aplicativo** quando o app já está instalado no aparelho.
- Destaque em amarelo no banner inicial de aviso não oficial para diferenciá-lo visualmente do banner verde de instalação.
- Exceções atualizadas com os tipos **Folga de banco de horas** e **Folga de feriado**; opção **Trocar folga** mantida em standby fora da interface.
- Seção de horários e escolha de turno mantidas em standby fora da interface (foco nos dias de trabalho e folga por grupo).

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
