import {
  diasNoMes,
  formatarDataISO,
  obterDiaSemanaISO,
  resolverDia,
  somarDias,
} from "../motor.js";
import {
  NOMES_DIAS_SEMANA,
  NOMES_DIAS_SEMANA_CURTOS,
  NOMES_MESES,
  NOMES_MESES_CURTOS,
  ROTULOS_EXCECAO,
  ROTULOS_SITUACAO,
  compartilharOuCopiar,
  criarEl,
  formatarDataAmigavel,
  formatarDataBR,
  formatarDataExtenso,
} from "../ui.js";
import { HORARIOS_ATIVOS, criarSeletorGrupos } from "./config.js";

export {
  NOMES_DIAS_SEMANA,
  NOMES_DIAS_SEMANA_CURTOS,
  NOMES_MESES,
  NOMES_MESES_CURTOS,
  formatarDataBR,
  formatarDataExtenso,
};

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
      descricao: `${infoDia.feriado.nome} (${infoDia.rotuloFeriado})`,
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
 * Formata uma linha discreta de resumo (folgas, domingos trabalhados e folgas em comum).
 */
export function formatarTextoResumoPeriodo(resumo, nomeGrupoComparacao = null) {
  if (!resumo || resumo.totalSemEscala === resumo.totalDias) {
    return "Sem escala cadastrada";
  }

  const f = resumo.totalFolgas;
  const d = resumo.totalDomingosTrabalhados;
  const folgasTxt = f === 1 ? "1 folga" : `${f} folgas`;
  const domingosTxt = d === 1 ? "1 domingo trabalhado" : `${d} domingos trabalhados`;
  const parcialTxt = resumo.totalSemEscala > 0 ? " (parcial)" : "";
  let texto = `${folgasTxt} · ${domingosTxt}${parcialTxt}`;

  if (nomeGrupoComparacao) {
    const c =
      typeof resumo.totalFolgasEmComum === "number"
        ? resumo.totalFolgasEmComum
        : Array.isArray(resumo.diasFolgaEmComum)
          ? resumo.diasFolgaEmComum.length
          : 0;
    texto += ` · ${c} em comum`;
  }

  return texto;
}

/**
 * Monta os dados da grade mensal (semana começando na segunda-feira).
 * Retorna células de preenchimento (null) + células de cada dia do mês e resumo do mês.
 */
