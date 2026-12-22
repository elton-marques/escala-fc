import { listarDatasNoPeriodo, resolverDia, somarDias } from "../motor.js";
import {
  MAX_OBS_LENGTH,
  detectarConflitosPeriodo,
  encontrarParceiroTroca,
} from "../storage.js";
import { ROTULOS_EXCECAO, criarEl, formatarDataBR } from "../ui.js";

const TROCA_FOLGA_ATIVA = true;
const ultimoModoPorContainer = new WeakMap();

function prefereMovimentoReduzido() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const OPCOES_TIPO = Object.freeze([
  { valor: "folga_banco_horas", rotulo: "Folga de banco de horas" },
  { valor: "folga_feriado", rotulo: "Folga de feriado" },
  { valor: "folga_extra", rotulo: "Folga extra" },
  { valor: "trabalho_extra", rotulo: "Trabalho extra" },
  { valor: "ferias", rotulo: "Férias" },
  { valor: "afastamento", rotulo: "Afastamento" },
]);

const ROTULOS_TIPO = ROTULOS_EXCECAO;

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
 * Agrupa datas consecutivas com mesmo tipo e observação (sem trocaId) em um único item de período.
 * Trocas de folga permanecem individuais para manter o vínculo visível.
 */
export function agruparExcecoesPorPeriodo(excecoesOrdenadas = []) {
  const grupos = [];

  for (const item of excecoesOrdenadas) {
    const anterior = grupos.length > 0 ? grupos[grupos.length - 1] : null;
    const podeAgrupar =
      anterior &&
      !item.trocaId &&
      !anterior.trocaId &&
      item.tipo === anterior.tipo &&
      (item.obs || "") === (anterior.obs || "") &&
      somarDias(anterior.dataFim, 1) === item.data;

    if (podeAgrupar) {
      anterior.dataFim = item.data;
      anterior.datas.push(item.data);
    } else {
      grupos.push({
        dataInicio: item.data,
        dataFim: item.data,
        datas: [item.data],
        tipo: item.tipo,
        obs: item.obs || "",
        trocaId: item.trocaId || null,
        parceiroData: item.parceiroData || null,
      });
    }
  }

  return grupos;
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
    onRemoverPeriodo = null,
  } = contexto;

  // Preserva o foco ao re-renderizar durante edição no formulário
  const focoAnterior =
    typeof document !== "undefined" &&
    document.activeElement &&
    container.contains(document.activeElement) &&
    document.activeElement.id
      ? document.activeElement.id
      : null;

  // Captura estado anterior para animar transição somente ao trocar entre Exceção e Trocar folga
  const modo = TROCA_FOLGA_ATIVA ? estadoTela.modo || "excecao" : "excecao";
  const modoAnterior = ultimoModoPorContainer.get(container) || null;
  const trocouModo = Boolean(TROCA_FOLGA_ATIVA && modoAnterior && modoAnterior !== modo);
  const cardAnteriorEl = trocouModo ? container.querySelector(".form-card") : null;
  const alturaAnteriorCard = cardAnteriorEl ? cardAnteriorEl.getBoundingClientRect().height : 0;
  ultimoModoPorContainer.set(container, modo);

  container.replaceChildren();

  const excecoesGrupo = (dadosLocais.excecoes && dadosLocais.excecoes[grupo.id]) || {};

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
    if (modo === "excecao" && !estadoTela.trocaEmEdicao) return;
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
    if (modo === "troca") return;
    onAtualizarEstadoTela({
      modo: "troca",
      conflitoPendente: null,
      remocaoPendente: null,
      mensagem: null,
    });
  });

  const cardFormulario = criarEl("section", { className: "card form-card" });
  let pillAlternador = null;
  if (TROCA_FOLGA_ATIVA) {
    pillAlternador = criarEl("span", {
      className: "alternador-pill",
      attrs: { "aria-hidden": "true" },
    });
    cardFormulario.append(
      criarEl(
        "div",
        {
          className: "cal-alternador alternador-cheio alternador-animado",
          attrs: {
            role: "group",
            "aria-label": "Tipo de cadastro",
            "data-indice": modo === "troca" ? "1" : "0",
          },
        },
        [pillAlternador, btnModoExcecao, btnModoTroca],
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

  // Lista de exceções cadastradas (agrupadas por período + histórico passado recolhível)
  const listaOrdenada = listarExcecoesOrdenadas(excecoesGrupo);
  const listaAgrupada = agruparExcecoesPorPeriodo(listaOrdenada);
  const atuaisEFuturas = listaAgrupada.filter((g) => g.dataFim >= dataHojeISO);
  const passadas = listaAgrupada.filter((g) => g.dataFim < dataHojeISO);

  const cardLista = criarEl("section", {
    className: "card",
    attrs: { "aria-label": "Exceções cadastradas" },
  });

  const textoTotal =
    listaOrdenada.length === 1
      ? "Exceções cadastradas (1 dia)"
      : `Exceções cadastradas (${listaOrdenada.length} dias)`;

  cardLista.append(
    criarEl("h2", {
      className: "titulo-secao",
      text: listaOrdenada.length === 0 ? "Exceções cadastradas (0)" : textoTotal,
    }),
  );

  if (estadoTela.remocaoPendente) {
    const alvo = estadoTela.remocaoPendente;
    const ehPeriodo = Array.isArray(alvo.datas) && alvo.datas.length > 1;
    let textoConfirmacao;
    if (alvo.parceiroData) {
      textoConfirmacao = `Remover a exceção de ${formatarDataBR(alvo.dataInicio || alvo.data)} também removerá o par vinculado desta troca em ${formatarDataBR(alvo.parceiroData)}. Deseja continuar?`;
    } else if (ehPeriodo) {
      textoConfirmacao = `Deseja remover o período de ${formatarDataBR(alvo.dataInicio)} a ${formatarDataBR(alvo.dataFim)} (${alvo.datas.length} dias · ${ROTULOS_TIPO[alvo.tipo] || alvo.tipo})?`;
    } else {
      const dataAlvo = alvo.dataInicio || alvo.data;
      textoConfirmacao = `Deseja remover a exceção (${ROTULOS_TIPO[alvo.tipo] || alvo.tipo}) de ${formatarDataBR(dataAlvo)}?`;
    }

    const btnConfirmarRemocao = criarEl("button", {
      className: "btn btn-perigo",
      text: ehPeriodo ? "Remover período" : "Confirmar remoção",
      attrs: { type: "button" },
    });
    btnConfirmarRemocao.addEventListener("click", () => {
      if (ehPeriodo && typeof onRemoverPeriodo === "function") {
        onRemoverPeriodo(alvo.datas);
      } else {
        onRemoverExcecao(alvo.dataInicio || alvo.data);
      }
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

  function montarItemExcecao(item) {
    const ehPeriodo = item.datas.length > 1;
    const textoData = ehPeriodo
      ? `${formatarDataBR(item.dataInicio)} a ${formatarDataBR(item.dataFim)}`
      : formatarDataBR(item.dataInicio);

    const btnEditar = criarEl("button", {
      className: "btn btn-secundario btn-compacto",
      text: item.trocaId ? "Editar troca" : "Editar",
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnEditar.addEventListener("click", () => {
      if (item.trocaId && item.parceiroData) {
        const dataFolga = item.tipo === "trabalho_extra" ? item.dataInicio : item.parceiroData;
        const dataTrabalho = item.tipo === "folga_extra" ? item.dataInicio : item.parceiroData;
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
          dataInicio: item.dataInicio,
          usarPeriodo: ehPeriodo,
          dataFim: item.dataFim,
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
        criarEl("span", { className: "excecao-data", text: textoData }),
        criarEl("span", {
          className: `excecao-tag tipo-${item.tipo}`,
          text: ROTULOS_TIPO[item.tipo] || item.tipo,
        }),
        ehPeriodo
          ? criarEl("span", {
              className: "excecao-dias-badge",
              text: `${item.datas.length} dias`,
            })
          : null,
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

    return criarEl("li", { className: "excecao-item" }, [
      criarEl("div", { className: "excecao-corpo" }, detalhes),
      criarEl("div", { className: "excecao-acoes" }, [btnEditar, btnRemover]),
    ]);
  }

  if (listaAgrupada.length === 0) {
    cardLista.append(
      criarEl("p", {
        className: "texto-suave",
        text: "Nenhuma exceção pessoal registrada para este grupo.",
      }),
    );
  } else {
    if (atuaisEFuturas.length > 0) {
      cardLista.append(
        criarEl("ul", { className: "lista-excecoes" }, atuaisEFuturas.map(montarItemExcecao)),
      );
    } else {
      cardLista.append(
        criarEl("p", {
          className: "texto-suave",
          text: "Nenhuma exceção ativa ou futura cadastrada.",
        }),
      );
    }

    if (passadas.length > 0) {
      const totalDiasPassados = passadas.reduce((acc, g) => acc + g.datas.length, 0);
      const acordeaoHistorico = criarEl("details", { className: "acordeao-legal excecoes-historico" }, [
        criarEl("summary", {
          className: "acordeao-titulo",
          text: `Histórico anterior (${totalDiasPassados} ${totalDiasPassados === 1 ? "dia" : "dias"})`,
        }),
        criarEl("ul", { className: "lista-excecoes lista-excecoes-historico" }, [...passadas].reverse().map(montarItemExcecao)),
      ]);
      cardLista.append(acordeaoHistorico);
    }
  }

  container.append(cardFormulario, cardLista);

  if (trocouModo && !prefereMovimentoReduzido()) {
    const indoParaTroca = modo === "troca";
    const formEl = cardFormulario.querySelector(".formulario");

    if (pillAlternador && typeof pillAlternador.animate === "function") {
      const origemX = indoParaTroca ? "0px" : "calc(100% + 3px)";
      const destinoX = indoParaTroca ? "calc(100% + 3px)" : "0px";
      pillAlternador.animate(
        [
          { transform: `translate3d(${origemX}, 0, 0)` },
          { transform: `translate3d(${destinoX}, 0, 0)` },
        ],
        { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }

    if (formEl && typeof formEl.animate === "function") {
      const deslocamento = indoParaTroca ? "18px" : "-18px";
      formEl.animate(
        [
          { opacity: 0, transform: `translate3d(${deslocamento}, 0, 0)` },
          { opacity: 1, transform: "translate3d(0, 0, 0)" },
        ],
        { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }

    if (alturaAnteriorCard > 0 && typeof cardFormulario.animate === "function") {
      const alturaNova = cardFormulario.getBoundingClientRect().height;
      if (Math.abs(alturaNova - alturaAnteriorCard) > 1) {
        cardFormulario.classList.add("animando-altura");
        const animAltura = cardFormulario.animate(
          [{ height: `${alturaAnteriorCard}px` }, { height: `${alturaNova}px` }],
          { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
        animAltura.onfinish = () => {
          cardFormulario.classList.remove("animando-altura");
        };
        animAltura.oncancel = () => {
          cardFormulario.classList.remove("animando-altura");
        };
      }
    }
  }

  if (focoAnterior && typeof document !== "undefined") {
    const seletorId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(focoAnterior)
        : focoAnterior;
    const alvoFoco = container.querySelector(`#${seletorId}`);
    if (alvoFoco && typeof alvoFoco.focus === "function") {
      alvoFoco.focus({ preventScroll: true });
    }
  }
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
        ? "Editando os dois lados desta troca pontual. As próximas semanas continuam seguindo o ciclo normal."
        : "Troque uma folga específica por um dia em que você trabalha. É algo pontual: as próximas semanas continuam seguindo o ciclo normal.",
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
        text: "2. Dia em que trabalha e vai virar folga",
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
