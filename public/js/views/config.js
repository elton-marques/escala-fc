import { analisarBackupJSON, exportarBackupJSON } from "../storage.js";
import { gerarCalendarioICS } from "../ics.js";
import {
  NOMES_DIAS_SEMANA_CURTOS,
  compartilharOuCopiar,
  criarEl,
  formatarDataBR,
} from "../ui.js";

/**
 * Resume o padrão repetitivo de folgas do grupo ativo (ex.: Semana 1: Qua, Dom).
 */
export function descreverCicloGrupo(grupo) {
  if (!grupo || !Array.isArray(grupo.escalas) || grupo.escalas.length === 0) {
    return null;
  }
  const escala = grupo.escalas[grupo.escalas.length - 1];
  const semanas = escala.semanas.map((diasFolga, idx) => ({
    numero: idx + 1,
    folgasTexto:
      diasFolga.length > 0
        ? diasFolga.map((d) => NOMES_DIAS_SEMANA_CURTOS[d - 1]).join(", ")
        : "Sem folga",
  }));

  return {
    ehFixa: semanas.length === 1,
    totalSemanas: semanas.length,
    vigenteDesde: escala.vigenteDesde || null,
    vigenteAte: escala.vigenteAte || null,
    semanas,
  };
}

const HISTORICO_VERSOES = Object.freeze([
  {
    versao: "1.8.0",
    data: "20/12/2026",
    itens: [
      "Calendário: salto rápido de mês/ano ao tocar no título, botão Copiar folgas, animação de swipe no botão Hoje e comparação de folga em comum com busca visual, persistência local, próxima folga juntos e aviso de vigenteAte também na visão anual.",
      "Início e navegação: logo clicável no topo (volta ao Início e verifica atualização com toast), card de Hoje clicável com semântica acessível, rótulo Trabalha uniformizado, atalho Ver no calendário no modal e aviso não oficial reforçado no rodapé e em Configurações.",
      "Exceções e Configurações: agrupamento automático de períodos consecutivos com remoção do período inteiro, histórico recolhível, preservação de foco, Ver ciclo completo do grupo e exportação .ics com 30/90/365 dias, domingos trabalhados opcionais, lembrete configurável e padrão RFC 5545.",
      "Performance, acessibilidade e visual: ícones PNG ~58% menores, carregamento do tema sem flash (tema-init.js), cache de timestamps, renderização lazy das abas, contraste WCAG AA ajustado, inert nas abas inativas, animação do modal e Cache-Control no-cache no Service Worker.",
    ],
  },
  {
    versao: "1.7.0",
    data: "18/12/2026",
    itens: [
      "Resumo do mês e do ano diretamente no Calendário (folgas e domingos trabalhados), atualizando ao deslizar entre períodos.",
      "Comparação de folga em comum: escolha outro grupo para destacar os dias em que vocês folgam juntos no mês e no ano.",
      "Tela de abertura animada ao iniciar nova sessão e otimização de fluidez no deslize do Calendário.",
    ],
  },
  {
    versao: "1.6.0",
    data: "18/12/2026",
    itens: [
      "Exportação de folgas para a agenda do celular (.ics) para os próximos 30 ou 90 dias, já com lembrete automático na véspera às 19:00.",
    ],
  },
  {
    versao: "1.5.0",
    data: "18/12/2026",
    itens: [
      "Adicionados 27 novos grupos (total de 30 grupos: D1–D4, HP1, HP2, I1, N1–N7, Q1–Q4, QE1–QE4, S, W1–W4 e X–Z).",
      "Suporte a ciclos de 1, 3, 4 e 6 semanas e limite de vigência para grupos com 3 semanas confirmadas (até 03/01/2027).",
      "Busca rápida de grupo no seletor e remoção temporária de filtro por setor/categoria para facilitar o acesso a todos os grupos.",
    ],
  },
  {
    versao: "1.4.0",
    data: "17/12/2026",
    itens: [
      "Adicionadas as escalas dos grupos D1 (Masculino) e HP1 (Feminino) em Prevenção de Perdas, vigentes a partir de 14/12/2026.",
      "Exibida a data de lançamento ao lado de cada versão neste histórico.",
    ],
  },
  {
    versao: "1.3.0",
    data: "17/12/2026",
    itens: [
      "Seleção de setor em 2 etapas no primeiro acesso (Prevenção de Perdas disponível e outros setores em breve), também editável em Configurações.",
      "Novos tipos em Exceções: Folga de banco de horas e Folga de feriado (Trocar folga e horários mantidos em standby fora da interface).",
      "Legenda do Calendário simplificada só com as cores das caixas, destaque amarelo no aviso inicial e indicador em Configurações quando o app já está instalado.",
    ],
  },
  {
    versao: "1.2.0",
    data: "16/12/2026",
    itens: [
      "Deslize horizontal interativo (estilo app nativo) nas abas e no Calendário, acompanhando o toque.",
      "Calendário mais limpo e sem siglas nas células: cores da caixa e do número destacam folgas, domingos, feriados e o dia atual.",
      "Card de feriados exibido acima da legenda e indicação de contagem parcial no Início quando a escala começa no meio do mês.",
    ],
  },
  {
    versao: "1.1.3",
    data: "16/12/2026",
    itens: [
      "Tela de Configurações reorganizada e compacta, com rótulos claros em Meus horários e histórico de novidades.",
      "Termos de uso e Política de privacidade (LGPD) reforçados.",
    ],
  },
  {
    versao: "1.1.0",
    data: "16/12/2026",
    itens: [
      "Tema claro, escuro ou automático em Configurações.",
      "Navegação por deslize lateral (swipe) no Calendário.",
    ],
  },
  {
    versao: "1.0.8",
    data: "16/12/2026",
    itens: [
      "Escolha de turno principal (Abertura ou Fechamento) e atalho de Abertura para domingos e feriados (08:45–18:19).",
      "Seleção de grupos Masculino (D1–D4) e Feminino (HP1, HP2, I1), novo ícone do app e convite de instalação.",
    ],
  },
  {
    versao: "1.0.0",
    data: "16/12/2026",
    itens: [
      "Lançamento inicial com escala D4, calendário mensal e anual, feriados, exceções pessoais, troca de folga, backup JSON e funcionamento offline.",
    ],
  },
]);

export const HORARIOS_ATIVOS = false;
export const SETORES_ATIVOS = false;
export const CATEGORIAS_ATIVAS = false;

