import { analisarBackupJSON, exportarBackupJSON } from "../storage.js";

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

const HISTORICO_VERSOES = Object.freeze([
  {
    versao: "1.1.13",
    itens: [
      "Isolada a largura dos carrosséis com CSS containment e minimum-scale=1 para corrigir o zoom-out no app instalado no celular.",
    ],
  },
  {
    versao: "1.1.12",
    itens: [
      "Corrigida largura do viewport no celular para impedir zoom-out e manter a barra inferior fixa na tela.",
    ],
  },
  {
    versao: "1.1.11",
    itens: [
      "Corrigido bug de renderização da barra inferior no app instalado (PWA) no celular.",
    ],
  },
  {
    versao: "1.1.10",
    itens: [
      "Ocultada a barra de rolagem vertical visual nos painéis para um visual mais limpo ao deslizar entre abas.",
    ],
  },
  {
    versao: "1.1.9",
    itens: [
      "Corrigida exibição da barra de navegação inferior em todos os navegadores e tamanhos de tela.",
    ],
  },
  {
    versao: "1.1.8",
    itens: [
      "Deslize horizontal interativo (scroll-snap) nas abas e no Calendário: o conteúdo agora acompanha o dedo 1:1 com física nativa.",
      "Rolagem vertical independente em cada aba, mantendo cabeçalho e barra inferior sempre fixos.",
    ],
  },
  {
    versao: "1.1.7",
    itens: [
      "Corrigido salto da barra inferior durante a animação de troca de aba.",
    ],
  },
  {
    versao: "1.1.6",
    itens: [
      "Navegação entre abas por deslize lateral (swipe) com animação mais suave.",
      "Removida duplicidade de créditos no rodapé de Configurações.",
    ],
  },
  {
    versao: "1.1.5",
    itens: [
      "Rótulos mais claros em Meus horários (Abertura, Intermédio, Fechamento ou Personalizado).",
      "Animação suave de transição ao trocar entre abas e nova ordem em Configurações.",
    ],
  },
  {
    versao: "1.1.4",
    itens: [
      "Reorganização da tela de Configurações (Grupo e Meus horários juntos e compactos).",
    ],
  },
  {
    versao: "1.1.3",
    itens: [
      "Configurações mais compactas com seletor de grupo recolhível.",
      "Termos de uso e Política de privacidade (LGPD) reforçados.",
    ],
  },
  {
    versao: "1.1.2",
    itens: ["Adicionado histórico de novidades da versão em Configurações."],
  },
  {
    versao: "1.1.1",
    itens: ["Animação suave ao deslizar (swipe) ou trocar de mês/ano no Calendário."],
  },
  {
    versao: "1.1.0",
    itens: [
      "Tema claro, escuro ou automático em Configurações.",
      "Navegação por deslize lateral (swipe) no Calendário.",
    ],
  },
  {
    versao: "1.0.8",
    itens: [
      "Escolha de turno principal (Abertura ou Fechamento) no primeiro acesso e em Configurações.",
      "Atalho de horário de Abertura para domingos e feriados trabalhados (08:45–18:19).",
    ],
  },
  {
    versao: "1.0.4",
    itens: [
      "Novo ícone do aplicativo e convite de instalação após escolher o grupo.",
      "Lista de grupos Masculino (D1–D4) e Feminino (HP1, HP2, I1).",
    ],
  },
  {
    versao: "1.0.0",
    itens: [
      "Lançamento inicial com escala D4, calendário mensal/anual, feriados, exceções, troca de folga, backup JSON e modo offline.",
    ],
  },
]);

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
 * Monta um seletor visual de grupos organizado por categoria (Masculino / Feminino),
 * listando grupos disponíveis e grupos que serão cadastrados em breve.
 */
