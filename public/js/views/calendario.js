import {
  diasNoMes,
  formatarDataISO,
  obterDiaSemanaISO,
  resolverDia,
} from "../motor.js";
import { HORARIOS_ATIVOS } from "./config.js";

export const NOMES_MESES = Object.freeze([
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
]);

export const NOMES_MESES_CURTOS = Object.freeze([
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
]);

export const NOMES_DIAS_SEMANA_CURTOS = Object.freeze([
  "Seg",
  "Ter",
  "Qua",
  "Qui",
  "Sex",
  "Sáb",
  "Dom",
]);

export const NOMES_DIAS_SEMANA = Object.freeze([
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
  "domingo",
]);

const ROTULOS_SITUACAO = Object.freeze({
  trabalho: "Trabalho",
  folga: "Folga",
  ferias: "Férias",
  afastamento: "Afastamento",
  sem_escala: "Sem escala cadastrada",
});

const ROTULOS_EXCECAO = Object.freeze({
  folga_banco_horas: "Folga de banco de horas",
  folga_feriado: "Folga de feriado",
  folga_extra: "Folga extra",
  trabalho_extra: "Trabalho extra",
  ferias: "Férias",
  afastamento: "Afastamento",
});

/**
 * Formata AAAA-MM-DD para DD/MM/AAAA.
 */
export function formatarDataBR(dataISO) {
  const [ano, mes, dia] = dataISO.split("-");
  return `${dia}/${mes}/${ano}`;
}

/**
 * Formata AAAA-MM-DD por extenso em português (ex.: "sexta-feira, 25 de dezembro de 2026").
 */
export function formatarDataExtenso(dataISO) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const diaSemana = NOMES_DIAS_SEMANA[obterDiaSemanaISO(dataISO) - 1];
  return `${diaSemana}, ${dia} de ${NOMES_MESES[mes - 1].toLowerCase()} de ${ano}`;
}

/**
 * Descreve a aparência visual, marcadores e rótulo acessível de um dia resolvido.
 * Função pura (sem DOM), usada pela interface e pelos testes.
 */
export function descreverVisualDia(infoDia, dataHojeISO) {
  const ehHoje = infoDia.data === dataHojeISO;
  const marcadores = [];

  let classeSituacao = `situacao-${infoDia.situacao}`;
  if (infoDia.domingoTrabalhado) {
    classeSituacao = "situacao-domingo-trabalhado";
  }

  if (infoDia.situacao === "folga") {
    marcadores.push({
      codigo: "F",
      classe: "cal-badge-f",
      descricao: "Folga",
    });
  } else if (infoDia.situacao === "ferias") {
    marcadores.push({
      codigo: "Fé",
      classe: "cal-badge-ferias",
      descricao: "Férias",
    });
  } else if (infoDia.situacao === "afastamento") {
    marcadores.push({
      codigo: "Af",
      classe: "cal-badge-afastamento",
      descricao: "Afastamento",
    });
  }

  if (infoDia.domingoTrabalhado) {
    marcadores.push({
      codigo: "D",
      classe: "cal-badge-d",
      descricao: "Domingo trabalhado",
    });
  }

  if (infoDia.feriadoTrabalhado) {
    marcadores.push({
      codigo: "T",
      classe: infoDia.feriadoTrabalhadoPrevisto ? "cal-badge-t-previsto" : "cal-badge-t",
      descricao: infoDia.feriadoTrabalhadoPrevisto
        ? "Feriado trabalhado (previsto)"
        : "Feriado trabalhado",
    });
  } else if (infoDia.feriado) {
    marcadores.push({
      codigo: "Fer",
      classe: infoDia.feriado.previsto ? "cal-badge-feriado-info previsto" : "cal-badge-feriado-info",
      descricao: `${infoDia.feriado.nome} — ${infoDia.rotuloFeriado}`,
    });
  }

  const situacaoTexto = infoDia.domingoTrabalhado
    ? "Domingo trabalhado"
    : ROTULOS_SITUACAO[infoDia.situacao] || infoDia.situacao;

  const partesAria = [
    formatarDataExtenso(infoDia.data),
    situacaoTexto,
  ];
  if (ehHoje) partesAria.push("Hoje");
  if (infoDia.feriado) {
    partesAria.push(`${infoDia.rotuloFeriado}: ${infoDia.feriado.nome}`);
  }
  if (infoDia.excecao) {
    partesAria.push(`Exceção pessoal: ${ROTULOS_EXCECAO[infoDia.excecao.tipo] || infoDia.excecao.tipo}`);
  }

  return {
    ehHoje,
    classeSituacao,
    comFeriado: Boolean(infoDia.feriado),
    comBordaFeriado: infoDia.feriadoTrabalhado,
    comBordaFeriadoPrevisto: Boolean(infoDia.feriado && infoDia.feriado.previsto),
    comExcecao: Boolean(infoDia.excecao),
    marcadores,
    situacaoTexto,
    ariaLabel: partesAria.join(". "),
  };
}