export const TURNOS_PADRAO_SEMANA = Object.freeze([
  {
    id: "abertura",
    nome: "Abertura",
    entrada: "07:45",
    saida: "17:39",
    intervalo: ["11:30", "13:00"],
    disponivel: true,
  },
  {
    id: "intermedio",
    nome: "Intermédio",
    entrada: "09:00",
    saida: "18:54",
    intervalo: ["13:30", "15:00"],
    disponivel: true,
  },
  {
    id: "fechamento",
    nome: "Fechamento",
    entrada: "11:00",
    saida: "20:54",
    intervalo: ["15:00", "16:30"],
    disponivel: true,
  },
]);

export const TURNOS_PADRAO_DOMINGO = Object.freeze([
  {
    id: "abertura",
    nome: "Abertura",
    entrada: "08:45",
    saida: "18:19",
    intervalo: ["12:00", "13:10"],
    disponivel: true,
  },
  {
    id: "fechamento",
    nome: "Fechamento",
    entrada: null,
    saida: null,
    intervalo: null,
    disponivel: false,
  },
]);

/**
 * Retorna os horários iniciais correspondentes ao turno principal ("abertura" ou "fechamento").
 */
export function obterHorariosDoTurno(turnoId) {
  if (turnoId === "fechamento") {
    const sem = TURNOS_PADRAO_SEMANA.find((t) => t.id === "fechamento");
    return {
      padrao: { entrada: sem.entrada, saida: sem.saida, intervalo: [...sem.intervalo] },
      domingoFeriado: null,
    };
  }
  const sem = TURNOS_PADRAO_SEMANA.find((t) => t.id === "abertura");
  const dom = TURNOS_PADRAO_DOMINGO.find((t) => t.id === "abertura");
  return {
    padrao: { entrada: sem.entrada, saida: sem.saida, intervalo: [...sem.intervalo] },
    domingoFeriado: { entrada: dom.entrada, saida: dom.saida, intervalo: [...dom.intervalo] },
  };
}

function criarBlocoHorario(prefixo, titulo, descricao, valorAtual, atalhos = []) {
  const entrada = valorAtual?.entrada || "";
  const saida = valorAtual?.saida || "";
  const intInicio = valorAtual?.intervalo?.[0] || "";
  const intFim = valorAtual?.intervalo?.[1] || "";

  const inputEntrada = criarEl("input", {
    className: "campo-input",
    attrs: { id: `${prefixo}-entrada`, type: "time", value: entrada },
  });
  const inputSaida = criarEl("input", {
    className: "campo-input",
    attrs: { id: `${prefixo}-saida`, type: "time", value: saida },
  });
  const inputIntInicio = criarEl("input", {
    className: "campo-input",
    attrs: { id: `${prefixo}-int-inicio`, type: "time", value: intInicio },
  });
  const inputIntFim = criarEl("input", {
    className: "campo-input",
    attrs: { id: `${prefixo}-int-fim`, type: "time", value: intFim },
  });

  let blocoAtalhos = null;
  if (atalhos.length > 0) {
    blocoAtalhos = criarEl(
      "div",
      {
        className: atalhos.length === 2 ? "turnos-atalhos dois" : "turnos-atalhos",
        attrs: { role: "group", "aria-label": "Turnos padrão" },
      },
      atalhos.map((turno) => {
        const disponivel = turno.disponivel !== false;
        const btn = criarEl(
          "button",
          {
            className: disponivel ? "turno-chip" : "turno-chip em-breve",
            attrs: {
              type: "button",
              disabled: disponivel ? undefined : "",
            },
          },
          [
            criarEl("span", { className: "turno-chip-nome", text: turno.nome }),
            criarEl("span", {
              className: "turno-chip-hora",
              text: disponivel ? `${turno.entrada}–${turno.saida}` : "Em breve",
            }),
          ],
        );
        if (disponivel) {
          btn.addEventListener("click", () => {
            inputEntrada.value = turno.entrada;
            inputSaida.value = turno.saida;
            inputIntInicio.value = turno.intervalo[0];
            inputIntFim.value = turno.intervalo[1];
          });
        }
        return btn;
      }),
    );
  }

  const bloco = criarEl("fieldset", { className: "fieldset-horario" }, [
    criarEl("legend", { className: "fieldset-titulo", text: titulo }),
    criarEl("p", { className: "campo-ajuda", text: descricao }),
    blocoAtalhos,
    criarEl("div", { className: "grade-horarios" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Entrada", attrs: { for: `${prefixo}-entrada` } }),
        inputEntrada,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Saída", attrs: { for: `${prefixo}-saida` } }),
        inputSaida,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Início intervalo", attrs: { for: `${prefixo}-int-inicio` } }),
        inputIntInicio,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Fim intervalo", attrs: { for: `${prefixo}-int-fim` } }),
        inputIntFim,
      ]),
    ]),
  ]);

  function lerValor() {
    const e = inputEntrada.value.trim();
    const s = inputSaida.value.trim();
    const i0 = inputIntInicio.value.trim();
    const i1 = inputIntFim.value.trim();
    if (!e && !s && !i0 && !i1) {
      return null;
    }
    if (!e || !s || !i0 || !i1) {
      throw new Error(`Preencha todos os 4 campos de "${titulo}" ou deixe todos em branco.`);
    }
    return {
      entrada: e,
      saida: s,
      intervalo: [i0, i1],
    };
  }

  return { bloco, lerValor };
}

/**
 * Monta um seletor visual de setores (disponíveis e em breve).
 */
export function criarSeletorSetores({
  gruposConfig,
  setorAtivoId = null,
  onSelecionarSetor,
  onClicarEmBreve,
}) {
  const setores = Array.isArray(gruposConfig?.setores) ? gruposConfig.setores : [];
  const grade = criarEl(
    "div",
    { className: "seletor-turno-grade", attrs: { role: "group", "aria-label": "Setores disponíveis" } },
    setores.map((setor) => {
      const selecionado = setor.disponivel && setor.id === setorAtivoId;
      const classes = ["grupo-opcao"];
      if (selecionado) classes.push("selecionado");
      if (!setor.disponivel) classes.push("em-breve");

      const subTexto = selecionado
        ? "Selecionado"
        : setor.disponivel
          ? "Disponível"
          : "Em breve";

      const btn = criarEl(
        "button",
        {
          className: classes.join(" "),
          attrs: {
            type: "button",
            "aria-pressed": selecionado ? "true" : "false",
            "aria-label": setor.disponivel
              ? `Setor ${setor.nome} (${subTexto})`
              : `${setor.nome} (será cadastrado em breve)`,
          },
        },
        [
          criarEl("span", { className: "grupo-opcao-nome", text: setor.nome }),
          criarEl("span", { className: "grupo-opcao-status", text: subTexto }),
        ],
      );

      btn.addEventListener("click", () => {
        if (setor.disponivel) {
          if (typeof onSelecionarSetor === "function") {
            onSelecionarSetor(setor.id);
          }
        } else if (typeof onClicarEmBreve === "function") {
          onClicarEmBreve(setor);
        }
      });

      return btn;
    }),
  );

  return grade;
}

