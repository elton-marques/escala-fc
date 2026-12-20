import {
  calcularProximosDias,
  calcularResumoMensal,
  diferencaDias,
  encontrarProximaFolga,
  resolverDia,
  somarDias,
} from "../motor.js";
import {
  NOMES_DIAS_SEMANA_CURTOS,
  NOMES_MESES,
  criarEl,
  formatarDataAmigavel,
  formatarDataBR,
  formatarDataExtenso,
} from "../ui.js";
import { abrirModalDetalhes, descreverVisualDia } from "./calendario.js";
import { HORARIOS_ATIVOS, descreverCicloGrupo } from "./config.js";

function contarFolgasConsecutivas(dataInicioISO, grupo, feriados, excecoesGrupo, limite = 14) {
  let total = 0;
  for (let offset = 0; offset < limite; offset += 1) {
    const dataAtual = offset === 0 ? dataInicioISO : somarDias(dataInicioISO, offset);
    const info = resolverDia(dataAtual, grupo, feriados, excecoesGrupo);
    if (info.situacao === "folga") {
      total += 1;
    } else {
      break;
    }
  }
  return total;
}

function criarChevron() {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "inicio-chevron");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svgNS, "path");
  path.setAttribute("d", "M6 3.5L10.5 8L6 12.5");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.6");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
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
    const diasConsecutivos = contarFolgasConsecutivas(
      proximaFolgaInfo.data,
      grupo,
      feriados,
      excecoesGrupo,
    );
    proximaFolga = {
      info: proximaFolgaInfo,
      diasRestantes,
      diasConsecutivos,
      textoRelativo: textoDiasRestantes(diasRestantes),
      textoData: formatarDataBR(proximaFolgaInfo.data),
      textoExtenso: formatarDataExtenso(proximaFolgaInfo.data),
      textoAmigavel: formatarDataAmigavel(proximaFolgaInfo.data, anoHoje),
      textoSequencia: diasConsecutivos >= 2 ? `${diasConsecutivos} dias seguidos` : null,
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
    const mesFormatado = String(mesHoje).padStart(2, "0");
    const inicioDia = String(resumoMes.primeiroDiaComEscala).padStart(2, "0");
    const fimDia = String(resumoMes.ultimoDiaComEscala).padStart(2, "0");
    if (resumoMes.primeiroDiaComEscala > 1 && resumoMes.ultimoDiaComEscala === resumoMes.totalDias) {
      notaParcial = `Desde ${inicioDia}/${mesFormatado} (início da escala)`;
    } else if (resumoMes.primeiroDiaComEscala === 1 && resumoMes.ultimoDiaComEscala < resumoMes.totalDias) {
      notaParcial = `Até ${fimDia}/${mesFormatado} (escala confirmada)`;
    } else {
      notaParcial = `De ${inicioDia}/${mesFormatado} a ${fimDia}/${mesFormatado} (escala vigente)`;
    }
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
      dataAmigavel: formatarDataAmigavel(dataHojeISO, anoHoje),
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
      feriadoTexto: hoje.feriado ? `${hoje.feriado.nome} (${hoje.rotuloFeriado})` : null,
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
  const botaoStatusHoje = criarEl(
    "button",
    {
      className: `inicio-status-destaque ${dados.hoje.visual.classeSituacao}`,
      attrs: {
        type: "button",
        "aria-label": `${dados.hoje.visual.ariaLabel}. Abrir detalhes do dia`,
      },
    },
    [
      criarEl("span", { className: "inicio-status-cabecalho" }, [
        criarEl("span", { className: "inicio-status-etiqueta", text: "Hoje" }),
        dados.hoje.semanaTexto
          ? criarEl("span", { className: "inicio-status-ciclo", text: dados.hoje.semanaTexto })
          : null,
      ]),
      criarEl("span", { className: "inicio-status-linha" }, [
        criarEl("span", { className: "inicio-status-principal" }, [
          criarEl("span", { className: "inicio-status-titulo", text: dados.hoje.situacaoTexto }),
          criarEl("span", { className: "inicio-status-data", text: dados.hoje.dataAmigavel }),
        ]),
        criarChevron(),
      ]),
      HORARIOS_ATIVOS && dados.hoje.horarioTexto
        ? criarEl("span", {
            className: "inicio-horario",
            text: `${dados.hoje.horarioTexto} · ${dados.hoje.intervaloTexto}`,
          })
        : null,
      dados.hoje.info.origem === "feriado_loja_fechada"
        ? criarEl("span", {
            className: "inicio-nota",
            text: "Folga por feriado confirmado de loja fechada.",
          })
        : null,
      dados.hoje.info.origem === "excecao"
        ? criarEl("span", {
            className: "inicio-nota",
            text: "Definido por exceção pessoal cadastrada neste aparelho.",
          })
        : null,
      dados.hoje.notaVigenciaParcial
        ? criarEl("span", {
            className: "inicio-nota",
            text: dados.hoje.notaVigenciaParcial,
          })
        : null,
    ],
  );

  botaoStatusHoje.addEventListener("click", () => {
    if (dialogoDetalhes) {
      abrirModalDetalhes(dialogoDetalhes, dados.hoje.info, grupo, {
        onVerNoCalendario: onIrParaCalendario,
      });
    }
  });

  const filhosHoje = [
    criarEl("h2", { className: "sr-only", text: "Situação de hoje" }),
    botaoStatusHoje,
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
      criarEl("div", { className: "kpi-destaque-bloco" }, [
        criarEl("p", { className: "kpi-destaque", text: dados.proximaFolga.textoRelativo }),
        criarEl("p", { className: "kpi-subtitulo", text: dados.proximaFolga.textoAmigavel }),
        dados.proximaFolga.textoSequencia
          ? criarEl("p", { className: "kpi-meta", text: dados.proximaFolga.textoSequencia })
          : null,
      ]),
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
    criarEl("div", { className: "kpi-topo" }, [
      criarEl("h2", { className: "titulo-secao", text: dados.resumoMes.nomeMes }),
      dados.resumoMes.parcial
        ? criarEl("span", { className: "kpi-tag-parcial", text: "Parcial" })
        : null,
    ]),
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
      criarEl("p", { className: "kpi-meta", text: dados.resumoMes.notaParcial }),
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
        criarEl("span", { className: "proximo-dia-data" }, [
          criarEl("span", {
            className: "proximo-dia-semana",
            text: item.diaSemanaCurto,
          }),
          criarEl("span", { className: "proximo-dia-num", text: item.dataCurta }),
        ]),
        criarEl("span", { className: "proximo-dia-info" }, [
          criarEl("span", { className: "proximo-dia-linha-titulo" }, [
            criarEl("span", { className: "proximo-dia-situacao", text: item.situacaoTexto }),
            item.ehHoje
              ? criarEl("span", { className: "proximo-dia-tag-hoje", text: "Hoje" })
              : null,
          ]),
          item.feriadoTexto
            ? criarEl("span", { className: "proximo-dia-feriado", text: item.feriadoTexto })
            : null,
          item.info.excecao
            ? criarEl("span", { className: "proximo-dia-excecao", text: "Exceção pessoal" })
            : null,
        ]),
        criarChevron(),
      ],
    );

    btnDia.addEventListener("click", () => {
      if (dialogoDetalhes) {
        abrirModalDetalhes(dialogoDetalhes, item.info, grupo, {
          onVerNoCalendario: onIrParaCalendario,
        });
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

  // 4. Resumo recolhível do ciclo completo do grupo
  const infoCiclo = descreverCicloGrupo(grupo);
  let cardCiclo = null;
  if (infoCiclo) {
    const semanaAtual = dados.hoje.info.semanaCiclo;
    const itensCiclo = infoCiclo.semanas.map((sem) => {
      const ehAtual = !infoCiclo.ehFixa && semanaAtual === sem.numero;
      return criarEl("li", { className: ehAtual ? "ciclo-item ciclo-item-atual" : "ciclo-item" }, [
        criarEl("span", { className: "ciclo-semana" }, [
          criarEl("span", { text: infoCiclo.ehFixa ? "Toda semana" : `Semana ${sem.numero}` }),
          ehAtual ? criarEl("span", { className: "proximo-dia-tag-hoje", text: "Atual" }) : null,
        ]),
        criarEl("span", { className: "ciclo-folgas", text: sem.folgasTexto }),
      ]);
    });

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

    const resumoSub = infoCiclo.ehFixa
      ? `Grupo ${grupo.nome} · Folga fixa semanal`
      : `Grupo ${grupo.nome} · Ciclo de ${infoCiclo.totalSemanas} semanas`;

    cardCiclo = criarEl(
      "section",
      { className: "card inicio-card-ciclo", attrs: { "aria-label": "Ciclo completo do grupo" } },
      [
        criarEl("details", { className: "acordeao-legal acordeao-card-unico" }, [
          criarEl("summary", { className: "acordeao-titulo" }, [
            criarEl("span", { className: "acordeao-titulo-texto" }, [
              criarEl("span", { className: "acordeao-titulo-principal", text: "Ver ciclo completo" }),
              criarEl("span", { className: "acordeao-titulo-sub", text: resumoSub }),
            ]),
          ]),
          criarEl("ul", { className: "lista-ciclo" }, itensCiclo),
          notaVigenciaCiclo,
        ]),
      ],
    );
  }

  const secoesInicio = [cardHoje, gradeIndicadores, cardProximos7];
  if (cardCiclo) secoesInicio.push(cardCiclo);
  container.append(...secoesInicio);
}