/**
 * Monta os dados da grade mensal (semana começando na segunda-feira).
 * Retorna células de preenchimento (null) + células de cada dia do mês.
 */
export function construirGradeMensal(
  ano,
  mes,
  grupo,
  feriados,
  excecoesGrupo,
  dataHojeISO,
  horariosPersonalizados = null,
) {
  const totalDias = diasNoMes(ano, mes);
  const primeiroDiaISO = formatarDataISO(ano, mes, 1);
  const deslocamentoInicial = obterDiaSemanaISO(primeiroDiaISO) - 1; // 0 = seg .. 6 = dom

  const celulas = [];
  for (let i = 0; i < deslocamentoInicial; i += 1) {
    celulas.push(null);
  }

  const feriadosDoMes = [];

  for (let dia = 1; dia <= totalDias; dia += 1) {
    const dataISO = formatarDataISO(ano, mes, dia);
    const info = resolverDia(dataISO, grupo, feriados, excecoesGrupo, horariosPersonalizados);
    const visual = descreverVisualDia(info, dataHojeISO);

    celulas.push({
      dia,
      info,
      visual,
    });

    if (info.feriado) {
      feriadosDoMes.push(info);
    }
  }

  return {
    ano,
    mes,
    titulo: `${NOMES_MESES[mes - 1]} de ${ano}`,
    celulas,
    feriadosDoMes,
  };
}

/**
 * Monta os 12 meses de um ano para a visão anual.
 */
export function construirGradeAnual(ano, grupo, feriados, excecoesGrupo, dataHojeISO) {
  const meses = [];
  for (let mes = 1; mes <= 12; mes += 1) {
    const gradeMes = construirGradeMensal(ano, mes, grupo, feriados, excecoesGrupo, dataHojeISO);
    let totalFolgas = 0;
    let totalDomingosTrabalhados = 0;

    for (const celula of gradeMes.celulas) {
      if (!celula) continue;
      if (celula.info.situacao === "folga") totalFolgas += 1;
      if (celula.info.domingoTrabalhado) totalDomingosTrabalhados += 1;
    }

    meses.push({
      ano,
      mes,
      nome: NOMES_MESES[mes - 1],
      nomeCurto: NOMES_MESES_CURTOS[mes - 1],
      totalFolgas,
      totalDomingosTrabalhados,
      celulas: gradeMes.celulas,
    });
  }

  return { ano, meses };
}

function criarEl(tag, opcoes = {}, filhos = []) {
  const el = document.createElement(tag);
  if (opcoes.className) el.className = opcoes.className;
  if (opcoes.text !== undefined) el.textContent = opcoes.text;
  if (opcoes.attrs) {
    for (const [chave, valor] of Object.entries(opcoes.attrs)) {
      if (valor !== undefined && valor !== null) {
        el.setAttribute(chave, String(valor));
      }
    }
  }
  for (const filho of filhos) {
    if (filho !== null && filho !== undefined) {
      el.append(filho);
    }
  }
  return el;
}

