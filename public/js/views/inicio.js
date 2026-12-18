import {
  calcularProximosDias,
  calcularResumoMensal,
  diferencaDias,
  encontrarProximaFolga,
  resolverDia,
} from "../motor.js";
import {
  NOMES_DIAS_SEMANA_CURTOS,
  NOMES_MESES,
  abrirModalDetalhes,
  descreverVisualDia,
  formatarDataBR,
  formatarDataExtenso,
} from "./calendario.js";
import { HORARIOS_ATIVOS } from "./config.js";

const ROTULOS_SITUACAO = Object.freeze({
  trabalho: "Trabalho",
  folga: "Folga",
  ferias: "Férias",
  afastamento: "Afastamento",
  sem_escala: "Sem escala cadastrada",
});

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

function textoDiasRestantes(dias) {
  if (dias === 1) return "Amanhã";
  return `Em ${dias} dias`;
}

/**
 * Monta os dados puros da tela Início (sem DOM) para facilitar testes e renderização.
 */
export function construirDadosInicio(
  dataHojeISO,
  grupo,
  feriados = {},
  excecoesGrupo = {},
  horariosPersonalizados = null,
) {
  const [anoHoje, mesHoje] = dataHojeISO.split("-").map(Number);
  const hoje = resolverDia(dataHojeISO, grupo, feriados, excecoesGrupo, horariosPersonalizados);
  const visualHoje = descreverVisualDia(hoje, dataHojeISO);

  const proximaFolgaInfo = encontrarProximaFolga(dataHojeISO, grupo, feriados, excecoesGrupo);
  let proximaFolga = null;
  let mensagemSemProximaFolga = null;

  if (proximaFolgaInfo) {
    const diasRestantes = diferencaDias(proximaFolgaInfo.data, dataHojeISO);
    proximaFolga = {
      info: proximaFolgaInfo,
      diasRestantes,
      textoRelativo: textoDiasRestantes(diasRestantes),
      textoData: formatarDataBR(proximaFolgaInfo.data),
      textoExtenso: formatarDataExtenso(proximaFolgaInfo.data),
    };
  } else if (hoje.situacaoBase === "sem_escala") {
    mensagemSemProximaFolga = "Antes do início da vigência da escala.";
  } else {
    mensagemSemProximaFolga = "Nenhuma folga prevista no período consultado.";
  }

  const proximos7 = calcularProximosDias(
    dataHojeISO,
    7,
    grupo,
    feriados,
    excecoesGrupo,
    horariosPersonalizados,
  ).map(
    (info, indice) => {
      const visual = descreverVisualDia(info, dataHojeISO);
      const [, mesStr, diaStr] = info.data.split("-");
      return {
        info,
        visual,
        ehHoje: indice === 0,
        diaSemanaCurto: NOMES_DIAS_SEMANA_CURTOS[info.diaSemana - 1],
        dataCurta: `${diaStr}/${mesStr}`,
        situacaoTexto: visual.situacaoTexto,
        feriadoTexto: info.feriado ? `${info.feriado.nome} (${info.rotuloFeriado})` : null,
      };
    },
  );

  const resumoMes = calcularResumoMensal(anoHoje, mesHoje, grupo, feriados, excecoesGrupo);
  const mesParcial =
    resumoMes.totalSemEscala > 0 && resumoMes.totalSemEscala < resumoMes.totalDias;
  let notaParcial = null;

  if (mesParcial) {
    const primeiroDiaComEscala = String(resumoMes.totalSemEscala + 1).padStart(2, "0");
    const mesFormatado = String(mesHoje).padStart(2, "0");
    notaParcial = `Contagem parcial a partir de ${primeiroDiaComEscala}/${mesFormatado} (início da escala).`;
  } else if (resumoMes.totalSemEscala === resumoMes.totalDias) {
    notaParcial = "Nenhuma escala vigente neste mês.";
  }

  return {
    dataHojeISO,
    grupo: { id: grupo.id, nome: grupo.nome },
    hoje: {
      info: hoje,
      visual: visualHoje,
      dataExtenso: formatarDataExtenso(dataHojeISO),
      situacaoTexto: visualHoje.situacaoTexto,
      semanaTexto:
        hoje.semanaCiclo !== null
          ? hoje.escalaVigente.semanas.length === 1
            ? "Folga fixa"
            : `Semana ${hoje.semanaCiclo} de ${hoje.escalaVigente.semanas.length}`
          : null,
      notaVigenciaParcial:
        hoje.escalaVigente && hoje.escalaVigente.vigenteAte
          ? `Escala confirmada até ${formatarDataBR(hoje.escalaVigente.vigenteAte)}. A continuação do ciclo será adicionada em breve.`
          : null,
      horarioTexto: hoje.horario ? `${hoje.horario.entrada} às ${hoje.horario.saida}` : null,
      intervaloTexto: hoje.horario
        ? `Intervalo: ${hoje.horario.intervalo[0]} às ${hoje.horario.intervalo[1]}`
        : null,
      feriadoTexto: hoje.feriado ? `${hoje.feriado.nome} — ${hoje.rotuloFeriado}` : null,
    },
    proximaFolga,
    mensagemSemProximaFolga,
    proximos7,
    resumoMes: {
      ...resumoMes,
      nomeMes: `${NOMES_MESES[mesHoje - 1]} de ${anoHoje}`,
      parcial: mesParcial,
      notaParcial,
    },
  };
}