export function criarSeletorGrupos({
  gruposConfig,
  grupoAtivoId = null,
  onSelecionarGrupo,
  onClicarEmBreve,
}) {
  const todos = [
    ...gruposConfig.grupos.map((g) => ({
      id: g.id,
      nome: g.nome,
      categoria: g.categoria || "Grupos",
      disponivel: true,
    })),
    ...(gruposConfig.gruposEmBreve || []).map((g) => ({
      id: g.id,
      nome: g.nome,
      categoria: g.categoria || "Outros",
      disponivel: false,
    })),
  ];

  // Agrupa mantendo ordem natural dentro de cada categoria (D1..D4, HP1, HP2, I1)
  const ordemCategorias = [];
  const porCategoria = new Map();
  for (const item of todos) {
    if (!porCategoria.has(item.categoria)) {
      ordemCategorias.push(item.categoria);
      porCategoria.set(item.categoria, []);
    }
    porCategoria.get(item.categoria).push(item);
  }

  const wrapper = criarEl("div", { className: "seletor-grupos" });

  for (const categoria of ordemCategorias) {
    const itens = porCategoria.get(categoria).sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }),
    );

    const grade = criarEl(
      "div",
      { className: "seletor-grupos-grade" },
      itens.map((item) => {
        const selecionado = item.disponivel && item.id === grupoAtivoId;
        const classes = ["grupo-opcao"];
        if (selecionado) classes.push("selecionado");
        if (!item.disponivel) classes.push("em-breve");

        const subTexto = selecionado
          ? "Selecionado"
          : item.disponivel
            ? "Disponível"
            : "Em breve";

        const btn = criarEl(
          "button",
          {
            className: classes.join(" "),
            attrs: {
              type: "button",
              "aria-pressed": selecionado ? "true" : "false",
              "aria-label": item.disponivel
                ? `Grupo ${item.nome} (${categoria}) — ${subTexto}`
                : `Grupo ${item.nome} (${categoria}) — será cadastrado em breve`,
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

    wrapper.append(
      criarEl("div", { className: "seletor-grupos-cat" }, [
        criarEl("h3", { className: "seletor-grupos-cat-titulo", text: categoria }),
        grade,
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
    grupo,
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    versaoApp,
    estadoConfig,
    onAtualizarEstadoConfig,
    onTrocarGrupo,
    temaAtual = "escuro",
    onAlterarTema,
    onSalvarHorarios,
    onRestaurarHorarios,
    onImportarBackup,
    onApagarDados,
    podeInstalarPWA = false,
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

  // 1. Grupo selecionado (resumo compacto + seletor recolhível)
  const resumoGrupo = criarEl("div", { className: "resumo-horarios" }, [
    criarEl("div", { className: "resumo-horario-linha" }, [
      criarEl("div", {}, [
        criarEl("span", { className: "resumo-horario-rotulo", text: "Grupo atual" }),
        criarEl("span", {
          className: "resumo-horario-valor",
          text: grupo
            ? `${grupo.nome}${grupo.categoria ? ` (${grupo.categoria})` : ""}`
            : "Nenhum selecionado",
        }),
      ]),
      criarEl("span", { className: "resumo-horario-tag personalizado", text: "Ativo" }),
    ]),
  ]);

  const acordeaoGrupo = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", { className: "acordeao-titulo", text: "Alterar grupo" }),
    criarEl("p", {
      className: "campo-ajuda",
      text: "Ao trocar entre grupos disponíveis, os registros dos outros grupos continuam preservados.",
    }),
    criarSeletorGrupos({
      gruposConfig,
      grupoAtivoId: grupo ? grupo.id : null,
      onSelecionarGrupo: (novoId) => {
        if (grupo && novoId === grupo.id) return;
        onTrocarGrupo(novoId);
        onAtualizarEstadoConfig({
          mensagem: `Grupo alterado para ${novoId.toUpperCase()}.`,
          tipoMensagem: "sucesso",
        });
      },
      onClicarEmBreve: (item) => {
        onAtualizarEstadoConfig({
          mensagem: `O grupo ${item.nome} (${item.categoria}) será cadastrado em breve. Por enquanto, apenas o grupo D4 está disponível.`,
          tipoMensagem: "aviso",
        });
      },
    }),
  ]);

  const cardGrupo = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Grupo da escala" }),
    resumoGrupo,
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
      text: "Exporte suas exceções e horários personalizados em JSON ou restaure um backup salvo anteriormente.",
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
      text: "Remove todas as exceções, trocas de folga e horários personalizados salvos neste navegador.",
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
  if (podeInstalarPWA && typeof onInstalarPWA === "function") {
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
    const dadosShare = {
      title: "Escala FC",
      text: "Consulta independente de escala e folgas.",
      url: urlApp,
    };

    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share(dadosShare);
        onAtualizarEstadoConfig({
          mensagem: "Link compartilhado.",
          tipoMensagem: "sucesso",
        });
        return;
      }
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(urlApp);
        onAtualizarEstadoConfig({
          mensagem: "Link copiado para a área de transferência.",
          tipoMensagem: "sucesso",
        });
        return;
      }
      onAtualizarEstadoConfig({
        mensagem: `Copie o endereço: ${urlApp}`,
        tipoMensagem: "sucesso",
      });
    } catch (erro) {
      if (erro && erro.name === "AbortError") {
        return;
      }
      onAtualizarEstadoConfig({
        mensagem: `Não foi possível compartilhar automaticamente. Endereço: ${urlApp}`,
        tipoMensagem: "erro",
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
        text: "Cabe ao usuário manter backups em JSON caso deseje preservar suas exceções e horários personalizados ao trocar de aparelho ou limpar o navegador.",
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
        text: "Exceções, trocas de folga e horários personalizados ficam salvos apenas no armazenamento local (localStorage) deste navegador, sem sincronização entre aparelhos. Limpar os dados do navegador pode apagar esses registros, e pessoas usando o mesmo perfil do mesmo navegador verão os mesmos dados.",
      }),
      criarEl("li", {
        text: "Evite registrar diagnósticos médicos, CID, documentos ou outros dados pessoais sensíveis no campo de observação, especialmente em aparelhos ou navegadores compartilhados.",
      }),
      criarEl("li", {
        text: "Você tem controle direto sobre seus registros (LGPD, Art. 18): pode consultar, exportar em JSON (portabilidade) ou excluir tudo a qualquer momento em Configurações → Backup e Apagar meus dados.",
      }),
      criarEl("li", {
        text: "A hospedagem estática (Cloudflare) processa apenas metadados técnicos mínimos de rede necessários para entregar os arquivos do aplicativo.",
      }),
      criarEl("li", {
        text: "Responsável pelo aplicativo: Elton Marques — canal de contato disponível em eltonmarques.com para dúvidas ou solicitações.",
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
          criarEl("span", { className: "changelog-versao", text: `v${entrada.versao}` }),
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

  container.append(
    cardGrupo,
    cardHorarios,
    cardAparencia,
    cardInstalar,
    cardCompartilhar,
    cardBackup,
    cardApagar,
    cardAvisos,
  );
}