function criarLegenda() {
  const itens = [
    { classe: "folga", simbolo: "", rotulo: "Folga" },
    { classe: "", simbolo: "", rotulo: "Trabalho" },
    { classe: "domingo", simbolo: "", rotulo: "Domingo trabalhado" },
    { classe: "feriado-trab", simbolo: "", rotulo: "Feriado trabalhado" },
    { classe: "feriado-info", simbolo: "", rotulo: "Feriado (previsto)" },
    { classe: "excecao", simbolo: "", rotulo: "Exceção pessoal" },
    { classe: "hoje", simbolo: "", rotulo: "Hoje" },
    { classe: "sem-escala", simbolo: "", rotulo: "Sem escala" },
  ];

  const lista = criarEl(
    "ul",
    { className: "legenda-lista" },
    itens.map((item) =>
      criarEl("li", { className: "legenda-item" }, [
        criarEl("span", {
          className: `legenda-amostra ${item.classe}`.trim(),
          text: item.simbolo,
          attrs: { "aria-hidden": "true" },
        }),
        criarEl("span", { text: item.rotulo }),
      ]),
    ),
  );

  return criarEl("section", { className: "card", attrs: { "aria-label": "Legenda do calendário" } }, [
    criarEl("h2", { className: "titulo-secao", text: "Legenda" }),
    lista,
  ]);
}

