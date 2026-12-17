import {
  diasNoMes,
  formatarDataISO,
  obterDiaSemanaISO,
  resolverDia,
} from "../motor.js";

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
  sem_escala: "Antes do início da escala",
});

const ROTULOS_EXCECAO = Object.freeze({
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
      codigo: infoDia.feriadoTrabalhadoPrevisto ? "T*" : "T",
      classe: infoDia.feriadoTrabalhadoPrevisto ? "cal-badge-t-previsto" : "cal-badge-t",
      descricao: infoDia.feriadoTrabalhadoPrevisto
        ? "Feriado trabalhado (previsto)"
        : "Feriado trabalhado",
    });
  } else if (infoDia.feriado) {
    marcadores.push({
      codigo: infoDia.feriado.previsto ? "Fer*" : "Fer",
      classe: "cal-badge-feriado-info",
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
    comBordaFeriado: infoDia.feriadoTrabalhado,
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
    { classe: "folga", simbolo: "F", rotulo: "Folga" },
    { classe: "", simbolo: "", rotulo: "Trabalho" },
    { classe: "domingo", simbolo: "D", rotulo: "Domingo trabalhado" },
    { classe: "feriado-trab", simbolo: "T", rotulo: "Feriado trabalhado (T* se previsto)" },
    { classe: "feriado-info", simbolo: "Fer", rotulo: "Feriado informativo / previsto" },
    { classe: "excecao", simbolo: "", rotulo: "Exceção pessoal" },
    { classe: "hoje", simbolo: "16", rotulo: "Hoje" },
    { classe: "sem-escala", simbolo: "", rotulo: "Sem escala (antes do início)" },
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
    notasSituacao.push(`Grupo ${grupo.nome} · Semana ${info.semanaCiclo} do ciclo`);
  } else if (info.situacao === "sem_escala") {
    notasSituacao.push("Antes do início da escala vigente.");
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

  // Horário (se for dia de trabalho com escala vigente ou horário personalizado)
  if (info.horario) {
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

  const btnAnterior = criarEl("button", {
    className: "btn btn-secundario",
    text: "‹",
    attrs: {
      type: "button",
      "aria-label": estadoCalendario.modo === "mensal" ? "Mês anterior" : "Ano anterior",
    },
  });
  btnAnterior.addEventListener("click", () => {
    if (estadoCalendario.modo === "mensal") {
      if (estadoCalendario.mes === 1) {
        onAtualizarEstado({ ano: estadoCalendario.ano - 1, mes: 12, direcaoAnimacao: "voltar" });
      } else {
        onAtualizarEstado({ mes: estadoCalendario.mes - 1, direcaoAnimacao: "voltar" });
      }
    } else {
      onAtualizarEstado({ ano: estadoCalendario.ano - 1, direcaoAnimacao: "voltar" });
    }
  });

  const btnProximo = criarEl("button", {
    className: "btn btn-secundario",
    text: "›",
    attrs: {
      type: "button",
      "aria-label": estadoCalendario.modo === "mensal" ? "Próximo mês" : "Próximo ano",
    },
  });
  btnProximo.addEventListener("click", () => {
    if (estadoCalendario.modo === "mensal") {
      if (estadoCalendario.mes === 12) {
        onAtualizarEstado({ ano: estadoCalendario.ano + 1, mes: 1, direcaoAnimacao: "avancar" });
      } else {
        onAtualizarEstado({ mes: estadoCalendario.mes + 1, direcaoAnimacao: "avancar" });
      }
    } else {
      onAtualizarEstado({ ano: estadoCalendario.ano + 1, direcaoAnimacao: "avancar" });
    }
  });

  const tituloPeriodo =
    estadoCalendario.modo === "mensal"
      ? `${NOMES_MESES[estadoCalendario.mes - 1]} de ${estadoCalendario.ano}`
      : String(estadoCalendario.ano);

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
      criarEl("h2", { className: "cal-titulo-periodo", text: tituloPeriodo }),
      btnProximo,
    ]),
  );

  // Gesto de deslizar (swipe) horizontal no celular para navegar entre meses/anos
  let toqueInicioX = null;
  let toqueInicioY = null;

  cardCalendario.addEventListener(
    "touchstart",
    (evento) => {
      if (evento.touches.length !== 1) return;
      toqueInicioX = evento.touches[0].clientX;
      toqueInicioY = evento.touches[0].clientY;
    },
    { passive: true },
  );

  cardCalendario.addEventListener(
    "touchend",
    (evento) => {
      if (toqueInicioX === null || toqueInicioY === null || evento.changedTouches.length !== 1) {
        toqueInicioX = null;
        toqueInicioY = null;
        return;
      }
      const dx = evento.changedTouches[0].clientX - toqueInicioX;
      const dy = evento.changedTouches[0].clientY - toqueInicioY;
      toqueInicioX = null;
      toqueInicioY = null;

      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.4) {
        return;
      }

      if (dx < 0) {
        btnProximo.click();
      } else {
        btnAnterior.click();
      }
    },
    { passive: true },
  );

  const classeAnimacao =
    estadoCalendario.direcaoAnimacao === "avancar"
      ? "cal-conteudo-animado animar-avancar"
      : estadoCalendario.direcaoAnimacao === "voltar"
        ? "cal-conteudo-animado animar-voltar"
        : "cal-conteudo-animado";

  const corpoAnimado = criarEl("div", { className: classeAnimacao });

  if (estadoCalendario.modo === "mensal") {
    const grade = construirGradeMensal(
      estadoCalendario.ano,
      estadoCalendario.mes,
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
      if (visual.comBordaFeriado) classes.push("com-borda-feriado");
      if (visual.comExcecao) classes.push("com-excecao");
      if (visual.ehHoje) classes.push("eh-hoje");

      const filhosBtn = [
        criarEl("span", { className: "cal-numero", text: String(dia) }),
        criarEl(
          "span",
          { className: "cal-marcadores", attrs: { "aria-hidden": "true" } },
          visual.marcadores.map((m) =>
            criarEl("span", {
              className: `cal-badge ${m.classe}`,
              text: m.codigo,
            }),
          ),
        ),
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

    corpoAnimado.append(cabecalhoSemana, gradeEl);

    if (grade.feriadosDoMes.length > 0) {
      const listaFeriados = criarEl(
        "ul",
        { className: "lista-feriados-mes", attrs: { "aria-label": "Feriados deste mês" } },
        grade.feriadosDoMes.map((info) => {
          const [, , diaStr] = info.data.split("-");
          return criarEl("li", { className: "item-feriado-mes" }, [
            criarEl("span", {}, [
              criarEl("span", { className: "item-feriado-data", text: `${diaStr}/${String(grade.mes).padStart(2, "0")}` }),
              criarEl("span", { text: info.feriado.nome }),
            ]),
            criarEl("span", { className: "item-feriado-status", text: info.rotuloFeriado }),
          ]);
        }),
      );
      corpoAnimado.append(listaFeriados);
    }
  } else {
    const gradeAnual = construirGradeAnual(
      estadoCalendario.ano,
      grupo,
      feriados,
      excecoesGrupo,
      dataHojeISO,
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
        onAtualizarEstado({ modo: "mensal", ano: mesObj.ano, mes: mesObj.mes, direcaoAnimacao: null });
      });

      gradeAnualEl.append(btnMes);
    }

    corpoAnimado.append(gradeAnualEl);
  }

  cardCalendario.append(corpoAnimado);
  container.append(cardCalendario, criarLegenda());
}