export function construirGradeMensal(
  ano,
  mes,
  grupo,
  feriados,
  excecoesGrupo,
  dataHojeISO,
  horariosPersonalizados = null,
  grupoComparacao = null,
) {
  const totalDias = diasNoMes(ano, mes);
  const primeiroDiaISO = formatarDataISO(ano, mes, 1);
  const deslocamentoInicial = obterDiaSemanaISO(primeiroDiaISO) - 1; // 0 = seg .. 6 = dom

  const celulas = [];
  for (let i = 0; i < deslocamentoInicial; i += 1) {
    celulas.push(null);
  }

  const feriadosDoMes = [];
  const diasFolgaEmComum = [];
  let totalFolgas = 0;
  let totalDomingosTrabalhados = 0;
  let totalSemEscala = 0;

  for (let dia = 1; dia <= totalDias; dia += 1) {
    const dataISO = formatarDataISO(ano, mes, dia);
    const info = resolverDia(dataISO, grupo, feriados, excecoesGrupo, horariosPersonalizados);
    const visual = descreverVisualDia(info, dataHojeISO);

    let infoComparacao = null;
    let folgaEmComum = false;
    if (grupoComparacao) {
      infoComparacao = resolverDia(dataISO, grupoComparacao, feriados, {});
      folgaEmComum = info.situacao === "folga" && infoComparacao.situacao === "folga";
      if (folgaEmComum) {
        visual.ariaLabel = `${visual.ariaLabel}. Folga em comum com ${grupoComparacao.nome}`;
        diasFolgaEmComum.push({ dia, data: dataISO });
      }
    }

    if (info.situacao === "folga") totalFolgas += 1;
    else if (info.situacao === "sem_escala") totalSemEscala += 1;
    if (info.domingoTrabalhado) totalDomingosTrabalhados += 1;

    celulas.push({
      dia,
      info,
      infoComparacao,
      folgaEmComum,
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
    resumo: {
      totalFolgas,
      totalDomingosTrabalhados,
      totalSemEscala,
      totalDias,
      diasFolgaEmComum,
      totalFolgasEmComum: diasFolgaEmComum.length,
    },
  };
}

/**
 * Encontra a próxima data (>= dataReferenciaISO) em que os dois grupos têm folga simultânea.
 */
export function encontrarProximaFolgaEmComum(
  dataReferenciaISO,
  grupo,
  grupoComparacao,
  feriados = {},
  excecoesGrupo = {},
  limiteDias = 366,
) {
  if (!grupo || !grupoComparacao) return null;
  for (let offset = 0; offset < limiteDias; offset += 1) {
    const candidata = offset === 0 ? dataReferenciaISO : somarDias(dataReferenciaISO, offset);
    const infoA = resolverDia(candidata, grupo, feriados, excecoesGrupo);
    if (infoA.situacao !== "folga") continue;
    const infoB = resolverDia(candidata, grupoComparacao, feriados, {});
    if (infoB.situacao === "folga") {
      return { data: candidata, infoA, infoB, diasAte: offset };
    }
  }
  return null;
}

/**
 * Formata uma lista legível das folgas do mês para compartilhamento (ex.: WhatsApp).
 */
export function formatarTextoFolgasMes(grade, grupo) {
  if (!grade || !grupo) return "";
  const diasFolga = grade.celulas
    .filter((c) => c && c.info.situacao === "folga")
    .map((c) => String(c.dia).padStart(2, "0"));

  const tituloMes = `${NOMES_MESES[grade.mes - 1]} de ${grade.ano}`;
  if (grade.resumo.totalSemEscala === grade.resumo.totalDias) {
    return `Escala FC · Grupo ${grupo.nome}: sem escala cadastrada em ${tituloMes}.`;
  }
  if (diasFolga.length === 0) {
    return `Escala FC · Grupo ${grupo.nome}: nenhuma folga em ${tituloMes}.`;
  }

  const listaFmt =
    diasFolga.length === 1
      ? diasFolga[0]
      : `${diasFolga.slice(0, -1).join(", ")} e ${diasFolga[diasFolga.length - 1]}`;
  const parcial = grade.resumo.totalSemEscala > 0 ? " (parcial)" : "";
  return `Folgas de ${tituloMes} (Grupo ${grupo.nome})${parcial}: ${listaFmt}.`;
}

/**
 * Monta os 12 meses de um ano para a visão anual.
 */
export function construirGradeAnual(
  ano,
  grupo,
  feriados,
  excecoesGrupo,
  dataHojeISO,
  grupoComparacao = null,
  horariosPersonalizados = null,
) {
  const meses = [];
  let totalFolgasAno = 0;
  let totalDomingosAno = 0;
  let totalSemEscalaAno = 0;
  let totalDiasAno = 0;
  let totalComumAno = 0;

  for (let mes = 1; mes <= 12; mes += 1) {
    const gradeMes = construirGradeMensal(
      ano,
      mes,
      grupo,
      feriados,
      excecoesGrupo,
      dataHojeISO,
      horariosPersonalizados,
      grupoComparacao,
    );
    totalFolgasAno += gradeMes.resumo.totalFolgas;
    totalDomingosAno += gradeMes.resumo.totalDomingosTrabalhados;
    totalSemEscalaAno += gradeMes.resumo.totalSemEscala;
    totalDiasAno += gradeMes.resumo.totalDias;
    totalComumAno += gradeMes.resumo.totalFolgasEmComum;

    meses.push({
      ano,
      mes,
      nome: NOMES_MESES[mes - 1],
      nomeCurto: NOMES_MESES_CURTOS[mes - 1],
      totalFolgas: gradeMes.resumo.totalFolgas,
      totalDomingosTrabalhados: gradeMes.resumo.totalDomingosTrabalhados,
      totalFolgasEmComum: gradeMes.resumo.totalFolgasEmComum,
      celulas: gradeMes.celulas,
    });
  }

  return {
    ano,
    meses,
    resumo: {
      totalFolgas: totalFolgasAno,
      totalDomingosTrabalhados: totalDomingosAno,
      totalSemEscala: totalSemEscalaAno,
      totalDias: totalDiasAno,
      totalFolgasEmComum: totalComumAno,
    },
  };
}

function criarLegenda(grupoComparacao = null) {
  const itens = [
    { classe: "folga", simbolo: "", rotulo: "Folga" },
    { classe: "", simbolo: "", rotulo: "Trabalha" },
    { classe: "domingo", simbolo: "", rotulo: "Domingo trabalhado" },
    { classe: "feriado-trab", simbolo: "", rotulo: "Feriado trabalhado" },
    { classe: "feriado-info", simbolo: "", rotulo: "Feriado (previsto)" },
    { classe: "excecao", simbolo: "", rotulo: "Exceção pessoal" },
    { classe: "hoje", simbolo: "", rotulo: "Hoje" },
    { classe: "sem-escala", simbolo: "", rotulo: "Sem escala" },
  ];
  if (grupoComparacao) {
    itens.push({
      classe: "comum",
      simbolo: "",
      rotulo: `Folga em comum (${grupoComparacao.nome})`,
    });
  }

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

export function abrirModalDetalhes(dialogo, info, grupo, opcoes = {}) {
  const { onVerNoCalendario = null, comparacao = null } = opcoes || {};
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
          text: `${info.feriado.nome} (${info.rotuloFeriado})`,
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

  // Grupo comparado (se ativo)
  if (comparacao && comparacao.grupo && comparacao.info) {
    const emComum =
      info.situacao === "folga" && comparacao.info.situacao === "folga";
    const statusComp = emComum
      ? "Folga em comum"
      : comparacao.info.domingoTrabalhado
        ? "Domingo trabalhado"
        : ROTULOS_SITUACAO[comparacao.info.situacao] || comparacao.info.situacao;

    const filhosComp = [
      criarEl("span", { className: "detalhes-rotulo", text: `Grupo ${comparacao.grupo.nome}` }),
      criarEl("span", {
        className: emComum ? "detalhes-valor texto-comum" : "detalhes-valor",
        text: statusComp,
      }),
    ];
    if (emComum) {
      filhosComp.push(
        criarEl("p", {
          className: "detalhes-nota",
          text: `Você e o grupo ${comparacao.grupo.nome} estão de folga nesta data.`,
        }),
      );
    }
    blocos.push(criarEl("div", { className: "detalhes-bloco" }, filhosComp));
  }

  const btnFecharTopo = criarEl("button", {
    className: "btn btn-secundario btn-compacto",
    text: "Fechar",
    attrs: { type: "button", "aria-label": "Fechar detalhes do dia" },
  });
  btnFecharTopo.addEventListener("click", () => dialogo.close());

  let rodapeModal = null;
  if (typeof onVerNoCalendario === "function") {
    const btnVerCalendario = criarEl("button", {
      className: "btn btn-primario",
      text: "Ver no calendário",
      attrs: { type: "button" },
    });
    btnVerCalendario.addEventListener("click", () => {
      dialogo.close();
      onVerNoCalendario(info.data);
    });
    rodapeModal = criarEl("div", { className: "modal-rodape" }, [btnVerCalendario]);
  }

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
          text: formatarDataAmigavel(info.data),
        }),
      ]),
      btnFecharTopo,
    ]),
    criarEl("div", { className: "detalhes-lista" }, blocos),
    rodapeModal,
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
    gruposConfig = null,
    grupo,
    feriados,
    excecoesGrupo,
    horariosPersonalizados = null,
    dataHojeISO,
    dialogoDetalhes,
    onAtualizarEstado,
  } = contexto;

  container.replaceChildren();

  const [anoHoje, mesHoje] = dataHojeISO.split("-").map(Number);

  const outrosGrupos = gruposConfig && Array.isArray(gruposConfig.grupos)
    ? gruposConfig.grupos
        .filter((g) => g.id !== grupo.id)
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }))
    : [];

  const grupoComparacao = estadoCalendario.grupoComparacaoId
    ? outrosGrupos.find((g) => g.id === estadoCalendario.grupoComparacaoId) || null
    : null;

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
      grupoComparacao,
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

      const { dia, info, infoComparacao, folgaEmComum, visual } = celula;
      const classes = ["cal-celula", visual.classeSituacao];
      if (info.diaSemana === 7) classes.push("eh-domingo");
      if (visual.comFeriado) classes.push("com-feriado");
      if (visual.comBordaFeriado) {
        classes.push(visual.comBordaFeriadoPrevisto ? "com-borda-feriado-previsto" : "com-borda-feriado");
      } else if (visual.comBordaFeriadoPrevisto) {
        classes.push("com-borda-feriado-previsto");
      }
      if (visual.comExcecao) classes.push("com-excecao");
      if (folgaEmComum) classes.push("com-folga-comum");
      if (visual.ehHoje) classes.push("eh-hoje");

      const filhosBtn = [
        criarEl("span", { className: "cal-numero", text: String(dia) }),
      ];

      if (visual.comExcecao) {
        filhosBtn.push(
          criarEl("span", { className: "cal-ponto-excecao", attrs: { "aria-hidden": "true" } }),
        );
      }

      if (folgaEmComum) {
        filhosBtn.push(
          criarEl("span", { className: "cal-barra-comum", attrs: { "aria-hidden": "true" } }),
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
        abrirModalDetalhes(dialogoDetalhes, info, grupo, {
          comparacao:
            grupoComparacao && infoComparacao
              ? { grupo: grupoComparacao, info: infoComparacao }
              : null,
        });
      });

      gradeEl.append(btnDia);
    }

    slide.append(cabecalhoSemana, gradeEl);
    return { slide, grade };
  }

  function montarSlideAnual(ano) {
    const slide = criarEl("div", { className: "cal-slide" });
    const gradeAnual = construirGradeAnual(
      ano,
      grupo,
      feriados,
      excecoesGrupo,
      dataHojeISO,
      grupoComparacao,
      horariosPersonalizados,
    );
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
        if (celula.folgaEmComum) classes.push("com-folga-comum");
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
    return { slide, gradeAnual };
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

  const elTituloPeriodo = criarEl("button", {
    className: "cal-titulo-periodo cal-titulo-btn",
    text: tituloDoPeriodo(periodoAtual),
    attrs: {
      type: "button",
      "aria-expanded": "false",
      "aria-label":
        estadoCalendario.modo === "mensal"
          ? `${tituloDoPeriodo(periodoAtual)}. Tocar para escolher outro mês`
          : `${tituloDoPeriodo(periodoAtual)}. Tocar para escolher outro ano`,
    },
  });

  const elFeedbackShare = criarEl("p", {
    className: "cal-share-feedback",
    attrs: { role: "status", "aria-live": "polite", hidden: "" },
  });

  let timerFeedbackShare = null;
  function exibirFeedbackCalendario(texto) {
    elFeedbackShare.textContent = texto;
    elFeedbackShare.hidden = false;
    if (timerFeedbackShare !== null) clearTimeout(timerFeedbackShare);
    timerFeedbackShare = setTimeout(() => {
      elFeedbackShare.hidden = true;
      timerFeedbackShare = null;
    }, 3000);
  }

  const elResumoPeriodo = criarEl("p", {
    className: "cal-resumo-linha",
    text: "",
  });

  // Seletor rápido de mês/ano (oculto até tocar no título do período)
  const painelSalto = criarEl("form", {
    className: "cal-salto-form",
    attrs: { hidden: "" },
  });

  const valorMesPadrao = `${estadoCalendario.ano}-${String(estadoCalendario.mes).padStart(2, "0")}`;
  const inputSalto =
    estadoCalendario.modo === "mensal"
      ? criarEl("input", {
          className: "campo-input",
          attrs: {
            type: "month",
            value: valorMesPadrao,
            min: "2020-01",
            max: "2035-12",
            "aria-label": "Ir para o mês e ano",
          },
        })
      : criarEl("input", {
          className: "campo-input",
          attrs: {
            type: "number",
            value: String(estadoCalendario.ano),
            min: "2020",
            max: "2035",
            inputmode: "numeric",
            "aria-label": "Ir para o ano",
          },
        });

  const btnIrSalto = criarEl("button", {
    className: "btn btn-primario btn-compacto",
    text: "Ir",
    attrs: { type: "submit" },
  });

  painelSalto.append(inputSalto, btnIrSalto);
  painelSalto.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (estadoCalendario.modo === "mensal") {
      const m = /^(\d{4})-(\d{2})$/.exec(inputSalto.value);
      if (!m) return;
      const novoAno = Number(m[1]);
      const novoMes = Number(m[2]);
      if (novoAno >= 2020 && novoAno <= 2035 && novoMes >= 1 && novoMes <= 12) {
        onAtualizarEstado({ ano: novoAno, mes: novoMes });
      }
    } else {
      const novoAno = Number(inputSalto.value);
      if (Number.isInteger(novoAno) && novoAno >= 2020 && novoAno <= 2035) {
        onAtualizarEstado({ ano: novoAno });
      }
    }
  });

  elTituloPeriodo.addEventListener("click", () => {
    const abrir = painelSalto.hidden;
    painelSalto.hidden = !abrir;
    elTituloPeriodo.setAttribute("aria-expanded", abrir ? "true" : "false");
    if (abrir) {
      inputSalto.focus();
    }
  });

  const btnCompartilharFolgas = criarEl("button", {
    className: "btn btn-secundario btn-compacto",
    text: "Copiar folgas",
    attrs: { type: "button", "aria-label": "Copiar ou compartilhar folgas do mês" },
  });

  const cardCalendario = criarEl("section", {
    className: "card cal-controles",
    attrs: { "aria-label": "Calendário da escala" },
  });

  const barraAcoesTopo = criarEl("div", { className: "cal-topo-acoes" }, [
    estadoCalendario.modo === "mensal" ? btnCompartilharFolgas : null,
    btnHoje,
  ]);

  cardCalendario.append(
    criarEl("div", { className: "cal-barra-topo" }, [
      criarEl("div", { className: "cal-alternador", attrs: { role: "group", "aria-label": "Modo de visualização" } }, [
        btnMensal,
        btnAnual,
      ]),
      barraAcoesTopo,
    ]),
    criarEl("div", { className: "cal-navegacao" }, [
      btnAnterior,
      elTituloPeriodo,
      btnProximo,
    ]),
    painelSalto,
    elResumoPeriodo,
    elFeedbackShare,
  );

  // Carrossel nativo com 3 slides: [anterior | atual | próximo]
  const calTrilho = criarEl("div", {
    className: "cal-trilho",
    attrs: { "aria-live": "polite" },
  });

  const gradesMensais = [];
  const gradesAnuais = [];

  for (const p of periodos) {
    if (estadoCalendario.modo === "mensal") {
      const { slide, grade } = montarSlideMensal(p.ano, p.mes);
      gradesMensais.push(grade);
      calTrilho.append(slide);
    } else {
      const { slide, gradeAnual } = montarSlideAnual(p.ano);
      gradesAnuais.push(gradeAnual);
      calTrilho.append(slide);
    }
  }

  const cardFeriados = criarEl("section", {
    className: "card",
    attrs: { "aria-label": "Feriados do mês" },
  });

  // Card compacto para comparar folga em comum com outro grupo (abaixo da legenda)
  const elComparacaoResultado = criarEl("div", { className: "comparacao-resultado" });
  let cardComparacao = null;

  if (outrosGrupos.length > 0) {
    const linhasResumoComp = [
      criarEl("div", { className: "resumo-horario-linha" }, [
        criarEl("div", {}, [
          criarEl("span", { className: "resumo-horario-rotulo", text: "Grupo comparado" }),
          criarEl("span", {
            className: "resumo-horario-valor",
            text: grupoComparacao ? `Grupo ${grupoComparacao.nome}` : "Nenhum selecionado",
          }),
        ]),
        grupoComparacao
          ? (() => {
              const btnLimparComp = criarEl("button", {
                className: "btn btn-secundario btn-compacto",
                text: "Limpar",
                attrs: { type: "button" },
              });
              btnLimparComp.addEventListener("click", () => {
                onAtualizarEstado({ grupoComparacaoId: null });
              });
              return btnLimparComp;
            })()
          : null,
      ]),
    ];

    const resumoComparacao = criarEl("div", { className: "resumo-horarios" }, linhasResumoComp);

    const configOutros = {
      grupos: outrosGrupos,
      gruposEmBreve: [],
    };

    const acordeaoComparar = criarEl("details", { className: "acordeao-legal" }, [
      criarEl("summary", {
        className: "acordeao-titulo",
        text: grupoComparacao ? "Trocar grupo comparado" : "Escolher grupo",
      }),
      criarEl("p", {
        className: "campo-ajuda",
        text: "Selecione outro grupo para destacar os dias de folga em comum no calendário.",
      }),
      criarSeletorGrupos({
        gruposConfig: configOutros,
        grupoAtivoId: grupoComparacao ? grupoComparacao.id : null,
        onSelecionarGrupo: (novoId) => {
          acordeaoComparar.open = false;
          onAtualizarEstado({ grupoComparacaoId: novoId });
        },
      }),
    ]);

    cardComparacao = criarEl(
      "section",
      { className: "card comparacao-card", attrs: { "aria-label": "Comparar folga em comum" } },
      [
        criarEl("h2", { className: "titulo-secao", text: "Comparar folga em comum" }),
        criarEl("p", {
          className: "texto-suave",
          text: "Compare sua escala com outro grupo para ver os dias de folga em comum.",
        }),
        resumoComparacao,
        elComparacaoResultado,
        acordeaoComparar,
      ],
    );
  }

  function montarNotaVigenciaComparacao(grupoComp) {
    const escalaComp = Array.isArray(grupoComp?.escalas)
      ? grupoComp.escalas[grupoComp.escalas.length - 1]
      : null;
    if (!escalaComp || !escalaComp.vigenteAte) return null;
    return criarEl("p", {
      className: "campo-ajuda",
      text: `O grupo ${grupoComp.nome} tem escala confirmada até ${formatarDataBR(escalaComp.vigenteAte)}.`,
    });
  }

  function montarLinhaProximaFolgaComum(grupoComp) {
    const prox = encontrarProximaFolgaEmComum(
      dataHojeISO,
      grupo,
      grupoComp,
      feriados,
      excecoesGrupo,
    );
    if (!prox) {
      return criarEl("p", {
        className: "campo-ajuda",
        text: `Nenhuma próxima folga em comum encontrada com ${grupoComp.nome} no período cadastrado.`,
      });
    }
    const rel = prox.diasAte === 0 ? "Hoje" : prox.diasAte === 1 ? "Amanhã" : `Em ${prox.diasAte} dias`;
    return criarEl("p", {
      className: "comparacao-proxima",
      text: `Próxima folga em comum: ${formatarDataAmigavel(prox.data, anoHoje)} (${rel}).`,
    });
  }

  function atualizarDetalhesSlide(idx) {
    const nomeComp = grupoComparacao ? grupoComparacao.nome : null;

    if (estadoCalendario.modo === "mensal") {
      const grade = gradesMensais[idx];
      if (grade) {
        elResumoPeriodo.textContent = formatarTextoResumoPeriodo(grade.resumo, nomeComp);
      }

      if (!grade || grade.feriadosDoMes.length === 0) {
        cardFeriados.hidden = true;
        cardFeriados.replaceChildren();
      } else {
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

      if (grupoComparacao && grade) {
        const dias = grade.resumo.diasFolgaEmComum;
        const filhosRes = [];
        if (dias.length > 0) {
          const datasFmt = dias
            .map((d) => `${String(d.dia).padStart(2, "0")}/${String(grade.mes).padStart(2, "0")}`)
            .join(", ");
          const rotuloFolga = dias.length === 1 ? "folga em comum" : "folgas em comum";
          filhosRes.push(
            criarEl("p", {
              className: "comparacao-resumo",
              text: `${dias.length} ${rotuloFolga} em ${NOMES_MESES[grade.mes - 1]}: ${datasFmt}`,
            }),
          );
        } else {
          filhosRes.push(
            criarEl("p", {
              className: "texto-suave",
              text: `Nenhuma folga em comum com ${grupoComparacao.nome} em ${NOMES_MESES[grade.mes - 1]}.`,
            }),
          );
        }
        filhosRes.push(montarLinhaProximaFolgaComum(grupoComparacao));
        const notaVig = montarNotaVigenciaComparacao(grupoComparacao);
        if (notaVig) filhosRes.push(notaVig);
        elComparacaoResultado.replaceChildren(...filhosRes);
      } else {
        elComparacaoResultado.replaceChildren();
      }
    } else {
      cardFeriados.hidden = true;
      const gradeAnual = gradesAnuais[idx];
      if (gradeAnual) {
        elResumoPeriodo.textContent = formatarTextoResumoPeriodo(gradeAnual.resumo, nomeComp);
      }
      if (grupoComparacao && gradeAnual) {
        const total = gradeAnual.resumo.totalFolgasEmComum;
        const rotuloFolga = total === 1 ? "folga em comum" : "folgas em comum";
        const filhosRes = [
          criarEl("p", {
            className: "comparacao-resumo",
            text: `${total} ${rotuloFolga} com ${grupoComparacao.nome} em ${gradeAnual.ano}.`,
          }),
          montarLinhaProximaFolgaComum(grupoComparacao),
        ];
        const notaVig = montarNotaVigenciaComparacao(grupoComparacao);
        if (notaVig) filhosRes.push(notaVig);
        elComparacaoResultado.replaceChildren(...filhosRes);
      } else {
        elComparacaoResultado.replaceChildren();
      }
    }
  }

  atualizarDetalhesSlide(1);

  cardCalendario.append(calTrilho);
  const elementosTela = [cardCalendario, cardFeriados, criarLegenda(grupoComparacao)];
  if (cardComparacao) elementosTela.push(cardComparacao);
  container.append(...elementosTela);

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
    if (idx === 0 || idx === 2) {
      const alvo = periodos[idx];
      jaConfirmouTroca = true;
      onAtualizarEstado(
        estadoCalendario.modo === "mensal"
          ? { ano: alvo.ano, mes: alvo.mes }
          : { ano: alvo.ano },
      );
    }
  }

  function deslizarParaSlide(indice) {
    if (jaConfirmouTroca) return;
    if (larguraCache === 0) {
      atualizarMedidasSlides();
    }
    if (larguraCache <= 0 || prefereMovimentoReduzido()) {
      const alvo = periodos[indice];
      jaConfirmouTroca = true;
      onAtualizarEstado(
        estadoCalendario.modo === "mensal" ? { ano: alvo.ano, mes: alvo.mes } : { ano: alvo.ano },
      );
      return;
    }
    calTrilho.scrollTo({ left: obterPosicaoSlide(indice), behavior: "smooth" });
  }

  function irParaHoje() {
    if (jaConfirmouTroca) return;

    const ehMensal = estadoCalendario.modo === "mensal";
    const delta = ehMensal
      ? (anoHoje - estadoCalendario.ano) * 12 + (mesHoje - estadoCalendario.mes)
      : anoHoje - estadoCalendario.ano;

    if (delta === 0) return;

    const indiceAlvo = delta < 0 ? 0 : 2;
    const alvoPeriodo = ehMensal ? { ano: anoHoje, mes: mesHoje } : { ano: anoHoje, mes: estadoCalendario.mes };

    // Se hoje estiver a 2+ meses/anos de distância, injeta o slide de destino no lado correto
    // para reutilizar exatamente a mesma animação nativa de swipe.
    if (Math.abs(delta) > 1) {
      if (ehMensal) {
        const { slide, grade } = montarSlideMensal(anoHoje, mesHoje);
        calTrilho.replaceChild(slide, slides[indiceAlvo]);
        slides[indiceAlvo] = slide;
        gradesMensais[indiceAlvo] = grade;
      } else {
        const { slide, gradeAnual } = montarSlideAnual(anoHoje);
        calTrilho.replaceChild(slide, slides[indiceAlvo]);
        slides[indiceAlvo] = slide;
        gradesAnuais[indiceAlvo] = gradeAnual;
      }
      periodos[indiceAlvo] = alvoPeriodo;
      atualizarMedidasSlides();
    }

    deslizarParaSlide(indiceAlvo);
  }

  btnAnterior.addEventListener("click", () => deslizarParaSlide(0));
  btnProximo.addEventListener("click", () => deslizarParaSlide(2));
  btnHoje.addEventListener("click", irParaHoje);
  btnCompartilharFolgas.addEventListener("click", async () => {
    const grade = gradesMensais[ultimoIdxExibido];
    if (!grade) return;
    const texto = formatarTextoFolgasMes(grade, grupo);
    const resultado = await compartilharOuCopiar({
      title: `Folgas de ${NOMES_MESES[grade.mes - 1]} - Grupo ${grupo.nome}`,
      text: texto,
    });
    if (resultado.ok) {
      exibirFeedbackCalendario(
        resultado.metodo === "clipboard" ? "Folgas copiadas para a área de transferência." : "Folgas compartilhadas.",
      );
    } else if (!resultado.cancelado) {
      exibirFeedbackCalendario(texto);
    }
  });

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
        atualizarDetalhesSlide(idx);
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