export function abrirModalDetalhes(dialogo, info, grupo, onAbrirExcecao) {
  dialogo.replaceChildren();

  const situacaoPrincipal = info.domingoTrabalhado
    ? "Domingo trabalhado"
    : ROTULOS_SITUACAO[info.situacao] || info.situacao;

  const blocos = [];

  // Bloco de situação final
  const notasSituacao = [];
  if (info.semanaCiclo !== null) {
    if (info.escalaVigente && info.escalaVigente.semanas.length === 1) {
      notasSituacao.push(`Grupo ${grupo.nome} · Folga fixa`);
    } else if (info.escalaVigente && info.escalaVigente.vigenteAte) {
      notasSituacao.push(
        `Grupo ${grupo.nome} · Confirmada até ${formatarDataBR(info.escalaVigente.vigenteAte)}`,
      );
    } else {
      notasSituacao.push(`Grupo ${grupo.nome} · Semana ${info.semanaCiclo} do ciclo`);
    }
  } else if (info.situacao === "sem_escala") {
    notasSituacao.push("Sem escala cadastrada para esta data.");
  }

  if (info.origem === "feriado_loja_fechada") {
    notasSituacao.push("Transformado em folga por feriado confirmado de loja fechada.");
  } else if (info.origem === "excecao" && info.situacaoBase !== info.situacao) {
    const rotuloBase = ROTULOS_SITUACAO[info.situacaoBase] || info.situacaoBase;
    notasSituacao.push(`Escala-base prevista: ${rotuloBase}.`);
  }

  blocos.push(
    criarEl("div", { className: "detalhes-bloco" }, [
      criarEl("span", { className: "detalhes-rotulo", text: "Situação" }),
      criarEl("span", { className: "detalhes-valor", text: situacaoPrincipal }),
      ...notasSituacao.map((nota) => criarEl("p", { className: "detalhes-nota", text: nota })),
    ]),
  );

  // Horário (se ativo e se for dia de trabalho com escala vigente ou horário personalizado)
  if (HORARIOS_ATIVOS && info.horario) {
    const rotuloHorario =
      info.origemHorario === "personalizado_domingo_feriado"
        ? "Horário personalizado (domingos e feriados)"
        : info.origemHorario === "personalizado_padrao"
          ? "Horário personalizado"
          : "Horário previsto";

    blocos.push(
      criarEl("div", { className: "detalhes-bloco" }, [
        criarEl("span", { className: "detalhes-rotulo", text: rotuloHorario }),
        criarEl("span", {
          className: "detalhes-valor",
          text: `${info.horario.entrada} às ${info.horario.saida}`,
        }),
        criarEl("p", {
          className: "detalhes-nota",
          text: `Intervalo: ${info.horario.intervalo[0]} às ${info.horario.intervalo[1]}`,
        }),
      ]),
    );
  }

  // Feriado
  if (info.feriado) {
    const notasFeriado = [];
    if (info.feriado.previsto) {
      if (info.feriado.status === "loja_fechada") {
        notasFeriado.push(
          "Feriado previsto (não altera a escala-base enquanto não houver confirmação oficial).",
        );
      } else if (info.situacao === "folga") {
        notasFeriado.push(
          "Feriado previsto com loja aberta. Sua escala indica folga nesta data.",
        );
      } else {
        notasFeriado.push("Feriado previsto sujeito à confirmação na convenção coletiva.");
      }
    } else if (info.feriado.status === "loja_fechada") {
      notasFeriado.push("Feriado confirmado com loja fechada.");
    } else if (info.situacao === "folga") {
      notasFeriado.push("Feriado confirmado com loja aberta. Sua escala indica folga nesta data.");
    } else {
      notasFeriado.push("Feriado confirmado com funcionamento da loja.");
    }

    blocos.push(
      criarEl("div", { className: "detalhes-bloco" }, [
        criarEl("span", { className: "detalhes-rotulo", text: "Feriado" }),
        criarEl("span", {
          className: "detalhes-valor",
          text: `${info.feriado.nome} — ${info.rotuloFeriado}`,
        }),
        ...notasFeriado.map((nota) => criarEl("p", { className: "detalhes-nota", text: nota })),
      ]),
    );
  }

  // Alerta de conflito (trabalho_extra em data de loja fechada)
  if (info.conflitoExcecaoLojaFechada) {
    blocos.push(
      criarEl("div", { className: "detalhes-bloco alerta", attrs: { role: "alert" } }, [
        criarEl("span", { className: "detalhes-rotulo", text: "Atenção" }),
        criarEl("p", {
          className: "detalhes-nota",
          text: "Há trabalho extra registrado em uma data marcada como loja fechada. O registro pessoal não confirma funcionamento da loja.",
        }),
      ]),
    );
  }

  // Exceção pessoal
  if (info.excecao) {
    const itensExc = [
      criarEl("span", { className: "detalhes-rotulo", text: "Exceção pessoal" }),
      criarEl("span", {
        className: "detalhes-valor",
        text: ROTULOS_EXCECAO[info.excecao.tipo] || info.excecao.tipo,
      }),
    ];
    if (info.excecao.trocaId) {
      itensExc.push(
        criarEl("p", { className: "detalhes-nota", text: "Vinculada a uma troca de folga." }),
      );
    }
    if (info.excecao.obs) {
      itensExc.push(
        criarEl("p", { className: "detalhes-nota", text: `Observação: ${info.excecao.obs}` }),
      );
    }
    blocos.push(criarEl("div", { className: "detalhes-bloco" }, itensExc));
  }

  const btnFecharTopo = criarEl("button", {
    className: "btn btn-secundario btn-compacto",
    text: "Fechar",
    attrs: { type: "button", "aria-label": "Fechar detalhes do dia" },
  });
  btnFecharTopo.addEventListener("click", () => dialogo.close());

  const btnExcecao = criarEl("button", {
    className: "btn btn-primario",
    text: info.excecao ? "Editar exceção" : "Registrar exceção",
    attrs: { type: "button" },
  });
  btnExcecao.addEventListener("click", () => {
    dialogo.close();
    if (typeof onAbrirExcecao === "function") {
      onAbrirExcecao(info.data);
    }
  });

  const corpo = criarEl("div", { className: "modal-corpo" }, [
    criarEl("div", { className: "modal-cabecalho" }, [
      criarEl("div", {}, [
        criarEl("h2", {
          className: "modal-titulo",
          text: formatarDataBR(info.data),
          attrs: { id: "modal-detalhes-titulo" },
        }),
        criarEl("p", {
          className: "modal-subtitulo",
          text: formatarDataExtenso(info.data),
        }),
      ]),
      btnFecharTopo,
    ]),
    criarEl("div", { className: "detalhes-lista" }, blocos),
    criarEl("div", { className: "modal-rodape" }, [btnExcecao]),
  ]);

  dialogo.append(corpo);

  if (typeof dialogo.showModal === "function") {
    dialogo.showModal();
  } else {
    dialogo.setAttribute("open", "");
  }
}