/**
 * Monta um seletor visual de grupos organizado por categoria (Masculino / Feminino),
 * filtrando pelo setor ativo quando informado.
 */
export function criarSeletorGrupos({
  gruposConfig,
  setorAtivoId = null,
  grupoAtivoId = null,
  onSelecionarGrupo,
  onClicarEmBreve,
}) {
  const pertenceAoSetor = (g) =>
    !SETORES_ATIVOS || !setorAtivoId || !Array.isArray(g.setores) || g.setores.includes(setorAtivoId);

  const todos = [
    ...gruposConfig.grupos.filter(pertenceAoSetor).map((g) => {
      const ultimaEscala = Array.isArray(g.escalas) ? g.escalas[g.escalas.length - 1] : null;
      return {
        id: g.id,
        nome: g.nome,
        categoria: CATEGORIAS_ATIVAS ? g.categoria || "Grupos" : null,
        disponivel: true,
        parcialAte: ultimaEscala && ultimaEscala.vigenteAte ? ultimaEscala.vigenteAte : null,
      };
    }),
    ...(gruposConfig.gruposEmBreve || []).filter(pertenceAoSetor).map((g) => ({
      id: g.id,
      nome: g.nome,
      categoria: CATEGORIAS_ATIVAS ? g.categoria || "Outros" : null,
      disponivel: false,
      parcialAte: null,
    })),
  ];

  const montarGrade = (itens) =>
    criarEl(
      "div",
      { className: "seletor-grupos-grade" },
      itens.map((item) => {
        const selecionado = item.disponivel && item.id === grupoAtivoId;
        const classes = ["grupo-opcao"];
        if (selecionado) classes.push("selecionado");
        if (!item.disponivel) classes.push("em-breve");

        let subTexto = "Em breve";
        if (selecionado) {
          subTexto = "Selecionado";
        } else if (item.disponivel) {
          if (item.parcialAte) {
            const [, mm, dd] = item.parcialAte.split("-");
            subTexto = `Até ${dd}/${mm}`;
          } else {
            subTexto = "Disponível";
          }
        }

        const btn = criarEl(
          "button",
          {
            className: classes.join(" "),
            attrs: {
              type: "button",
              "aria-pressed": selecionado ? "true" : "false",
              "aria-label": item.disponivel
                ? `Grupo ${item.nome} (${subTexto})`
                : `Grupo ${item.nome} (será cadastrado em breve)`,
            },
          },
          [
            criarEl("span", { className: "grupo-opcao-nome", text: item.nome }),
            criarEl("span", { className: "grupo-opcao-status", text: subTexto }),
          ],
        );

        btn.addEventListener("click", () => {
          if (item.disponivel) {
            if (typeof onSelecionarGrupo === "function") {
              onSelecionarGrupo(item.id);
            }
          } else if (typeof onClicarEmBreve === "function") {
            onClicarEmBreve(item);
          }
        });

        return btn;
      }),
    );

  const wrapper = criarEl("div", { className: "seletor-grupos" });

  if (!CATEGORIAS_ATIVAS) {
    const ordenados = [...todos].sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }),
    );
    const areaGrade = criarEl("div");
    areaGrade.append(montarGrade(ordenados));

    if (ordenados.length > 8) {
      const inputBusca = criarEl("input", {
        className: "campo-input",
        attrs: {
          type: "search",
          placeholder: "Buscar grupo (ex.: D4, HP1, N1, QE2)...",
          "aria-label": "Buscar grupo",
        },
      });
      inputBusca.addEventListener("input", () => {
        const termo = inputBusca.value.trim().toLowerCase();
        const filtrados = termo
          ? ordenados.filter((item) => item.nome.toLowerCase().includes(termo))
          : ordenados;
        areaGrade.replaceChildren(
          filtrados.length > 0
            ? montarGrade(filtrados)
            : criarEl("p", {
                className: "texto-suave",
                text: `Nenhum grupo encontrado para "${inputBusca.value.trim()}".`,
              }),
        );
      });
      wrapper.append(inputBusca);
    }

    wrapper.append(areaGrade);
    return wrapper;
  }

  // Agrupa mantendo ordem natural dentro de cada categoria (D1..D4, HP1, HP2, I1)
  const ordemCategorias = [];
  const porCategoria = new Map();
  for (const item of todos) {
    const cat = item.categoria || "Grupos";
    if (!porCategoria.has(cat)) {
      ordemCategorias.push(cat);
      porCategoria.set(cat, []);
    }
    porCategoria.get(cat).push(item);
  }

  for (const categoria of ordemCategorias) {
    const itens = porCategoria.get(categoria).sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }),
    );

    wrapper.append(
      criarEl("div", { className: "seletor-grupos-cat" }, [
        criarEl("h3", { className: "seletor-grupos-cat-titulo", text: categoria }),
        montarGrade(itens),
      ]),
    );
  }

  return wrapper;
}

/**
 * Renderiza a tela de Configurações (grupo, horários personalizados, backup, exclusão, instalação e avisos).
 */
