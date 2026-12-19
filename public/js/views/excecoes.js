import { listarDatasNoPeriodo, resolverDia } from "../motor.js";
import {
  MAX_OBS_LENGTH,
  detectarConflitosPeriodo,
  encontrarParceiroTroca,
} from "../storage.js";
import { formatarDataBR } from "./calendario.js";

const TROCA_FOLGA_ATIVA = false;

const OPCOES_TIPO = Object.freeze([
  { valor: "folga_banco_horas", rotulo: "Folga de banco de horas" },
  { valor: "folga_feriado", rotulo: "Folga de feriado" },
  { valor: "folga_extra", rotulo: "Folga extra" },
  { valor: "trabalho_extra", rotulo: "Trabalho extra" },
  { valor: "ferias", rotulo: "Férias" },
  { valor: "afastamento", rotulo: "Afastamento" },
]);

const ROTULOS_TIPO = Object.freeze({
  folga_banco_horas: "Folga de banco de horas",
  folga_feriado: "Folga de feriado",
  folga_extra: "Folga extra",
  trabalho_extra: "Trabalho extra",
  ferias: "Férias",
  afastamento: "Afastamento",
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

/**
 * Organiza as exceções do grupo por data crescente, enriquecendo com parceiro de troca.
 */
export function listarExcecoesOrdenadas(excecoesGrupo = {}) {
  return Object.entries(excecoesGrupo)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([data, registro]) => {
      const parceiro = registro.trocaId
        ? encontrarParceiroTroca(excecoesGrupo, data, registro.trocaId)
        : null;
      return {
        data,
        ...registro,
        parceiroData: parceiro ? parceiro.data : null,
      };
    });
}

/**
 * Renderiza a tela de Exceções, Períodos e Troca de Folga.
 */
export function renderExcecoes(container, contexto) {
  const {
    grupo,
    feriados,
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    estadoTela,
    onAtualizarEstadoTela,
    onSalvarPeriodo,
    onCriarTroca,
    onEditarTroca,
    onRemoverExcecao,
  } = contexto;

  container.replaceChildren();

  const excecoesGrupo = (dadosLocais.excecoes && dadosLocais.excecoes[grupo.id]) || {};
  const modo = TROCA_FOLGA_ATIVA ? estadoTela.modo || "excecao" : "excecao";

  // Bloqueio por dados corrompidos
  if (dadosBloqueados) {
    container.append(
      criarEl("section", { className: "card card-alerta", attrs: { role: "alert" } }, [
        criarEl("h2", { className: "titulo-secao", text: "Edição temporariamente bloqueada" }),
        criarEl("p", {
          className: "texto-suave",
          text: "Existem dados locais corrompidos ou incompatíveis. Para evitar perda acidental, acesse Configurações para importar um backup válido ou apagar os dados locais.",
        }),
      ]),
    );
  }

  // Feedback de sucesso/erro
  if (estadoTela.mensagem) {
    container.append(
      criarEl(
        "div",
        {
          className:
            estadoTela.tipoMensagem === "erro"
              ? "feedback-inline erro"
              : "feedback-inline sucesso",
          attrs: { role: "status", "aria-live": "polite" },
        },
        [criarEl("span", { text: estadoTela.mensagem })],
      ),
    );
  }

  // Alternador: Exceção/Período vs Trocar folga
  const btnModoExcecao = criarEl("button", {
    className: "cal-alternador-btn",
    text: "Exceção / Período",
    attrs: {
      type: "button",
      "aria-pressed": modo === "excecao" ? "true" : "false",
    },
  });
  btnModoExcecao.addEventListener("click", () => {
    onAtualizarEstadoTela({
      modo: "excecao",
      trocaEmEdicao: null,
      conflitoPendente: null,
      remocaoPendente: null,
      mensagem: null,
    });
  });

  const btnModoTroca = criarEl("button", {
    className: "cal-alternador-btn",
    text: "Trocar folga",
    attrs: {
      type: "button",
      "aria-pressed": modo === "troca" ? "true" : "false",
    },
  });
  btnModoTroca.addEventListener("click", () => {
    onAtualizarEstadoTela({
      modo: "troca",
      conflitoPendente: null,
      remocaoPendente: null,
      mensagem: null,
    });
  });

  const cardFormulario = criarEl("section", { className: "card form-card" });
  if (TROCA_FOLGA_ATIVA) {
    cardFormulario.append(
      criarEl(
        "div",
        { className: "cal-alternador alternador-cheio", attrs: { role: "group", "aria-label": "Tipo de cadastro" } },
        [btnModoExcecao, btnModoTroca],
      ),
    );
  }

  if (modo === "excecao") {
    renderFormularioExcecao(cardFormulario, {
      grupo,
      feriados,
      dadosLocais,
      dadosBloqueados,
      dataHojeISO,
      estadoTela,
      onAtualizarEstadoTela,
      onSalvarPeriodo,
    });
  } else {
    renderFormularioTroca(cardFormulario, {
      grupo,
      feriados,
      excecoesGrupo,
      dadosBloqueados,
      dataHojeISO,
      estadoTela,
      onAtualizarEstadoTela,
      onCriarTroca,
      onEditarTroca,
    });
  }

  // Lista de exceções cadastradas
  const listaOrdenada = listarExcecoesOrdenadas(excecoesGrupo);
  const cardLista = criarEl("section", {
    className: "card",
    attrs: { "aria-label": "Exceções cadastradas" },
  });

  cardLista.append(
    criarEl("h2", {
      className: "titulo-secao",
      text: `Exceções cadastradas (${listaOrdenada.length})`,
    }),
  );

  if (estadoTela.remocaoPendente) {
    const alvo = estadoTela.remocaoPendente;
    const textoConfirmacao = alvo.parceiroData
      ? `Remover a exceção de ${formatarDataBR(alvo.data)} também removerá o par vinculado desta troca em ${formatarDataBR(alvo.parceiroData)}. Deseja continuar?`
      : `Deseja remover a exceção (${ROTULOS_TIPO[alvo.tipo] || alvo.tipo}) de ${formatarDataBR(alvo.data)}?`;

    const btnConfirmarRemocao = criarEl("button", {
      className: "btn btn-perigo",
      text: "Confirmar remoção",
      attrs: { type: "button" },
    });
    btnConfirmarRemocao.addEventListener("click", () => {
      onRemoverExcecao(alvo.data);
    });

    const btnCancelarRemocao = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar",
      attrs: { type: "button" },
    });
    btnCancelarRemocao.addEventListener("click", () => {
      onAtualizarEstadoTela({ remocaoPendente: null });
    });

    cardLista.append(
      criarEl("div", { className: "caixa-confirmacao", attrs: { role: "alert" } }, [
        criarEl("p", { className: "caixa-confirmacao-texto", text: textoConfirmacao }),
        criarEl("div", { className: "acoes-linha" }, [btnCancelarRemocao, btnConfirmarRemocao]),
      ]),
    );
  }

  if (listaOrdenada.length === 0) {
    cardLista.append(
      criarEl("p", {
        className: "texto-suave",
        text: "Nenhuma exceção pessoal registrada para este grupo.",
      }),
    );
  } else {
    const ul = criarEl("ul", { className: "lista-excecoes" });

    for (const item of listaOrdenada) {
      const btnEditar = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: item.trocaId ? "Editar troca" : "Editar",
        attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
      });
      btnEditar.addEventListener("click", () => {
        if (item.trocaId && item.parceiroData) {
          const dataFolga = item.tipo === "trabalho_extra" ? item.data : item.parceiroData;
          const dataTrabalho = item.tipo === "folga_extra" ? item.data : item.parceiroData;
          onAtualizarEstadoTela({
            modo: "troca",
            trocaEmEdicao: item.trocaId,
            trocaDataFolga: dataFolga,
            trocaDataTrabalho: dataTrabalho,
            trocaObs: item.obs || "",
            conflitoPendente: null,
            remocaoPendente: null,
            mensagem: null,
          });
        } else {
          onAtualizarEstadoTela({
            modo: "excecao",
            dataInicio: item.data,
            usarPeriodo: false,
            dataFim: item.data,
            tipo: item.tipo,
            obs: item.obs || "",
            conflitoPendente: null,
            remocaoPendente: null,
            mensagem: null,
          });
        }
      });

      const btnRemover = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Remover",
        attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
      });
      btnRemover.addEventListener("click", () => {
        onAtualizarEstadoTela({ remocaoPendente: item, mensagem: null });
      });

      const detalhes = [
        criarEl("div", { className: "excecao-topo" }, [
          criarEl("span", { className: "excecao-data", text: formatarDataBR(item.data) }),
          criarEl("span", {
            className: `excecao-tag tipo-${item.tipo}`,
            text: ROTULOS_TIPO[item.tipo] || item.tipo,
          }),
        ]),
      ];

      if (item.trocaId && item.parceiroData) {
        detalhes.push(
          criarEl("p", {
            className: "excecao-meta",
            text: `Troca de folga vinculada com ${formatarDataBR(item.parceiroData)}`,
          }),
        );
      }

      if (item.obs) {
        detalhes.push(criarEl("p", { className: "excecao-obs", text: item.obs }));
      }

      ul.append(
        criarEl("li", { className: "excecao-item" }, [
          criarEl("div", { className: "excecao-corpo" }, detalhes),
          criarEl("div", { className: "excecao-acoes" }, [btnEditar, btnRemover]),
        ]),
      );
    }

    cardLista.append(ul);
  }

  container.append(cardFormulario, cardLista);
}