/**
 * Renderiza a tela de Calendário (visão mensal e anual).
 */
export function renderCalendario(container, contexto) {
  const {
    estadoCalendario,
    grupo,
    feriados,
    excecoesGrupo,
    horariosPersonalizados = null,
    dataHojeISO,
    dialogoDetalhes,
    onAtualizarEstado,
    onAbrirExcecao,
  } = contexto;

  container.replaceChildren();

  const [anoHoje, mesHoje] = dataHojeISO.split("-").map(Number);

  // Barra de alternância Mensal / Anual e navegação
  const btnMensal = criarEl("button", {
    className: "cal-alternador-btn",
    text: "Mensal",
    attrs: {
      type: "button",
      "aria-pressed": estadoCalendario.modo === "mensal" ? "true" : "false",
    },
  });
  btnMensal.addEventListener("click", () => {
    onAtualizarEstado({ modo: "mensal", direcaoAnimacao: null });
  });

  const btnAnual = criarEl("button", {
    className: "cal-alternador-btn",
    text: "Anual",
    attrs: {
      type: "button",
      "aria-pressed": estadoCalendario.modo === "anual" ? "true" : "false",
    },
  });
  btnAnual.addEventListener("click", () => {
    onAtualizarEstado({ modo: "anual", direcaoAnimacao: null });
  });

  const btnHoje = criarEl("button", {
    className: "btn btn-secundario btn-compacto",
    text: "Hoje",
    attrs: { type: "button" },
  });
  btnHoje.addEventListener("click", () => {
    onAtualizarEstado({ ano: anoHoje, mes: mesHoje, direcaoAnimacao: null });
  });

  function deslocarMes(ano, mes, delta) {
    let novoMes = mes + delta;
    let novoAno = ano;
    if (novoMes < 1) {
      novoMes = 12;
      novoAno -= 1;
    } else if (novoMes > 12) {
      novoMes = 1;
      novoAno += 1;
    }
    return { ano: novoAno, mes: novoMes };
  }

  function prefereMovimentoReduzido() {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function montarSlideMensal(ano, mes) {
    const slide = criarEl("div", { className: "cal-slide" });
    const grade = construirGradeMensal(
      ano,
      mes,
      grupo,
      feriados,
      excecoesGrupo,
      dataHojeISO,
      horariosPersonalizados,
    );

    const cabecalhoSemana = criarEl(
      "div",
      { className: "cal-cabecalho-semana", attrs: { "aria-hidden": "true" } },
      NOMES_DIAS_SEMANA_CURTOS.map((dia, idx) =>
        criarEl("div", {
          className: idx === 6 ? "cal-dia-semana domingo" : "cal-dia-semana",
          text: dia,
        }),
      ),
    );

    const gradeEl = criarEl("div", {
      className: "cal-grade-mes",
      attrs: { role: "grid", "aria-label": grade.titulo },
    });

    for (const celula of grade.celulas) {
      if (!celula) {
        gradeEl.append(
          criarEl("div", { className: "cal-celula-vazia", attrs: { "aria-hidden": "true" } }),
        );
        continue;
      }

      const { dia, info, visual } = celula;
      const classes = ["cal-celula", visual.classeSituacao];
      if (info.diaSemana === 7) classes.push("eh-domingo");
      if (visual.comFeriado) classes.push("com-feriado");
      if (visual.comBordaFeriado) {
        classes.push(visual.comBordaFeriadoPrevisto ? "com-borda-feriado-previsto" : "com-borda-feriado");
      } else if (visual.comBordaFeriadoPrevisto) {
        classes.push("com-borda-feriado-previsto");
      }
      if (visual.comExcecao) classes.push("com-excecao");
      if (visual.ehHoje) classes.push("eh-hoje");

      const filhosBtn = [
        criarEl("span", { className: "cal-numero", text: String(dia) }),
      ];

      if (visual.comExcecao) {
        filhosBtn.push(
          criarEl("span", { className: "cal-ponto-excecao", attrs: { "aria-hidden": "true" } }),
        );
      }

      const btnDia = criarEl(
        "button",
        {
          className: classes.join(" "),
          attrs: {
            type: "button",
            "aria-label": visual.ariaLabel,
            "aria-current": visual.ehHoje ? "date" : undefined,
          },
        },
        filhosBtn,
      );

      btnDia.addEventListener("click", () => {
        abrirModalDetalhes(dialogoDetalhes, info, grupo, onAbrirExcecao);
      });

      gradeEl.append(btnDia);
    }

    slide.append(cabecalhoSemana, gradeEl);
    return { slide, grade };
  }

  function montarSlideAnual(ano) {
    const slide = criarEl("div", { className: "cal-slide" });
    const gradeAnual = construirGradeAnual(ano, grupo, feriados, excecoesGrupo, dataHojeISO);
    const gradeAnualEl = criarEl("div", { className: "cal-grade-anual" });

    for (const mesObj of gradeAnual.meses) {
      const ehMesAtual = mesObj.ano === anoHoje && mesObj.mes === mesHoje;
      const miniGrade = criarEl("div", {
        className: "mini-mes-grade",
        attrs: { "aria-hidden": "true" },
      });

      for (const celula of mesObj.celulas) {
        if (!celula) {
          miniGrade.append(criarEl("span", { className: "mini-dia vazio" }));
          continue;
        }
        const classes = ["mini-dia", celula.visual.classeSituacao];
        if (celula.visual.comBordaFeriado) classes.push("com-borda-feriado");
        if (celula.visual.ehHoje) classes.push("eh-hoje");

        miniGrade.append(
          criarEl("span", {
            className: classes.join(" "),
            text: String(celula.dia),
          }),
        );
      }

      const resumoTexto = `${mesObj.totalFolgas}F · ${mesObj.totalDomingosTrabalhados}D`;
      const btnMes = criarEl(
        "button",
        {
          className: ehMesAtual ? "mini-mes-btn mes-atual" : "mini-mes-btn",
          attrs: {
            type: "button",
            "aria-label": `Abrir ${mesObj.nome} de ${mesObj.ano}. ${mesObj.totalFolgas} folgas e ${mesObj.totalDomingosTrabalhados} domingos trabalhados.`,
          },
        },
        [
          criarEl("div", { className: "mini-mes-cabecalho" }, [
            criarEl("span", { className: "mini-mes-nome", text: mesObj.nome }),
            criarEl("span", { className: "mini-mes-resumo", text: resumoTexto }),
          ]),
          miniGrade,
        ],
      );

      btnMes.addEventListener("click", () => {
        onAtualizarEstado({ modo: "mensal", ano: mesObj.ano, mes: mesObj.mes });
      });

      gradeAnualEl.append(btnMes);
    }

    slide.append(gradeAnualEl);
    return slide;
  }

  const periodoAnterior =
    estadoCalendario.modo === "mensal"
      ? deslocarMes(estadoCalendario.ano, estadoCalendario.mes, -1)
      : { ano: estadoCalendario.ano - 1, mes: estadoCalendario.mes };

  const periodoAtual = { ano: estadoCalendario.ano, mes: estadoCalendario.mes };

  const periodoProximo =
    estadoCalendario.modo === "mensal"
      ? deslocarMes(estadoCalendario.ano, estadoCalendario.mes, 1)
      : { ano: estadoCalendario.ano + 1, mes: estadoCalendario.mes };

  const periodos = [periodoAnterior, periodoAtual, periodoProximo];

  function tituloDoPeriodo(p) {
    return estadoCalendario.modo === "mensal"
      ? `${NOMES_MESES[p.mes - 1]} de ${p.ano}`
      : String(p.ano);
  }

  const btnAnterior = criarEl("button", {
    className: "btn btn-secundario",
    text: "‹",
    attrs: {
      type: "button",
      "aria-label": estadoCalendario.modo === "mensal" ? "Mês anterior" : "Ano anterior",
    },
  });

  const btnProximo = criarEl("button", {
    className: "btn btn-secundario",
    text: "›",
    attrs: {
      type: "button",
      "aria-label": estadoCalendario.modo === "mensal" ? "Próximo mês" : "Próximo ano",
    },
  });

  const elTituloPeriodo = criarEl("h2", {
    className: "cal-titulo-periodo",
    text: tituloDoPeriodo(periodoAtual),
  });

  const cardCalendario = criarEl("section", {
    className: "card cal-controles",
    attrs: { "aria-label": "Calendário da escala" },
  });

  cardCalendario.append(
    criarEl("div", { className: "cal-barra-topo" }, [
      criarEl("div", { className: "cal-alternador", attrs: { role: "group", "aria-label": "Modo de visualização" } }, [
        btnMensal,
        btnAnual,
      ]),
      btnHoje,
    ]),
    criarEl("div", { className: "cal-navegacao" }, [
      btnAnterior,
      elTituloPeriodo,
      btnProximo,
    ]),
  );

  // Carrossel nativo com 3 slides: [anterior | atual | próximo]
  const calTrilho = criarEl("div", {
    className: "cal-trilho",
    attrs: { "aria-live": "polite" },
  });

  const gradesMensais = [];

  for (const p of periodos) {
    if (estadoCalendario.modo === "mensal") {
      const { slide, grade } = montarSlideMensal(p.ano, p.mes);
      gradesMensais.push(grade);
      calTrilho.append(slide);
    } else {
      calTrilho.append(montarSlideAnual(p.ano));
    }
  }

  const cardFeriados = criarEl("section", {
    className: "card",
    attrs: { "aria-label": "Feriados do mês" },
  });

  function atualizarCardFeriados(idx) {
    if (estadoCalendario.modo !== "mensal") {
      cardFeriados.hidden = true;
      return;
    }
    const grade = gradesMensais[idx];
    if (!grade || grade.feriadosDoMes.length === 0) {
      cardFeriados.hidden = true;
      cardFeriados.replaceChildren();
      return;
    }
    cardFeriados.hidden = false;
    const titulo = criarEl("h2", {
      className: "titulo-secao",
      text: `Feriados de ${NOMES_MESES[grade.mes - 1]}`,
    });
    const lista = criarEl(
      "ul",
      { className: "lista-feriados-mes lista-feriados-card", attrs: { "aria-label": "Feriados deste mês" } },
      grade.feriadosDoMes.map((info) => {
        const [, , diaStr] = info.data.split("-");
        return criarEl("li", { className: "item-feriado-mes" }, [
          criarEl("span", {}, [
            criarEl("span", {
              className: "item-feriado-data",
              text: `${diaStr}/${String(grade.mes).padStart(2, "0")}`,
            }),
            criarEl("span", { text: info.feriado.nome }),
          ]),
          criarEl("span", { className: "item-feriado-status", text: info.rotuloFeriado }),
        ]);
      }),
    );
    cardFeriados.replaceChildren(titulo, lista);
  }

  atualizarCardFeriados(1);

  cardCalendario.append(calTrilho);
  container.append(cardCalendario, cardFeriados, criarLegenda());

  let pronto = false;
  let jaConfirmouTroca = false;
  let timerAssentar = null;
  let ultimoIdxExibido = 1;
  let larguraCache = 0;
  let posicoesSlides = [0, 0, 0];
  const slides = Array.from(calTrilho.children);

  function atualizarMedidasSlides() {
    larguraCache = calTrilho.clientWidth;
    posicoesSlides = slides.map((slide, indice) =>
      slide && slide.offsetLeft > 0 ? slide.offsetLeft : indice * larguraCache,
    );
  }

  function obterPosicaoSlide(indice) {
    if (larguraCache === 0) {
      atualizarMedidasSlides();
    }
    return posicoesSlides[indice] || 0;
  }

  function obterIndiceMaisProximo() {
    const atual = calTrilho.scrollLeft;
    let melhorIdx = 1;
    let menorDist = Infinity;
    for (let i = 0; i < posicoesSlides.length; i += 1) {
      const dist = Math.abs(atual - posicoesSlides[i]);
      if (dist < menorDist) {
        menorDist = dist;
        melhorIdx = i;
      }
    }
    return melhorIdx;
  }

  function centralizarNoAtual() {
    atualizarMedidasSlides();
    const pos = obterPosicaoSlide(1);
    if (pos > 0) {
      calTrilho.scrollLeft = pos;
    }
  }

  function confirmarSlideSeMudou() {
    if (!pronto || jaConfirmouTroca || larguraCache <= 0) return;

    const idx = obterIndiceMaisProximo();
    if (idx === 0) {
      jaConfirmouTroca = true;
      onAtualizarEstado(
        estadoCalendario.modo === "mensal"
          ? { ano: periodoAnterior.ano, mes: periodoAnterior.mes }
          : { ano: periodoAnterior.ano },
      );
    } else if (idx === 2) {
      jaConfirmouTroca = true;
      onAtualizarEstado(
        estadoCalendario.modo === "mensal"
          ? { ano: periodoProximo.ano, mes: periodoProximo.mes }
          : { ano: periodoProximo.ano },
      );
    }
  }

  function deslizarParaSlide(indice) {
    if (jaConfirmouTroca) return;
    if (larguraCache === 0) {
      atualizarMedidasSlides();
    }
    if (larguraCache <= 0 || prefereMovimentoReduzido()) {
      const alvo = indice === 0 ? periodoAnterior : periodoProximo;
      jaConfirmouTroca = true;
      onAtualizarEstado(
        estadoCalendario.modo === "mensal" ? { ano: alvo.ano, mes: alvo.mes } : { ano: alvo.ano },
      );
      return;
    }
    calTrilho.scrollTo({ left: obterPosicaoSlide(indice), behavior: "smooth" });
  }

  btnAnterior.addEventListener("click", () => deslizarParaSlide(0));
  btnProximo.addEventListener("click", () => deslizarParaSlide(2));

  calTrilho.addEventListener(
    "touchstart",
    () => {
      if (pronto && !jaConfirmouTroca) {
        atualizarMedidasSlides();
      }
    },
    { passive: true },
  );

  calTrilho.addEventListener(
    "scroll",
    () => {
      if (!pronto || jaConfirmouTroca || larguraCache <= 0) return;

      const idx = obterIndiceMaisProximo();
      if (idx !== ultimoIdxExibido) {
        ultimoIdxExibido = idx;
        elTituloPeriodo.textContent = tituloDoPeriodo(periodos[idx]);
        atualizarCardFeriados(idx);
      }

      if (timerAssentar !== null) {
        clearTimeout(timerAssentar);
      }
      timerAssentar = setTimeout(() => {
        timerAssentar = null;
        confirmarSlideSeMudou();
      }, 130);
    },
    { passive: true },
  );

  calTrilho.addEventListener("scrollend", () => {
    if (timerAssentar !== null) {
      clearTimeout(timerAssentar);
      timerAssentar = null;
    }
    confirmarSlideSeMudou();
  });

  // Posiciona instantaneamente no slide central (mês/ano atual) sem animar
  centralizarNoAtual();
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => {
      centralizarNoAtual();
      pronto = true;
    });
  } else {
    pronto = true;
  }
}