export function renderConfig(container, contexto) {
  const {
    gruposConfig,
    setor = null,
    grupo,
    feriados = {},
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    versaoApp,
    estadoConfig,
    onAtualizarEstadoConfig,
    onTrocarSetor,
    onTrocarGrupo,
    temaAtual = "escuro",
    onAlterarTema,
    onSalvarHorarios,
    onRestaurarHorarios,
    onImportarBackup,
    onApagarDados,
    podeInstalarPWA = false,
    appInstalado = false,
    emModoStandalone = false,
    onInstalarPWA = null,
  } = contexto;

  container.replaceChildren();

  if (estadoConfig.mensagem) {
    container.append(
      criarEl(
        "div",
        {
          className:
            estadoConfig.tipoMensagem === "erro"
              ? "feedback-inline erro"
              : estadoConfig.tipoMensagem === "aviso"
                ? "feedback-inline aviso"
                : "feedback-inline sucesso",
          attrs: { role: "status", "aria-live": "polite" },
        },
        [criarEl("span", { text: estadoConfig.mensagem })],
      ),
    );
  }

  // 1. Setor e/ou grupo selecionados (resumo compacto + seletor recolhível)
  const linhasResumoGrupo = [];
  if (SETORES_ATIVOS) {
    linhasResumoGrupo.push(
      criarEl("div", { className: "resumo-horario-linha" }, [
        criarEl("div", {}, [
          criarEl("span", { className: "resumo-horario-rotulo", text: "Setor atual" }),
          criarEl("span", {
            className: "resumo-horario-valor",
            text: setor ? setor.nome : "Prevenção de Perdas",
          }),
        ]),
      ]),
    );
  }

  linhasResumoGrupo.push(
    criarEl("div", { className: "resumo-horario-linha" }, [
      criarEl("div", {}, [
        criarEl("span", { className: "resumo-horario-rotulo", text: "Grupo atual" }),
        criarEl("span", {
          className: "resumo-horario-valor",
          text: grupo
            ? `${grupo.nome}${CATEGORIAS_ATIVAS && grupo.categoria ? ` (${grupo.categoria})` : ""}`
            : "Nenhum selecionado",
        }),
      ]),
      criarEl("span", { className: "resumo-horario-tag personalizado", text: "Ativo" }),
    ]),
  );

  const resumoGrupo = criarEl("div", { className: "resumo-horarios" }, linhasResumoGrupo);

  const filhosAcordeaoGrupo = [
    criarEl("summary", {
      className: "acordeao-titulo",
      text: SETORES_ATIVOS ? "Alterar setor ou grupo" : "Alterar grupo",
    }),
    criarEl("p", {
      className: "campo-ajuda",
      text: "Ao trocar entre grupos disponíveis, os registros dos outros grupos continuam preservados.",
    }),
  ];

  if (SETORES_ATIVOS) {
    filhosAcordeaoGrupo.push(
      criarEl("h3", { className: "seletor-grupos-cat-titulo bloco-turno-inicial", text: "Setor" }),
      criarSeletorSetores({
        gruposConfig,
        setorAtivoId: setor ? setor.id : null,
        onSelecionarSetor: (novoSetorId) => {
          if (setor && novoSetorId === setor.id) return;
          if (typeof onTrocarSetor === "function") {
            onTrocarSetor(novoSetorId);
          }
        },
        onClicarEmBreve: () => {
          onAtualizarEstadoConfig({
            mensagem:
              "Novos setores serão cadastrados em breve. Por enquanto, apenas Prevenção de Perdas está disponível.",
            tipoMensagem: "aviso",
          });
        },
      }),
      criarEl("h3", { className: "seletor-grupos-cat-titulo bloco-turno-inicial", text: "Grupo" }),
    );
  }

  filhosAcordeaoGrupo.push(
    criarSeletorGrupos({
      gruposConfig,
      setorAtivoId: SETORES_ATIVOS && setor ? setor.id : null,
      grupoAtivoId: grupo ? grupo.id : null,
      onSelecionarGrupo: (novoId) => {
        if (grupo && novoId === grupo.id) return;
        const grupoEncontrado = gruposConfig.grupos.find((g) => g.id === novoId);
        const nomeGrupo = grupoEncontrado ? grupoEncontrado.nome : novoId;
        onTrocarGrupo(novoId);
        onAtualizarEstadoConfig({
          mensagem: `Grupo alterado para ${nomeGrupo}.`,
          tipoMensagem: "sucesso",
        });
      },
      onClicarEmBreve: (item) => {
        const disponiveis = gruposConfig.grupos
          .filter(
            (g) => !SETORES_ATIVOS || !setor || !Array.isArray(g.setores) || g.setores.includes(setor.id),
          )
          .map((g) => g.nome)
          .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
        onAtualizarEstadoConfig({
          mensagem: `O grupo ${item.nome} será cadastrado em breve. Disponíveis no momento: ${disponiveis.join(", ")}.`,
          tipoMensagem: "aviso",
        });
      },
    }),
  );

  const acordeaoGrupo = criarEl("details", { className: "acordeao-legal" }, filhosAcordeaoGrupo);

  // Resumo visual do ciclo completo do grupo
  let acordeaoCiclo = null;
  const infoCiclo = descreverCicloGrupo(grupo);
  if (infoCiclo) {
    const itensCiclo = infoCiclo.semanas.map((sem) =>
      criarEl("li", { className: "ciclo-item" }, [
        criarEl("span", {
          className: "ciclo-semana",
          text: infoCiclo.ehFixa ? "Toda semana" : `Semana ${sem.numero}`,
        }),
        criarEl("span", { className: "ciclo-folgas", text: sem.folgasTexto }),
      ]),
    );
    const notaVigenciaCiclo = infoCiclo.vigenteAte
      ? criarEl("p", {
          className: "campo-ajuda",
          text: `Escala confirmada até ${formatarDataBR(infoCiclo.vigenteAte)}.`,
        })
      : infoCiclo.vigenteDesde
        ? criarEl("p", {
            className: "campo-ajuda",
            text: `Ciclo de ${infoCiclo.totalSemanas} ${infoCiclo.totalSemanas === 1 ? "semana (fixa)" : "semanas"} vigente desde ${formatarDataBR(infoCiclo.vigenteDesde)}.`,
          })
        : null;

    acordeaoCiclo = criarEl("details", { className: "acordeao-legal" }, [
      criarEl("summary", { className: "acordeao-titulo", text: "Ver ciclo completo" }),
      criarEl("ul", { className: "lista-ciclo" }, itensCiclo),
      notaVigenciaCiclo,
    ]);
  }

  const cardGrupo = criarEl("section", { className: "card" }, [
    criarEl("h2", {
      className: "titulo-secao",
      text: SETORES_ATIVOS ? "Setor e grupo" : "Grupo da escala",
    }),
    resumoGrupo,
    acordeaoCiclo,
    acordeaoGrupo,
  ]);

  // 1.5. Aparência (Escuro / Claro / Automático)
  const opcoesTema = [
    { valor: "escuro", rotulo: "Escuro" },
    { valor: "claro", rotulo: "Claro" },
    { valor: "sistema", rotulo: "Automático" },
  ];

  const alternadorTema = criarEl(
    "div",
    {
      className: "cal-alternador alternador-tres",
      attrs: { role: "group", "aria-label": "Tema da interface" },
    },
    opcoesTema.map((op) => {
      const btn = criarEl("button", {
        className: "cal-alternador-btn",
        text: op.rotulo,
        attrs: {
          type: "button",
          "aria-pressed": temaAtual === op.valor ? "true" : "false",
        },
      });
      btn.addEventListener("click", () => {
        if (typeof onAlterarTema === "function") {
          onAlterarTema(op.valor);
        }
      });
      return btn;
    }),
  );

  const cardAparencia = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Aparência" }),
    criarEl("p", {
      className: "texto-suave",
      text: "Escolha o tema escuro, claro ou automático conforme o sistema do celular.",
    }),
    criarEl("div", { className: "acoes-linha" }, [alternadorTema]),
  ]);

  // 2. Personalização de horários (resumo limpo + formulário expansível)
  const escalaBase = grupo.escalas[grupo.escalas.length - 1];
  const horariosAtuais =
    (dadosLocais.horariosPersonalizados && dadosLocais.horariosPersonalizados[grupo.id]) || {};

  const horarioPadraoAtivo = horariosAtuais.padrao || {
    entrada: escalaBase.entrada,
    saida: escalaBase.saida,
    intervalo: escalaBase.intervalo,
  };

  function identificarTurnoSemana(h) {
    if (!h) return `Padrão ${grupo.nome}`;
    const encontrado = TURNOS_PADRAO_SEMANA.find(
      (t) =>
        t.entrada === h.entrada &&
        t.saida === h.saida &&
        t.intervalo[0] === h.intervalo[0] &&
        t.intervalo[1] === h.intervalo[1],
    );
    return encontrado ? encontrado.nome : "Personalizado";
  }

  function identificarTurnoDomingo(h) {
    if (!h) return "Igual à semana";
    const encontrado = TURNOS_PADRAO_DOMINGO.find(
      (t) =>
        t.disponivel &&
        t.entrada === h.entrada &&
        t.saida === h.saida &&
        t.intervalo[0] === h.intervalo[0] &&
        t.intervalo[1] === h.intervalo[1],
    );
    return encontrado ? encontrado.nome : "Personalizado";
  }

  const tagSemana = identificarTurnoSemana(horarioPadraoAtivo);
  const tagDomingo = identificarTurnoDomingo(horariosAtuais.domingoFeriado || null);

  const resumoHorarios = criarEl("div", { className: "resumo-horarios" }, [
    criarEl("div", { className: "resumo-horario-linha" }, [
      criarEl("div", {}, [
        criarEl("span", { className: "resumo-horario-rotulo", text: "Segunda a sábado" }),
        criarEl("span", {
          className: "resumo-horario-valor",
          text: `${horarioPadraoAtivo.entrada} às ${horarioPadraoAtivo.saida} · intervalo ${horarioPadraoAtivo.intervalo[0]}–${horarioPadraoAtivo.intervalo[1]}`,
        }),
      ]),
      criarEl("span", {
        className: "resumo-horario-tag personalizado",
        text: tagSemana,
      }),
    ]),
    criarEl("div", { className: "resumo-horario-linha" }, [
      criarEl("div", {}, [
        criarEl("span", { className: "resumo-horario-rotulo", text: "Domingos e feriados trabalhados" }),
        criarEl("span", {
          className: "resumo-horario-valor",
          text: horariosAtuais.domingoFeriado
            ? `${horariosAtuais.domingoFeriado.entrada} às ${horariosAtuais.domingoFeriado.saida} · intervalo ${horariosAtuais.domingoFeriado.intervalo[0]}–${horariosAtuais.domingoFeriado.intervalo[1]}`
            : "Mesmo horário da semana",
        }),
      ]),
      criarEl("span", {
        className: horariosAtuais.domingoFeriado
          ? "resumo-horario-tag personalizado"
          : "resumo-horario-tag",
        text: tagDomingo,
      }),
    ]),
  ]);

  const blocoPadrao = criarBlocoHorario(
    "cfg-hor-padrao",
    "1. Dias normais (segunda a sábado)",
    `Escolha um turno padrão ou ajuste manualmente. Padrão do grupo ${grupo.nome}: ${escalaBase.entrada}–${escalaBase.saida}.`,
    horariosAtuais.padrao || null,
    TURNOS_PADRAO_SEMANA,
  );

  const blocoEspecial = criarBlocoHorario(
    "cfg-hor-especial",
    "2. Domingos e feriados trabalhados",
    "Escolha um turno confirmado ou preencha manualmente se seu horário for diferente.",
    horariosAtuais.domingoFeriado || null,
    TURNOS_PADRAO_DOMINGO,
  );

  const formHorarios = criarEl("form", { className: "formulario" }, [
    blocoPadrao.bloco,
    blocoEspecial.bloco,
  ]);

  const btnRestaurarHorarios = criarEl("button", {
    className: "btn btn-secundario",
    text: "Restaurar padrão",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnRestaurarHorarios.addEventListener("click", () => {
    onRestaurarHorarios();
  });

  const btnSalvarHorarios = criarEl("button", {
    className: "btn btn-primario",
    text: "Salvar horários",
    attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
  });

  formHorarios.append(
    criarEl("div", { className: "acoes-linha" }, [btnSalvarHorarios, btnRestaurarHorarios]),
  );

  formHorarios.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;
    try {
      const padrao = blocoPadrao.lerValor();
      const domingoFeriado = blocoEspecial.lerValor();
      onSalvarHorarios({ padrao, domingoFeriado });
    } catch (erro) {
      onAtualizarEstadoConfig({
        mensagem: erro instanceof Error ? erro.message : "Horários inválidos.",
        tipoMensagem: "erro",
      });
    }
  });

  const turnoAtualDetectado =
    horarioPadraoAtivo.entrada === "11:00" && horarioPadraoAtivo.saida === "20:54"
      ? "fechamento"
      : horarioPadraoAtivo.entrada === "07:45" && horarioPadraoAtivo.saida === "17:39"
        ? "abertura"
        : null;

  const btnTurnoAbertura = criarEl(
    "button",
    {
      className: turnoAtualDetectado === "abertura" ? "grupo-opcao selecionado" : "grupo-opcao",
      attrs: {
        type: "button",
        "aria-pressed": turnoAtualDetectado === "abertura" ? "true" : "false",
        disabled: dadosBloqueados ? "" : undefined,
      },
    },
    [
      criarEl("span", { className: "grupo-opcao-nome", text: "Abertura" }),
      criarEl("span", { className: "grupo-opcao-status", text: "07:45–17:39 · Dom 08:45–18:19" }),
    ],
  );
  btnTurnoAbertura.addEventListener("click", () => {
    onSalvarHorarios(obterHorariosDoTurno("abertura"));
  });

  const btnTurnoFechamento = criarEl(
    "button",
    {
      className: turnoAtualDetectado === "fechamento" ? "grupo-opcao selecionado" : "grupo-opcao",
      attrs: {
        type: "button",
        "aria-pressed": turnoAtualDetectado === "fechamento" ? "true" : "false",
        disabled: dadosBloqueados ? "" : undefined,
      },
    },
    [
      criarEl("span", { className: "grupo-opcao-nome", text: "Fechamento" }),
      criarEl("span", { className: "grupo-opcao-status", text: "11:00–20:54 · Dom em breve" }),
    ],
  );
  btnTurnoFechamento.addEventListener("click", () => {
    onSalvarHorarios(obterHorariosDoTurno("fechamento"));
  });

  const seletorTurnoRapido = criarEl(
    "div",
    { className: "seletor-turno-grade", attrs: { role: "group", "aria-label": "Turno principal" } },
    [btnTurnoAbertura, btnTurnoFechamento],
  );

  const acordeaoHorarios = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", { className: "acordeao-titulo", text: "Alterar turno ou horários" }),
    criarEl("p", {
      className: "campo-ajuda",
      text: "Escolha seu turno principal (Abertura ou Fechamento) ou ajuste os horários manualmente abaixo.",
    }),
    seletorTurnoRapido,
    formHorarios,
  ]);

  const cardHorarios = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Meus horários" }),
    resumoHorarios,
    acordeaoHorarios,
  ]);

  // 2.5. Exportar folgas para a agenda do celular (.ics)
  const opcoesLembrete = [
    { valor: "19:00", rotulo: "19:00 da véspera (padrão)" },
    { valor: "20:00", rotulo: "20:00 da véspera" },
    { valor: "21:00", rotulo: "21:00 da véspera" },
    { valor: "", rotulo: "Sem lembrete" },
  ];

  const selectLembrete = criarEl(
    "select",
    { className: "campo-input", attrs: { id: "cfg-ics-lembrete", "aria-label": "Horário do lembrete" } },
    opcoesLembrete.map((op) => {
      const opt = criarEl("option", { text: op.rotulo, attrs: { value: op.valor } });
      if (op.valor === (estadoConfig.icsLembrete ?? "19:00")) opt.selected = true;
      return opt;
    }),
  );
  selectLembrete.addEventListener("change", () => {
    estadoConfig.icsLembrete = selectLembrete.value;
  });

  const checkIncluirDomingos = criarEl("input", {
    attrs: { id: "cfg-ics-domingos", type: "checkbox" },
  });
  checkIncluirDomingos.checked = Boolean(estadoConfig.icsIncluirDomingos);
  checkIncluirDomingos.addEventListener("change", () => {
    estadoConfig.icsIncluirDomingos = checkIncluirDomingos.checked;
  });

  const labelDomingos = criarEl("label", { className: "campo-check" }, [
    checkIncluirDomingos,
    criarEl("span", { text: "Incluir domingos trabalhados" }),
  ]);

  function baixarFolgasICS(dias) {
    if (!grupo) return;
    try {
      const excecoesGrupo = (dadosLocais.excecoes && dadosLocais.excecoes[grupo.id]) || {};
      const horaLembrete = selectLembrete.value || null;
      const incluirDomingosTrabalhados = checkIncluirDomingos.checked;
      const resultado = gerarCalendarioICS({
        grupo,
        feriados,
        excecoesGrupo,
        dataInicioISO: dataHojeISO,
        dias,
        incluirDomingosTrabalhados,
        horaLembrete,
      });

      if (resultado.totalEventos === 0) {
        onAtualizarEstadoConfig({
          mensagem: `Nenhum evento encontrado nos próximos ${dias} dias para o grupo ${grupo.nome}.`,
          tipoMensagem: "aviso",
        });
        return;
      }

      const blob = new Blob([resultado.conteudo], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `escala-fc-${grupo.id}-${dias}d.ics`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      const partesResumo = [
        `${resultado.totalFolgas} ${resultado.totalFolgas === 1 ? "folga" : "folgas"}`,
      ];
      if (incluirDomingosTrabalhados) {
        partesResumo.push(
          `${resultado.totalDomingosTrabalhados} ${resultado.totalDomingosTrabalhados === 1 ? "domingo trabalhado" : "domingos trabalhados"}`,
        );
      }
      const lembreteTxt = horaLembrete ? ` com lembrete às ${horaLembrete} da véspera` : "";
      const avisoVigencia =
        resultado.limitadoPorVigencia && resultado.ultimaDataComEscala
          ? ` (limitado até ${formatarDataBR(resultado.ultimaDataComEscala)}, fim da escala confirmada)`
          : "";

      onAtualizarEstadoConfig({
        mensagem: `Exportado: ${partesResumo.join(" e ")}${lembreteTxt}${avisoVigencia}.`,
        tipoMensagem: resultado.limitadoPorVigencia ? "aviso" : "sucesso",
      });
    } catch (erro) {
      onAtualizarEstadoConfig({
        mensagem:
          erro instanceof Error ? erro.message : "Não foi possível exportar as folgas para a agenda.",
        tipoMensagem: "erro",
      });
    }
  }

  const btnExportar30 = criarEl("button", {
    className: "btn btn-secundario",
    text: "30 dias (.ics)",
    attrs: { type: "button" },
  });
  btnExportar30.addEventListener("click", () => baixarFolgasICS(30));

  const btnExportar90 = criarEl("button", {
    className: "btn btn-secundario",
    text: "90 dias (.ics)",
    attrs: { type: "button" },
  });
  btnExportar90.addEventListener("click", () => baixarFolgasICS(90));

  const btnExportar365 = criarEl("button", {
    className: "btn btn-secundario",
    text: "1 ano (.ics)",
    attrs: { type: "button" },
  });
  btnExportar365.addEventListener("click", () => baixarFolgasICS(365));

  const cardAgenda = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Exportar para agenda" }),
    criarEl("p", {
      className: "texto-suave",
      text: "Baixe suas próximas folgas para abrir no Google Agenda ou Calendário do iPhone.",
    }),
    criarEl("div", { className: "ics-opcoes" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Lembrete", attrs: { for: "cfg-ics-lembrete" } }),
        selectLembrete,
      ]),
      labelDomingos,
    ]),
    criarEl("div", { className: "acoes-linha" }, [btnExportar30, btnExportar90, btnExportar365]),
  ]);

  // 3. Backup (Exportar e Importar JSON)
  const btnExportar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Exportar backup (.json)",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnExportar.addEventListener("click", () => {
    try {
      const conteudo = exportarBackupJSON(dadosLocais);
      const blob = new Blob([conteudo], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `escala-fc-backup-${dataHojeISO}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onAtualizarEstadoConfig({
        mensagem: "Backup exportado com sucesso.",
        tipoMensagem: "sucesso",
      });
    } catch (erro) {
      onAtualizarEstadoConfig({
        mensagem: erro instanceof Error ? erro.message : "Não foi possível exportar o backup.",
        tipoMensagem: "erro",
      });
    }
  });

  const inputArquivo = criarEl("input", {
    className: "sr-only",
    attrs: { id: "cfg-importar-arquivo", type: "file", accept: "application/json,.json" },
  });
  inputArquivo.addEventListener("change", async () => {
    const arquivo = inputArquivo.files && inputArquivo.files[0];
    if (!arquivo) return;
    try {
      const texto = await arquivo.text();
      inputArquivo.value = "";
      const gruposIds = gruposConfig.grupos.map((g) => g.id);
      const analise = analisarBackupJSON(texto, gruposIds);
      if (!analise.ok) {
        onAtualizarEstadoConfig({
          backupPendente: null,
          mensagem: `Backup rejeitado: ${analise.erro}`,
          tipoMensagem: "erro",
        });
        return;
      }
      onAtualizarEstadoConfig({
        backupPendente: {
          textoJSON: texto,
          nomeArquivo: arquivo.name,
          previa: analise.previa,
        },
        mensagem: null,
      });
    } catch {
      inputArquivo.value = "";
      onAtualizarEstadoConfig({
        backupPendente: null,
        mensagem: "Não foi possível ler o arquivo selecionado.",
        tipoMensagem: "erro",
      });
    }
  });

  const labelImportar = criarEl(
    "label",
    { className: "btn btn-secundario", attrs: { for: "cfg-importar-arquivo", tabindex: "0" } },
    [criarEl("span", { text: "Importar backup (.json)" })],
  );
  labelImportar.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      inputArquivo.click();
    }
  });

  const filhosBackup = [
    criarEl("h2", { className: "titulo-secao", text: "Backup dos meus dados" }),
    criarEl("p", {
      className: "texto-suave",
      text: HORARIOS_ATIVOS
        ? "Exporte suas exceções e horários personalizados em JSON ou restaure um backup salvo anteriormente."
        : "Exporte suas exceções em JSON ou restaure um backup salvo anteriormente.",
    }),
    criarEl("div", { className: "acoes-linha" }, [btnExportar, labelImportar, inputArquivo]),
  ];

  if (estadoConfig.backupPendente) {
    const { nomeArquivo, previa, textoJSON } = estadoConfig.backupPendente;
    const btnConfirmarImport = criarEl("button", {
      className: "btn btn-primario",
      text: "Confirmar importação",
      attrs: { type: "button" },
    });
    btnConfirmarImport.addEventListener("click", () => {
      onImportarBackup(textoJSON);
    });

    const btnCancelarImport = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar",
      attrs: { type: "button" },
    });
    btnCancelarImport.addEventListener("click", () => {
      onAtualizarEstadoConfig({ backupPendente: null });
    });

    filhosBackup.push(
      criarEl("div", { className: "caixa-confirmacao", attrs: { role: "region", "aria-label": "Prévia do backup" } }, [
        criarEl("p", {
          className: "caixa-confirmacao-texto",
          text: `Prévia do arquivo "${nomeArquivo}": grupo ${previa.grupoId.toUpperCase()}, ${previa.totalExcecoes} exceção(ões) no total (${previa.excecoesNoGrupo} no grupo selecionado)${previa.temHorariosPersonalizados ? ", inclui horários personalizados" : ""}. Importar substituirá os dados locais atuais.`,
        }),
        criarEl("div", { className: "acoes-linha" }, [btnCancelarImport, btnConfirmarImport]),
      ]),
    );
  }

  const cardBackup = criarEl("section", { className: "card" }, filhosBackup);

  // 4. Apagar meus dados
  const filhosApagar = [
    criarEl("h2", { className: "titulo-secao", text: "Apagar meus dados" }),
    criarEl("p", {
      className: "texto-suave",
      text: HORARIOS_ATIVOS
        ? "Remove todas as exceções, trocas de folga e horários personalizados salvos neste navegador."
        : "Remove todas as exceções e preferências salvas neste navegador.",
    }),
  ];

  if (estadoConfig.confirmandoLimpeza) {
    const btnConfirmarLimpeza = criarEl("button", {
      className: "btn btn-perigo",
      text: "Sim, apagar tudo",
      attrs: { type: "button" },
    });
    btnConfirmarLimpeza.addEventListener("click", () => {
      onApagarDados();
    });

    const btnCancelarLimpeza = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar",
      attrs: { type: "button" },
    });
    btnCancelarLimpeza.addEventListener("click", () => {
      onAtualizarEstadoConfig({ confirmandoLimpeza: false });
    });

    filhosApagar.push(
      criarEl("div", { className: "caixa-confirmacao", attrs: { role: "alert" } }, [
        criarEl("p", {
          className: "caixa-confirmacao-texto",
          text: "Esta ação apagará permanentemente suas exceções e personalizações locais neste aparelho. Faça um backup antes se quiser guardar uma cópia.",
        }),
        criarEl("div", { className: "acoes-linha" }, [btnCancelarLimpeza, btnConfirmarLimpeza]),
      ]),
    );
  } else {
    const btnPedirLimpeza = criarEl("button", {
      className: "btn btn-perigo",
      text: "Apagar meus dados",
      attrs: { type: "button" },
    });
    btnPedirLimpeza.addEventListener("click", () => {
      onAtualizarEstadoConfig({ confirmandoLimpeza: true, mensagem: null });
    });
    filhosApagar.push(criarEl("div", { className: "acoes-linha" }, [btnPedirLimpeza]));
  }

  const cardApagar = criarEl("section", { className: "card" }, filhosApagar);

  // 5. Instalar aplicativo
  const filhosInstalar = [
    criarEl("h2", { className: "titulo-secao", text: "Instalar aplicativo" }),
  ];
  if (emModoStandalone) {
    filhosInstalar.push(
      criarEl("p", {
        className: "texto-suave",
        text: "O Escala FC já está instalado neste aparelho e pronto para uso offline.",
      }),
    );
  } else if (podeInstalarPWA && typeof onInstalarPWA === "function") {
    const btnInstalar = criarEl("button", {
      className: "btn btn-primario",
      text: "Instalar app",
      attrs: { type: "button" },
    });
    btnInstalar.addEventListener("click", onInstalarPWA);
    filhosInstalar.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Instale na tela inicial do celular para acesso rápido.",
      }),
      criarEl("div", { className: "acoes-linha" }, [btnInstalar]),
    );
  } else if (appInstalado) {
    filhosInstalar.push(
      criarEl("p", {
        className: "texto-suave",
        text: "O Escala FC já está instalado neste aparelho. Você pode abri-lo direto pela tela inicial.",
      }),
      criarEl("p", {
        className: "texto-suave",
        text: "Caso tenha desinstalado, use o menu do navegador para instalar novamente.",
      }),
    );
  } else {
    filhosInstalar.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Android (Chrome): toque no menu do navegador e escolha \"Instalar app\" ou \"Adicionar à tela inicial\".",
      }),
      criarEl("p", {
        className: "texto-suave",
        text: "iPhone (Safari): toque em Compartilhar e depois em \"Adicionar à Tela de Início\".",
      }),
    );
  }
  const cardInstalar = criarEl("section", { className: "card" }, filhosInstalar);

  // 6. Compartilhar aplicativo
  const btnCompartilhar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Compartilhar link",
    attrs: { type: "button" },
  });
  btnCompartilhar.addEventListener("click", async () => {
    const urlApp = `${window.location.origin}${window.location.pathname}`;
    const resultado = await compartilharOuCopiar({
      title: "Escala FC",
      text: "Consulta independente de escala e folgas.",
      url: urlApp,
    });
    if (resultado.ok) {
      onAtualizarEstadoConfig({
        mensagem:
          resultado.metodo === "clipboard"
            ? "Link copiado para a área de transferência."
            : "Link compartilhado.",
        tipoMensagem: "sucesso",
      });
    } else if (!resultado.cancelado) {
      onAtualizarEstadoConfig({
        mensagem:
          resultado.metodo === "indisponivel"
            ? `Copie o endereço: ${urlApp}`
            : `Não foi possível compartilhar automaticamente. Endereço: ${urlApp}`,
        tipoMensagem: resultado.metodo === "indisponivel" ? "sucesso" : "erro",
      });
    }
  });

  const cardCompartilhar = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Compartilhar" }),
    criarEl("p", {
      className: "texto-suave",
      text: "Envie o endereço do aplicativo para colegas de equipe.",
    }),
    criarEl("div", { className: "acoes-linha" }, [btnCompartilhar]),
  ]);

  // 7. Sobre, Termos de uso, Privacidade (LGPD) e Novidades
  const detalhesTermos = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", { className: "acordeao-titulo", text: "Termos de uso" }),
    criarEl("ul", { className: "lista-legal" }, [
      criarEl("li", {
        text: "Uso gratuito e independente, sem vínculo, patrocínio ou endosso oficial da Ferreira Costa. Eventuais menções à empresa têm caráter meramente informativo e descritivo.",
      }),
      criarEl("li", {
        text: "As informações têm caráter meramente informativo e previsto. Em caso de dúvida ou divergência, vale sempre a escala oficial da empresa e a orientação da liderança.",
      }),
      criarEl("li", {
        text: "O desenvolvedor não se responsabiliza por faltas, atrasos, trocas não autorizadas ou quaisquer prejuízos decorrentes de decisões tomadas com base exclusiva neste aplicativo.",
      }),
      criarEl("li", {
        text: "A ferramenta é fornecida no estado em que se encontra e pode ser alterada, atualizada ou descontinuada a qualquer momento, sem aviso prévio e sem garantia de atualização imediata em mudanças de escala ou convenção coletiva.",
      }),
      criarEl("li", {
        text: "Cabe ao usuário manter backups em JSON caso deseje preservar suas exceções e preferências ao trocar de aparelho ou limpar o navegador.",
      }),
    ]),
  ]);

  const detalhesPrivacidade = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", { className: "acordeao-titulo", text: "Política de privacidade (LGPD)" }),
    criarEl("ul", { className: "lista-legal" }, [
      criarEl("li", {
        text: "O aplicativo não solicita, não coleta e não envia nome, matrícula, telefone ou outros dados pessoais para nenhum servidor, e não utiliza cookies de rastreamento, anúncios ou analytics.",
      }),
      criarEl("li", {
        text: "Suas exceções e preferências ficam salvas apenas no armazenamento local (localStorage) deste navegador, sem sincronização entre aparelhos. Limpar os dados do navegador pode apagar esses registros, e pessoas usando o mesmo perfil do mesmo navegador verão os mesmos dados.",
      }),
      criarEl("li", {
        text: "Evite registrar diagnósticos médicos, CID, documentos ou outros dados pessoais sensíveis no campo de observação, especialmente em aparelhos ou navegadores compartilhados.",
      }),
      criarEl("li", {
        text: "Você tem controle direto sobre seus registros (LGPD, Art. 18): pode consultar, exportar em JSON (portabilidade) ou excluir tudo a qualquer momento em Configurações → Backup dos meus dados e Apagar meus dados.",
      }),
      criarEl("li", {
        text: "A hospedagem estática (Cloudflare) processa apenas metadados técnicos mínimos de rede necessários para entregar os arquivos do aplicativo.",
      }),
      criarEl("li", {
        text: "Responsável pelo aplicativo: Elton Marques. Canal de contato disponível em eltonmarques.com para dúvidas ou solicitações.",
      }),
    ]),
  ]);

  const detalhesNovidades = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", { className: "acordeao-titulo", text: "Novidades da versão" }),
    criarEl(
      "div",
      { className: "lista-changelog" },
      HISTORICO_VERSOES.map((entrada) =>
        criarEl("div", { className: "changelog-item" }, [
          criarEl("div", { className: "changelog-cabecalho" }, [
            criarEl("span", { className: "changelog-versao", text: `v${entrada.versao}` }),
            entrada.data
              ? criarEl("span", { className: "changelog-data", text: entrada.data })
              : null,
          ]),
          criarEl(
            "ul",
            { className: "lista-legal" },
            entrada.itens.map((txt) => criarEl("li", { text: txt })),
          ),
        ]),
      ),
    ),
  ]);

  const cardAvisos = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Sobre, privacidade e termos" }),
    criarEl("p", {
      className: "texto-suave",
      text: "Aplicativo independente e não oficial. Em caso de dúvida, confirme sempre na escala oficial da empresa.",
    }),
    detalhesTermos,
    detalhesPrivacidade,
    detalhesNovidades,
    criarEl("div", { className: "bloco-creditos" }, [
      criarEl("p", {
        className: "campo-ajuda",
        text: `Versão ${versaoApp}`,
      }),
    ]),
  ]);

  const cardAvisoNaoOficial = criarEl(
    "section",
    {
      className: "card card-aviso-nao-oficial",
      attrs: { "aria-label": "Aviso de aplicativo não oficial" },
    },
    [
      criarEl("p", {
        className: "aviso-nao-oficial-titulo",
        text: "Aplicativo independente e não oficial",
      }),
      criarEl("p", {
        className: "aviso-nao-oficial-texto",
        text: "Este app não possui vínculo oficial com a empresa. As datas exibidas são uma previsão para consulta pessoal. Em caso de dúvida, confirme sempre na escala oficial.",
      }),
    ],
  );

  const cards = [cardAvisoNaoOficial, cardGrupo];
  if (HORARIOS_ATIVOS) {
    cards.push(cardHorarios);
  }
  cards.push(
    cardAparencia,
    cardAgenda,
    cardInstalar,
    cardCompartilhar,
    cardBackup,
    cardApagar,
    cardAvisos,
  );
  container.append(...cards);
}