function renderFormularioExcecao(card, ctx) {
  const {
    feriados,
    dadosLocais,
    grupo,
    dadosBloqueados,
    dataHojeISO,
    estadoTela,
    onAtualizarEstadoTela,
    onSalvarPeriodo,
  } = ctx;

  const dataInicio = estadoTela.dataInicio || dataHojeISO;
  const usarPeriodo = Boolean(estadoTela.usarPeriodo);
  const dataFim = estadoTela.dataFim || dataInicio;
  const tipo = estadoTela.tipo || "folga_extra";
  const obs = estadoTela.obs || "";

  const form = criarEl("form", { className: "formulario" });

  form.append(
    criarEl("p", {
      className: "texto-suave",
      text: "Registre uma folga extra, trabalho extra, férias ou afastamento em uma data ou período.",
    }),
  );

  // Tipo
  const selectTipo = criarEl(
    "select",
    { className: "campo-input", attrs: { id: "exc-tipo", name: "tipo" } },
    OPCOES_TIPO.map((op) => {
      const option = criarEl("option", { text: op.rotulo, attrs: { value: op.valor } });
      if (op.valor === tipo) option.selected = true;
      return option;
    }),
  );
  selectTipo.addEventListener("change", () => {
    onAtualizarEstadoTela({ tipo: selectTipo.value, conflitoPendente: null });
  });

  // Data inicial
  const inputInicio = criarEl("input", {
    className: "campo-input",
    attrs: { id: "exc-data-inicio", type: "date", value: dataInicio, required: "" },
  });
  inputInicio.addEventListener("change", () => {
    const novoInicio = inputInicio.value;
    const novoFim = estadoTela.dataFim && estadoTela.dataFim >= novoInicio ? estadoTela.dataFim : novoInicio;
    onAtualizarEstadoTela({ dataInicio: novoInicio, dataFim: novoFim, conflitoPendente: null });
  });

  // Toggle de período
  const checkPeriodo = criarEl("input", {
    attrs: { id: "exc-usar-periodo", type: "checkbox" },
  });
  checkPeriodo.checked = usarPeriodo;
  checkPeriodo.addEventListener("change", () => {
    onAtualizarEstadoTela({
      usarPeriodo: checkPeriodo.checked,
      dataFim: checkPeriodo.checked ? dataFim : dataInicio,
      conflitoPendente: null,
    });
  });

  const labelPeriodo = criarEl("label", { className: "campo-check" }, [
    checkPeriodo,
    criarEl("span", { text: "Aplicar a um período (vários dias)" }),
  ]);

  // Data final (se período ativo)
  let blocoFim = null;
  if (usarPeriodo) {
    const inputFim = criarEl("input", {
      className: "campo-input",
      attrs: { id: "exc-data-fim", type: "date", value: dataFim, min: dataInicio, required: "" },
    });
    inputFim.addEventListener("change", () => {
      onAtualizarEstadoTela({ dataFim: inputFim.value, conflitoPendente: null });
    });
    blocoFim = criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", { className: "campo-rotulo", text: "Data final", attrs: { for: "exc-data-fim" } }),
      inputFim,
    ]);
  }

  // Observação
  const contadorObs = criarEl("span", {
    className: "campo-ajuda",
    text: `${obs.length}/${MAX_OBS_LENGTH} caracteres (opcional)`,
  });

  const textareaObs = criarEl("textarea", {
    className: "campo-input campo-textarea",
    attrs: {
      id: "exc-obs",
      rows: "2",
      maxlength: String(MAX_OBS_LENGTH),
      placeholder: "Ex.: Compensação de feriado, atestado, férias...",
    },
  });
  textareaObs.value = obs;
  textareaObs.addEventListener("input", () => {
    estadoTela.obs = textareaObs.value;
    contadorObs.textContent = `${textareaObs.value.length}/${MAX_OBS_LENGTH} caracteres (opcional)`;
  });

  // Alerta de loja fechada se trabalho_extra envolver feriado de loja fechada
  let alertaFeriado = null;
  if (tipo === "trabalho_extra" && dataInicio) {
    try {
      const datas = listarDatasNoPeriodo(dataInicio, usarPeriodo ? dataFim : dataInicio);
      const datasLojaFechada = datas.filter(
        (d) => feriados[d] && feriados[d].status === "loja_fechada",
      );
      if (datasLojaFechada.length > 0) {
        const listaFmt = datasLojaFechada
          .map((d) => `${formatarDataBR(d)} (${feriados[d].nome}${feriados[d].previsto ? " - previsto" : ""})`)
          .join(", ");
        alertaFeriado = criarEl("div", { className: "detalhes-bloco alerta", attrs: { role: "alert" } }, [
          criarEl("span", { className: "detalhes-rotulo", text: "Atenção sobre feriado" }),
          criarEl("p", {
            className: "detalhes-nota",
            text: `Trabalho extra em data marcada como loja fechada: ${listaFmt}. O registro pessoal prevalece no app, mas não confirma funcionamento da loja.`,
          }),
        ]);
      }
    } catch {
      // Datas incompletas durante edição
    }
  }

  form.append(
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", { className: "campo-rotulo", text: "Tipo de exceção", attrs: { for: "exc-tipo" } }),
      selectTipo,
    ]),
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", {
        className: "campo-rotulo",
        text: usarPeriodo ? "Data inicial" : "Data",
        attrs: { for: "exc-data-inicio" },
      }),
      inputInicio,
    ]),
    labelPeriodo,
  );

  if (blocoFim) {
    form.append(blocoFim);
  }

  form.append(
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", { className: "campo-rotulo", text: "Observação", attrs: { for: "exc-obs" } }),
      textareaObs,
      contadorObs,
    ]),
  );

  if (alertaFeriado) {
    form.append(alertaFeriado);
  }

  // Caixa de confirmação de conflito antes de sobrescrever
  if (estadoTela.conflitoPendente) {
    const { conflitos } = estadoTela.conflitoPendente;
    const itensConflito = conflitos.map((c) => {
      const base = `${formatarDataBR(c.data)} (${ROTULOS_TIPO[c.excecao.tipo] || c.excecao.tipo})`;
      if (c.parceiroTrocaData) {
        return `${base} (faz parte de uma troca; o par em ${formatarDataBR(c.parceiroTrocaData)} também será removido)`;
      }
      return base;
    });

    const btnConfirmar = criarEl("button", {
      className: "btn btn-primario",
      text: "Substituir e salvar",
      attrs: { type: "button" },
    });
    btnConfirmar.addEventListener("click", () => {
      onSalvarPeriodo({
        inicioISO: dataInicio,
        fimISO: usarPeriodo ? dataFim : dataInicio,
        tipo,
        obs: textareaObs.value,
        confirmarSubstituicao: true,
      });
    });

    const btnCancelar = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar",
      attrs: { type: "button" },
    });
    btnCancelar.addEventListener("click", () => {
      onAtualizarEstadoTela({ conflitoPendente: null });
    });

    form.append(
      criarEl("div", { className: "caixa-confirmacao", attrs: { role: "alert" } }, [
        criarEl("p", {
          className: "caixa-confirmacao-texto",
          text: "Já existem exceções cadastradas nas datas abaixo. Confirme para substituir:",
        }),
        criarEl(
          "ul",
          { className: "lista-conflitos" },
          itensConflito.map((txt) => criarEl("li", { text: txt })),
        ),
        criarEl("div", { className: "acoes-linha" }, [btnCancelar, btnConfirmar]),
      ]),
    );
  } else {
    const btnSalvar = criarEl("button", {
      className: "btn btn-primario",
      text: usarPeriodo ? "Salvar período" : "Salvar exceção",
      attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
    });
    form.append(criarEl("div", { className: "acoes-linha" }, [btnSalvar]));
  }

  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;

    const fimEfetivo = usarPeriodo ? dataFim : dataInicio;
    try {
      const { conflitos } = detectarConflitosPeriodo(dadosLocais, grupo.id, dataInicio, fimEfetivo);
      if (conflitos.length > 0) {
        onAtualizarEstadoTela({
          conflitoPendente: { conflitos },
          obs: textareaObs.value,
          mensagem: null,
        });
        return;
      }
      onSalvarPeriodo({
        inicioISO: dataInicio,
        fimISO: fimEfetivo,
        tipo,
        obs: textareaObs.value,
        confirmarSubstituicao: false,
      });
    } catch (erro) {
      onAtualizarEstadoTela({
        mensagem: erro instanceof Error ? erro.message : "Erro ao validar datas.",
        tipoMensagem: "erro",
      });
    }
  });

  card.append(form);
}