/**
 * Renderiza a tela Início.
 */
export function renderInicio(container, contexto) {
  const {
    grupo,
    feriados,
    excecoesGrupo,
    horariosPersonalizados = null,
    dataHojeISO,
    dialogoDetalhes,
    onAbrirExcecao,
    onIrParaCalendario,
  } = contexto;

  container.replaceChildren();

  const dados = construirDadosInicio(
    dataHojeISO,
    grupo,
    feriados,
    excecoesGrupo,
    horariosPersonalizados,
  );

  // 1. Card principal: Situação de hoje
  const filhosHoje = [
    criarEl("div", { className: "inicio-hoje-topo" }, [
      criarEl("div", {}, [
        criarEl("span", { className: "inicio-rotulo-topo", text: "Hoje" }),
        criarEl("p", { className: "inicio-data-hoje", text: dados.hoje.dataExtenso }),
      ]),
      criarEl("span", {
        className: "inicio-pill-grupo",
        text: dados.hoje.semanaTexto
          ? `Grupo ${dados.grupo.nome} · ${dados.hoje.semanaTexto}`
          : `Grupo ${dados.grupo.nome}`,
      }),
    ]),
    criarEl("div", { className: `inicio-status-destaque ${dados.hoje.visual.classeSituacao}` }, [
      criarEl("div", { className: "inicio-status-linha" }, [
        criarEl("h2", { className: "inicio-status-titulo", text: dados.hoje.situacaoTexto }),
        criarEl(
          "div",
          { className: "inicio-status-badges", attrs: { "aria-hidden": "true" } },
          dados.hoje.visual.marcadores.map((m) =>
            criarEl("span", { className: `cal-badge ${m.classe}`, text: m.codigo }),
          ),
        ),
      ]),
      HORARIOS_ATIVOS && dados.hoje.horarioTexto
        ? criarEl("p", {
            className: "inicio-horario",
            text: `${dados.hoje.horarioTexto} · ${dados.hoje.intervaloTexto}`,
          })
        : null,
      dados.hoje.info.origem === "feriado_loja_fechada"
        ? criarEl("p", {
            className: "inicio-nota",
            text: "Folga por feriado confirmado de loja fechada.",
          })
        : null,
      dados.hoje.info.origem === "excecao"
        ? criarEl("p", {
            className: "inicio-nota",
            text: "Definido por exceção pessoal cadastrada neste aparelho.",
          })
        : null,
      dados.hoje.notaVigenciaParcial
        ? criarEl("p", {
            className: "inicio-nota",
            text: dados.hoje.notaVigenciaParcial,
          })
        : null,
    ]),
  ];

  if (dados.hoje.feriadoTexto) {
    filhosHoje.push(
      criarEl("div", { className: "inicio-faixa-feriado" }, [
        criarEl("span", { className: "inicio-faixa-tag", text: "Feriado hoje" }),
        criarEl("span", { text: dados.hoje.feriadoTexto }),
      ]),
    );
  }

  if (dados.hoje.info.conflitoExcecaoLojaFechada) {
    filhosHoje.push(
      criarEl("div", { className: "detalhes-bloco alerta", attrs: { role: "alert" } }, [
        criarEl("span", { className: "detalhes-rotulo", text: "Atenção" }),
        criarEl("p", {
          className: "detalhes-nota",
          text: "Há trabalho extra registrado em uma data marcada como loja fechada. O registro pessoal não confirma funcionamento da loja.",
        }),
      ]),
    );
  }

  const cardHoje = criarEl(
    "section",
    { className: "card inicio-card-hoje", attrs: { "aria-label": "Situação de hoje" } },
    filhosHoje,
  );

  // 2. Grade de indicadores: Próxima folga + Resumo do mês atual
  const filhosProximaFolga = [
    criarEl("h2", { className: "titulo-secao", text: "Próxima folga" }),
  ];

  if (dados.proximaFolga) {
    filhosProximaFolga.push(
      criarEl("p", { className: "kpi-destaque", text: dados.proximaFolga.textoRelativo }),
      criarEl("p", { className: "kpi-subtitulo", text: dados.proximaFolga.textoExtenso }),
    );
    if (dados.proximaFolga.info.feriado) {
      filhosProximaFolga.push(
        criarEl("p", {
          className: "inicio-nota",
          text: `${dados.proximaFolga.info.feriado.nome} (${dados.proximaFolga.info.rotuloFeriado})`,
        }),
      );
    }
  } else {
    filhosProximaFolga.push(
      criarEl("p", { className: "texto-suave", text: dados.mensagemSemProximaFolga }),
    );
  }

  const cardProximaFolga = criarEl(
    "section",
    { className: "card inicio-card-kpi", attrs: { "aria-label": "Próxima folga" } },
    filhosProximaFolga,
  );

  const filhosResumoMes = [
    criarEl("h2", { className: "titulo-secao", text: dados.resumoMes.nomeMes }),
    criarEl("div", { className: "kpi-par" }, [
      criarEl("div", { className: "kpi-item" }, [
        criarEl("span", {
          className: "kpi-numero kpi-verde",
          text: String(dados.resumoMes.totalFolgas),
        }),
        criarEl("span", {
          className: "kpi-rotulo",
          text: dados.resumoMes.parcial
            ? dados.resumoMes.totalFolgas === 1
              ? "Folga no período"
              : "Folgas no período"
            : dados.resumoMes.totalFolgas === 1
              ? "Folga no mês"
              : "Folgas no mês",
        }),
      ]),
      criarEl("div", { className: "kpi-item" }, [
        criarEl("span", {
          className: "kpi-numero kpi-amarelo",
          text: String(dados.resumoMes.totalDomingosTrabalhados),
        }),
        criarEl("span", {
          className: "kpi-rotulo",
          text:
            dados.resumoMes.totalDomingosTrabalhados === 1
              ? "Domingo trabalhado"
              : "Domingos trabalhados",
        }),
      ]),
    ]),
  ];

  if (dados.resumoMes.notaParcial) {
    filhosResumoMes.push(
      criarEl("p", { className: "inicio-nota", text: dados.resumoMes.notaParcial }),
    );
  }

  const cardResumoMes = criarEl(
    "section",
    { className: "card inicio-card-kpi", attrs: { "aria-label": `Indicadores de ${dados.resumoMes.nomeMes}` } },
    filhosResumoMes,
  );

  const gradeIndicadores = criarEl("div", { className: "inicio-grade-kpis" }, [
    cardProximaFolga,
    cardResumoMes,
  ]);

  // 3. Próximos 7 dias (hoje + 6 dias)
  const lista7 = criarEl("ul", { className: "lista-proximos-dias" });

  for (const item of dados.proximos7) {
    const btnDia = criarEl(
      "button",
      {
        className: item.ehHoje
          ? `proximo-dia-btn ${item.visual.classeSituacao} eh-hoje`
          : `proximo-dia-btn ${item.visual.classeSituacao}`,
        attrs: {
          type: "button",
          "aria-label": item.visual.ariaLabel,
        },
      },
      [
        criarEl("div", { className: "proximo-dia-data" }, [
          criarEl("span", {
            className: "proximo-dia-semana",
            text: item.ehHoje ? `Hoje · ${item.diaSemanaCurto}` : item.diaSemanaCurto,
          }),
          criarEl("span", { className: "proximo-dia-num", text: item.dataCurta }),
        ]),
        criarEl("div", { className: "proximo-dia-info" }, [
          criarEl("span", { className: "proximo-dia-situacao", text: item.situacaoTexto }),
          item.feriadoTexto
            ? criarEl("span", { className: "proximo-dia-feriado", text: item.feriadoTexto })
            : null,
          item.info.excecao
            ? criarEl("span", { className: "proximo-dia-excecao", text: "Exceção pessoal" })
            : null,
        ]),
        criarEl(
          "div",
          { className: "proximo-dia-badges", attrs: { "aria-hidden": "true" } },
          item.visual.marcadores.map((m) =>
            criarEl("span", { className: `cal-badge ${m.classe}`, text: m.codigo }),
          ),
        ),
      ],
    );

    btnDia.addEventListener("click", () => {
      if (dialogoDetalhes) {
        abrirModalDetalhes(dialogoDetalhes, item.info, grupo, onAbrirExcecao);
      }
    });

    lista7.append(criarEl("li", {}, [btnDia]));
  }

  const cabecalhoProximos = criarEl("div", { className: "inicio-secao-topo" }, [
    criarEl("h2", { className: "titulo-secao", text: "Próximos 7 dias" }),
    typeof onIrParaCalendario === "function"
      ? (() => {
          const btnVerCal = criarEl("button", {
            className: "btn btn-secundario btn-compacto",
            text: "Ver calendário",
            attrs: { type: "button" },
          });
          btnVerCal.addEventListener("click", onIrParaCalendario);
          return btnVerCal;
        })()
      : null,
  ]);

  const cardProximos7 = criarEl(
    "section",
    { className: "card", attrs: { "aria-label": "Próximos 7 dias" } },
    [cabecalhoProximos, lista7],
  );

  container.append(cardHoje, gradeIndicadores, cardProximos7);
}