function descreverSituacaoAtual(dataISO, grupo, feriados, excecoesGrupo) {
  if (!dataISO) return null;
  try {
    const info = resolverDia(dataISO, grupo, feriados, excecoesGrupo);
    const mapa = {
      folga: "Folga",
      trabalho: "Trabalha",
      ferias: "Férias",
      afastamento: "Afastamento",
      sem_escala: "Sem escala",
    };
    const base = `Situação atual: ${mapa[info.situacao] || info.situacao}`;
    if (info.excecao) {
      return `${base} (já possui exceção cadastrada)`;
    }
    return base;
  } catch {
    return null;
  }
}

function renderFormularioTroca(card, ctx) {
  const {
    grupo,
    feriados,
    excecoesGrupo,
    dadosBloqueados,
    dataHojeISO,
    estadoTela,
    onAtualizarEstadoTela,
    onCriarTroca,
    onEditarTroca,
  } = ctx;

  const emEdicao = Boolean(estadoTela.trocaEmEdicao);
  const dataFolga = estadoTela.trocaDataFolga || dataHojeISO;
  const dataTrabalho = estadoTela.trocaDataTrabalho || "";
  const obs = estadoTela.trocaObs || "";

  const form = criarEl("form", { className: "formulario" });

  form.append(
    criarEl("p", {
      className: "texto-suave",
      text: emEdicao
        ? "Editando os dois lados da troca de folga como uma única operação."
        : "Troque um dia que seria folga por um dia que seria trabalho. Os dois registros ficam vinculados.",
    }),
  );

  const inputFolga = criarEl("input", {
    className: "campo-input",
    attrs: { id: "troca-folga", type: "date", value: dataFolga, required: "" },
  });
  inputFolga.addEventListener("change", () => {
    onAtualizarEstadoTela({ trocaDataFolga: inputFolga.value, mensagem: null });
  });

  const inputTrabalho = criarEl("input", {
    className: "campo-input",
    attrs: { id: "troca-trabalho", type: "date", value: dataTrabalho, required: "" },
  });
  inputTrabalho.addEventListener("change", () => {
    onAtualizarEstadoTela({ trocaDataTrabalho: inputTrabalho.value, mensagem: null });
  });

  const contadorObs = criarEl("span", {
    className: "campo-ajuda",
    text: `${obs.length}/${MAX_OBS_LENGTH} caracteres (opcional)`,
  });

  const textareaObs = criarEl("textarea", {
    className: "campo-input campo-textarea",
    attrs: {
      id: "troca-obs",
      rows: "2",
      maxlength: String(MAX_OBS_LENGTH),
      placeholder: "Ex.: Troca combinada com a liderança...",
    },
  });
  textareaObs.value = obs;
  textareaObs.addEventListener("input", () => {
    estadoTela.trocaObs = textareaObs.value;
    contadorObs.textContent = `${textareaObs.value.length}/${MAX_OBS_LENGTH} caracteres (opcional)`;
  });

  // Alerta de feriado envolvendo qualquer uma das duas datas
  const alertasFeriado = [];
  for (const dataCand of [dataFolga, dataTrabalho]) {
    if (dataCand && feriados[dataCand]) {
      const f = feriados[dataCand];
      const ehLojaFechada = f.status === "loja_fechada";
      alertasFeriado.push(
        `${formatarDataBR(dataCand)} é feriado (${f.nome}${f.previsto ? " - previsto" : ""}${ehLojaFechada ? ", loja fechada" : ""}).`,
      );
    }
  }

  const ajudaFolga = !emEdicao
    ? descreverSituacaoAtual(dataFolga, grupo, feriados, excecoesGrupo)
    : null;
  const ajudaTrabalho = !emEdicao
    ? descreverSituacaoAtual(dataTrabalho, grupo, feriados, excecoesGrupo)
    : null;

  form.append(
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", {
        className: "campo-rotulo",
        text: "1. Folga que você vai trabalhar",
        attrs: { for: "troca-folga" },
      }),
      inputFolga,
      ajudaFolga ? criarEl("span", { className: "campo-ajuda", text: ajudaFolga }) : null,
    ]),
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", {
        className: "campo-rotulo",
        text: "2. Dia de trabalho que vai virar folga",
        attrs: { for: "troca-trabalho" },
      }),
      inputTrabalho,
      ajudaTrabalho ? criarEl("span", { className: "campo-ajuda", text: ajudaTrabalho }) : null,
    ]),
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", { className: "campo-rotulo", text: "Observação", attrs: { for: "troca-obs" } }),
      textareaObs,
      contadorObs,
    ]),
  );

  if (alertasFeriado.length > 0) {
    form.append(
      criarEl("div", { className: "detalhes-bloco alerta", attrs: { role: "alert" } }, [
        criarEl("span", { className: "detalhes-rotulo", text: "Atenção: troca envolve feriado" }),
        criarEl("p", {
          className: "detalhes-nota",
          text: `${alertasFeriado.join(" ")} O registro pessoal não confirma funcionamento da loja.`,
        }),
      ]),
    );
  }

  const botoes = [];
  if (emEdicao) {
    const btnCancelarEdicao = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar edição",
      attrs: { type: "button" },
    });
    btnCancelarEdicao.addEventListener("click", () => {
      onAtualizarEstadoTela({
        trocaEmEdicao: null,
        trocaDataFolga: dataHojeISO,
        trocaDataTrabalho: "",
        trocaObs: "",
        mensagem: null,
      });
    });
    botoes.push(btnCancelarEdicao);
  }

  botoes.push(
    criarEl("button", {
      className: "btn btn-primario",
      text: emEdicao ? "Salvar troca editada" : "Registrar troca de folga",
      attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
    }),
  );

  form.append(criarEl("div", { className: "acoes-linha" }, botoes));

  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;

    if (emEdicao) {
      onEditarTroca({
        trocaId: estadoTela.trocaEmEdicao,
        novaDataFolga: dataFolga,
        novaDataTrabalho: dataTrabalho,
        obs: textareaObs.value,
      });
    } else {
      onCriarTroca({
        dataFolga,
        dataTrabalho,
        obs: textareaObs.value,
      });
    }
  });

  card.append(form);
}
