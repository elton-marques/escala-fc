import {
  obterDataLocalHoje,
  validarFeriadosConfig,
  validarGruposConfig,
} from "./motor.js";
import {
  CHAVE_STORAGE,
  apagarDadosLocais,
  carregarDadosLocais,
  criarDadosVazios,
  criarTrocaFolga,
  editarTrocaFolga,
  importarBackupAtomico,
  removerExcecao,
  resolverGrupoSelecionado,
  salvarDadosLocais,
  salvarExcecaoPeriodo,
  salvarHorariosPersonalizados,
  solicitarPersistenciaArmazenamento,
} from "./storage.js";
import { renderCalendario } from "./views/calendario.js";
import { renderInicio } from "./views/inicio.js";
import { renderExcecoes } from "./views/excecoes.js";
import {
  HORARIOS_ATIVOS,
  SETORES_ATIVOS,
  criarSeletorGrupos,
  criarSeletorSetores,
  obterHorariosDoTurno,
  renderConfig,
} from "./views/config.js";
import { REGEX_DATA_ISO_SIMPLES } from "./ui.js";

const VERSAO_APP = "1.8.0";
const CHAVE_TEMA = "escala-fc:tema";
const CHAVE_COMPARACAO = "escala-fc:comparacao";
const CHAVE_APP_INSTALADO = "escala-fc:app-instalado";
const CHAVE_NOVIDADE_VISTA = "escala-fc:novidade-vista";
const CHAVE_ULTIMA_SESSAO = "escala-fc:ultima-sessao";
const DURACAO_SESSAO_MS = 30 * 60 * 1000; // 30 minutos
const DURACAO_SPLASH_MS = 850;
const NOVIDADE_ATUAL = Object.freeze({
  id: "v1.8.0-melhorias",
  titulo: "Novidades da versão 1.8.0",
  texto:
    "Tela inicial renovada, resumo do ciclo completo do grupo, comparação de folgas salva e melhorias no calendário e exceções.",
});
const ORDEM_ABAS = ["inicio", "calendario", "excecoes", "config"];

const estado = {
  abaAtiva: "inicio",
  temaPreferencia: "escuro",
  dataHojeISO: obterDataLocalHoje(),
  gruposConfig: null,
  feriados: {},
  setorAtivo: null,
  grupoAtivo: null,
  precisaEscolherGrupo: false,
  etapaEscolhaInicial: "setor",
  turnoInicial: "abertura",
  avisoEscolhaGrupo: null,
  dadosLocais: criarDadosVazios("d4"),
  dadosBloqueados: false,
  calendario: {
    modo: "mensal",
    ano: Number(obterDataLocalHoje().slice(0, 4)),
    mes: Number(obterDataLocalHoje().slice(5, 7)),
    grupoComparacaoId: null,
  },
  telaExcecoes: {
    modo: "excecao",
    dataInicio: obterDataLocalHoje(),
    usarPeriodo: false,
    dataFim: obterDataLocalHoje(),
    tipo: "folga_banco_horas",
    obs: "",
    conflitoPendente: null,
    remocaoPendente: null,
    trocaEmEdicao: null,
    trocaDataFolga: obterDataLocalHoje(),
    trocaDataTrabalho: "",
    trocaObs: "",
    mensagem: null,
    tipoMensagem: "sucesso",
  },
  telaConfig: {
    backupPendente: null,
    confirmandoLimpeza: false,
    mensagem: null,
    tipoMensagem: "sucesso",
  },
  eventoInstalacaoPWA: null,
  mostrarConviteInstalacao: false,
  swAguardando: null,
};

const elConteudo = document.getElementById("conteudo-principal");
const elBtnMarcaInicio = document.getElementById("btn-marca-inicio");
const elSubtituloGrupo = document.getElementById("subtitulo-grupo");
const elBannerAlerta = document.getElementById("banner-alerta");
const elBannerPrimeiraAbertura = document.getElementById("banner-primeira-abertura");
const elBtnFecharAviso = document.getElementById("btn-fechar-aviso");
const elBannerAtualizacao = document.getElementById("banner-atualizacao");
const elBtnAtualizarApp = document.getElementById("btn-atualizar-app");
const elBannerInstalacao = document.getElementById("banner-instalacao");
const elBannerNovidade = document.getElementById("banner-novidade");
const elSplashAbertura = document.getElementById("splash-abertura");
const elDialogoDetalhes = document.getElementById("modal-detalhes-dia");
const elNavIndicador = document.getElementById("nav-indicador");
const botoesNav = Array.from(document.querySelectorAll(".nav-item[data-aba]"));

let timerMeiaNoite = null;
let atualizacaoSolicitada = false;
let recarregouPorAtualizacao = false;
let registroSW = null;
let atualizarAoEncontrarSW = false;
let timerAtualizarMarca = null;
let elTrilhoAbas = null;
let paineisAbas = null;
let navegandoProgramaticamente = false;
let timerFimNavegacao = null;

function lerGrupoComparacaoSalvo() {
  try {
    const salvo = window.localStorage.getItem(CHAVE_COMPARACAO);
    return salvo && /^[a-z0-9][a-z0-9_-]*$/.test(salvo) ? salvo : null;
  } catch {
    return null;
  }
}

function salvarGrupoComparacao(grupoId) {
  try {
    if (grupoId) {
      window.localStorage.setItem(CHAVE_COMPARACAO, grupoId);
    } else {
      window.localStorage.removeItem(CHAVE_COMPARACAO);
    }
  } catch {
    // Ignora indisponibilidade de localStorage
  }
}

function prefereMovimentoReduzido() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function criarRodapeApp() {
  const rodape = document.createElement("footer");
  rodape.className = "rodape-app";

  const creditos = document.createElement("p");
  creditos.className = "rodape-texto";
  creditos.append(document.createTextNode("Escala FC · Desenvolvido por "));
  const link = document.createElement("a");
  link.className = "link-discreto";
  link.href = "https://eltonmarques.com";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Elton Marques";
  creditos.append(link);

  const divisor = document.createElement("span");
  divisor.className = "rodape-divisor";
  divisor.setAttribute("aria-hidden", "true");

  const aviso = document.createElement("p");
  aviso.className = "rodape-aviso";
  aviso.textContent =
    "Aplicativo independente e não oficial. Em caso de dúvida, confirme na escala oficial.";

  rodape.append(creditos, divisor, aviso);
  return rodape;
}

function resetarScrollAbasInativas() {
  if (!paineisAbas) return;
  for (const abaId of ORDEM_ABAS) {
    if (abaId !== estado.abaAtiva && paineisAbas[abaId]?.painel) {
      paineisAbas[abaId].painel.scrollTop = 0;
    }
  }
}

function alinharTrilhoNaAbaAtiva(suave = false) {
  if (!elTrilhoAbas) return;
  const idx = ORDEM_ABAS.indexOf(estado.abaAtiva);
  if (idx === -1) return;
  const largura = elTrilhoAbas.clientWidth;
  if (largura <= 0) return;

  const destino = idx * largura;
  if (suave && !prefereMovimentoReduzido()) {
    navegandoProgramaticamente = true;
    if (timerFimNavegacao !== null) clearTimeout(timerFimNavegacao);
    timerFimNavegacao = setTimeout(() => {
      navegandoProgramaticamente = false;
      timerFimNavegacao = null;
      resetarScrollAbasInativas();
    }, 500);
    elTrilhoAbas.scrollTo({ left: destino, behavior: "smooth" });
  } else {
    elTrilhoAbas.scrollLeft = destino;
    resetarScrollAbasInativas();
  }
}

function garantirTrilhoAbas() {
  if (elTrilhoAbas && elTrilhoAbas.parentElement === elConteudo) {
    return;
  }

  const trilho = document.createElement("div");
  trilho.className = "abas-trilho";

  const mapa = {};
  for (const abaId of ORDEM_ABAS) {
    const painel = document.createElement("div");
    painel.className = "aba-painel";
    painel.dataset.aba = abaId;

    const interno = document.createElement("div");
    interno.className = "aba-painel-interno";

    painel.append(interno, criarRodapeApp());
    trilho.append(painel);
    mapa[abaId] = { painel, interno };
  }

  trilho.addEventListener(
    "scroll",
    () => {
      const largura = trilho.clientWidth;
      if (largura <= 0) return;

      const progresso = Math.max(0, Math.min(ORDEM_ABAS.length - 1, trilho.scrollLeft / largura));
      if (elNavIndicador) {
        elNavIndicador.classList.add("arrastando");
        elNavIndicador.style.transform = `translate3d(${progresso * 100}%, 0, 0)`;
      }

      if (navegandoProgramaticamente) return;
      const idx = Math.round(progresso);
      const novaAba = ORDEM_ABAS[idx];
      if (novaAba && novaAba !== estado.abaAtiva) {
        estado.abaAtiva = novaAba;
        atualizarNavegacao(true);
      }
    },
    { passive: true },
  );

  trilho.addEventListener("scrollend", () => {
    navegandoProgramaticamente = false;
    if (timerFimNavegacao !== null) {
      clearTimeout(timerFimNavegacao);
      timerFimNavegacao = null;
    }
    const largura = trilho.clientWidth;
    if (largura > 0) {
      const idx = Math.max(0, Math.min(ORDEM_ABAS.length - 1, Math.round(trilho.scrollLeft / largura)));
      const novaAba = ORDEM_ABAS[idx];
      if (novaAba && novaAba !== estado.abaAtiva) {
        estado.abaAtiva = novaAba;
      }
    }
    if (elNavIndicador) {
      elNavIndicador.classList.remove("arrastando");
      elNavIndicador.style.transform = "";
    }
    atualizarNavegacao();
    resetarScrollAbasInativas();
  });

  elTrilhoAbas = trilho;
  paineisAbas = mapa;
  elConteudo.replaceChildren(trilho);
  alinharTrilhoNaAbaAtiva(false);
}

function mostrarAlerta(mensagem, tipo = "aviso") {
  elBannerAlerta.textContent = mensagem;
  elBannerAlerta.className = tipo === "erro" ? "banner-alerta erro" : "banner-alerta";
  elBannerAlerta.hidden = false;
}

function limparAlerta() {
  elBannerAlerta.textContent = "";
  elBannerAlerta.hidden = true;
}

function obterStorageSeguro() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function marcarNovidadeComoVista() {
  if (!NOVIDADE_ATUAL) return;
  try {
    window.localStorage.setItem(CHAVE_NOVIDADE_VISTA, NOVIDADE_ATUAL.id);
  } catch {
    // Ignora indisponibilidade de localStorage
  }
}

function renderizarBannerNovidade() {
  if (!elBannerNovidade || !NOVIDADE_ATUAL) return;

  // Não exibe durante a tela inicial de escolha de setor/grupo (onde os grupos já aparecem)
  if (estado.precisaEscolherGrupo || !estado.grupoAtivo) {
    elBannerNovidade.replaceChildren();
    elBannerNovidade.hidden = true;
    return;
  }

  let jaViu = false;
  try {
    jaViu = window.localStorage.getItem(CHAVE_NOVIDADE_VISTA) === NOVIDADE_ATUAL.id;
  } catch {
    jaViu = false;
  }

  if (jaViu) {
    elBannerNovidade.replaceChildren();
    elBannerNovidade.hidden = true;
    return;
  }

  elBannerNovidade.replaceChildren();
  const wrapper = document.createElement("div");
  wrapper.className = "banner-instalacao-conteudo";

  const blocoTexto = document.createElement("div");
  blocoTexto.className = "banner-instalacao-texto";

  const titulo = document.createElement("strong");
  titulo.className = "banner-novidade-titulo";
  titulo.textContent = NOVIDADE_ATUAL.titulo;

  const desc = document.createElement("p");
  desc.className = "banner-instalacao-desc";
  desc.textContent = NOVIDADE_ATUAL.texto;

  const acoes = document.createElement("div");
  acoes.className = "banner-instalacao-acoes";

  const btnVerGrupos = document.createElement("button");
  btnVerGrupos.type = "button";
  btnVerGrupos.className = "btn btn-secundario btn-compacto";
  btnVerGrupos.textContent = "Ver grupos";
  btnVerGrupos.addEventListener("click", () => {
    marcarNovidadeComoVista();
    elBannerNovidade.hidden = true;
    navegarParaAba("config");
  });

  const btnFechar = document.createElement("button");
  btnFechar.type = "button";
  btnFechar.className = "btn btn-secundario btn-compacto";
  btnFechar.textContent = "Entendi";
  btnFechar.addEventListener("click", () => {
    marcarNovidadeComoVista();
    elBannerNovidade.hidden = true;
  });

  acoes.append(btnVerGrupos, btnFechar);
  blocoTexto.append(titulo, desc);
  wrapper.append(blocoTexto, acoes);
  elBannerNovidade.append(wrapper);
  elBannerNovidade.hidden = false;
}

function configurarAvisoPrimeiraAbertura() {
  const chaveAviso = "escala-fc:aviso-visto";
  let jaVisto = false;
  try {
    jaVisto = window.localStorage.getItem(chaveAviso) === "1";
  } catch {
    jaVisto = false;
  }

  if (!jaVisto) {
    elBannerPrimeiraAbertura.hidden = false;
  }

  elBtnFecharAviso.addEventListener("click", () => {
    elBannerPrimeiraAbertura.hidden = true;
    try {
      window.localStorage.setItem(chaveAviso, "1");
    } catch {
      // Ignora indisponibilidade de localStorage
    }
  });
}

function configurarDialogoBackdrop(dialogo) {
  dialogo.addEventListener("click", (evento) => {
    if (evento.target === dialogo) {
      dialogo.close();
    }
  });
}

function configurarAnimacaoAcordeoes() {
  const animacoes = new WeakMap();

  document.addEventListener(
    "click",
    (evento) => {
      if (prefereMovimentoReduzido()) return;
      const alvo = evento.target instanceof Element ? evento.target : null;
      if (!alvo) return;
      const summary = alvo.closest("summary.acordeao-titulo");
      if (!summary) return;
      const details = summary.parentElement;
      if (!details || details.tagName !== "DETAILS" || typeof details.animate !== "function") {
        return;
      }

      evento.preventDefault();

      const animAnterior = animacoes.get(details);
      if (animAnterior) {
        animAnterior.cancel();
      }

      const alturaInicial = details.getBoundingClientRect().height;
      const estaAbrindo = !details.open;

      if (estaAbrindo) {
        details.open = true;
        const alturaFinal = details.scrollHeight;
        details.classList.add("animando");
        const anim = details.animate(
          [{ height: `${alturaInicial}px` }, { height: `${alturaFinal}px` }],
          { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
        animacoes.set(details, anim);
        anim.onfinish = () => {
          details.classList.remove("animando");
          animacoes.delete(details);
        };
        anim.oncancel = () => {
          details.classList.remove("animando");
        };
      } else {
        const estilo = window.getComputedStyle(details);
        const extras =
          parseFloat(estilo.paddingTop) +
          parseFloat(estilo.paddingBottom) +
          parseFloat(estilo.borderTopWidth) +
          parseFloat(estilo.borderBottomWidth);
        const alturaFechada = Math.ceil(summary.getBoundingClientRect().height + extras);
        details.classList.add("animando");
        const anim = details.animate(
          [{ height: `${alturaInicial}px` }, { height: `${alturaFechada}px` }],
          { duration: 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
        animacoes.set(details, anim);
        anim.onfinish = () => {
          details.open = false;
          details.classList.remove("animando");
          animacoes.delete(details);
        };
        anim.oncancel = () => {
          details.classList.remove("animando");
        };
      }
    },
    true,
  );
}

function atualizarNavegacao(duranteArraste = false) {
  const idxAtivo = Math.max(0, ORDEM_ABAS.indexOf(estado.abaAtiva));
  for (const botao of botoesNav) {
    const ativo = botao.dataset.aba === estado.abaAtiva;
    botao.setAttribute("aria-current", ativo ? "page" : "false");
  }
  if (elNavIndicador) {
    elNavIndicador.dataset.indice = String(idxAtivo);
    if (!duranteArraste) {
      elNavIndicador.classList.remove("arrastando");
      elNavIndicador.style.transform = "";
    }
  }
  if (paineisAbas) {
    for (const abaId of ORDEM_ABAS) {
      const painelObj = paineisAbas[abaId];
      if (painelObj && painelObj.painel) {
        painelObj.painel.inert = abaId !== estado.abaAtiva;
      }
    }
  }
}

function resolverSetorAtivo(gruposConfig, setorIdSalvo) {
  const setores = Array.isArray(gruposConfig?.setores) ? gruposConfig.setores : [];
  if (setores.length === 0) return null;
  if (setorIdSalvo) {
    const encontrado = setores.find((s) => s.id === setorIdSalvo && s.disponivel);
    if (encontrado) return encontrado;
  }
  return setores.find((s) => s.disponivel) || setores[0];
}

function atualizarCabecalhoGrupo() {
  if (estado.grupoAtivo) {
    if (SETORES_ATIVOS && estado.setorAtivo) {
      elSubtituloGrupo.textContent = `Grupo ${estado.grupoAtivo.nome} · ${estado.setorAtivo.nome}`;
    } else {
      elSubtituloGrupo.textContent = `Grupo ${estado.grupoAtivo.nome}`;
    }
  } else if (SETORES_ATIVOS && estado.etapaEscolhaInicial === "setor") {
    elSubtituloGrupo.textContent = "Selecione seu setor";
  } else {
    elSubtituloGrupo.textContent =
      SETORES_ATIVOS && estado.setorAtivo
        ? `${estado.setorAtivo.nome} · Selecione seu grupo`
        : "Selecione seu grupo";
  }
}

function navegarParaAba(novaAba) {
  if (!ORDEM_ABAS.includes(novaAba)) return;

  if (novaAba === estado.abaAtiva) {
    const ativo = paineisAbas && paineisAbas[novaAba];
    if (ativo && ativo.painel) {
      ativo.painel.scrollTo({
        top: 0,
        behavior: prefereMovimentoReduzido() ? "instant" : "smooth",
      });
    }
    return;
  }

  estado.abaAtiva = novaAba;
  atualizarNavegacao();

  if (estado.precisaEscolherGrupo || !estado.grupoAtivo) {
    renderizarSeletorGrupoObrigatorio();
    return;
  }

  garantirTrilhoAbas();
  alinharTrilhoNaAbaAtiva(true);
}

function abrirTelaExcecaoNaData(dataISO) {
  const excecoesGrupo = (estado.dadosLocais.excecoes && estado.dadosLocais.excecoes[estado.grupoAtivo.id]) || {};
  const existente = excecoesGrupo[dataISO];

  if (existente && existente.trocaId) {
    const parceiroEntry = Object.entries(excecoesGrupo).find(
      ([d, reg]) => d !== dataISO && reg && reg.trocaId === existente.trocaId,
    );
    const parceiroData = parceiroEntry ? parceiroEntry[0] : "";
    const dataFolga = existente.tipo === "trabalho_extra" ? dataISO : parceiroData;
    const dataTrabalho = existente.tipo === "folga_extra" ? dataISO : parceiroData;
    estado.telaExcecoes = {
      ...estado.telaExcecoes,
      modo: "troca",
      trocaEmEdicao: existente.trocaId,
      trocaDataFolga: dataFolga,
      trocaDataTrabalho: dataTrabalho,
      trocaObs: existente.obs || "",
      conflitoPendente: null,
      remocaoPendente: null,
      mensagem: null,
    };
  } else {
    estado.telaExcecoes = {
      ...estado.telaExcecoes,
      modo: "excecao",
      dataInicio: dataISO,
      usarPeriodo: false,
      dataFim: dataISO,
      tipo: existente ? existente.tipo : "folga_banco_horas",
      obs: existente ? existente.obs || "" : "",
      trocaEmEdicao: null,
      conflitoPendente: null,
      remocaoPendente: null,
      mensagem: null,
    };
  }

  renderizarAbaAtiva("excecoes");
  navegarParaAba("excecoes");
}

function renderizarSeletorGrupoObrigatorio() {
  elTrilhoAbas = null;
  paineisAbas = null;
  elConteudo.replaceChildren();
  atualizarCabecalhoGrupo();

  const wrapper = document.createElement("div");
  wrapper.className = "conteudo-simples";
  const interno = document.createElement("div");
  interno.className = "conteudo-simples-interno";
  const card = document.createElement("section");
  card.className = "card";

  if (SETORES_ATIVOS && estado.etapaEscolhaInicial === "setor") {
    const indicador = document.createElement("div");
    indicador.className = "etapa-cabecalho";
    const spanEtapa = document.createElement("span");
    spanEtapa.className = "etapa-indicador";
    spanEtapa.textContent = "Etapa 1 de 2";
    indicador.append(spanEtapa);

    const titulo = document.createElement("h2");
    titulo.className = "titulo-secao";
    titulo.textContent = "Escolha seu setor";

    const desc = document.createElement("p");
    desc.className = "texto-suave";
    desc.textContent =
      "Selecione o seu setor para visualizar os grupos de escala disponíveis. Você poderá alterar depois em Configurações.";

    card.append(indicador, titulo, desc);

    if (estado.avisoEscolhaGrupo) {
      const aviso = document.createElement("div");
      aviso.className = "feedback-inline aviso";
      aviso.setAttribute("role", "status");
      aviso.setAttribute("aria-live", "polite");
      aviso.textContent = estado.avisoEscolhaGrupo;
      card.append(aviso);
    }

    const seletorSetores = criarSeletorSetores({
      gruposConfig: estado.gruposConfig,
      setorAtivoId: estado.setorAtivo ? estado.setorAtivo.id : null,
      onSelecionarSetor: (novoSetorId) => {
        const encontrado = (estado.gruposConfig.setores || []).find(
          (s) => s.id === novoSetorId && s.disponivel,
        );
        if (!encontrado) return;
        estado.setorAtivo = encontrado;
        estado.etapaEscolhaInicial = "grupo";
        estado.avisoEscolhaGrupo = null;
        renderizarSeletorGrupoObrigatorio();
      },
      onClicarEmBreve: () => {
        estado.avisoEscolhaGrupo =
          "Novos setores serão cadastrados em breve. Por enquanto, apenas Prevenção de Perdas está disponível.";
        renderizarSeletorGrupoObrigatorio();
      },
    });

    card.append(seletorSetores);
    interno.append(card);
    wrapper.append(interno, criarRodapeApp());
    elConteudo.append(wrapper);
    return;
  }

  // Etapa de escolha do grupo (única etapa quando setores estão em standby)
  const setorAtual = SETORES_ATIVOS
    ? estado.setorAtivo || resolverSetorAtivo(estado.gruposConfig, null)
    : null;
  if (SETORES_ATIVOS) {
    estado.setorAtivo = setorAtual;
  }

  let cabecalhoEtapa = null;
  if (SETORES_ATIVOS) {
    cabecalhoEtapa = document.createElement("div");
    cabecalhoEtapa.className = "etapa-cabecalho";

    const btnVoltarSetor = document.createElement("button");
    btnVoltarSetor.type = "button";
    btnVoltarSetor.className = "btn btn-secundario btn-compacto";
    btnVoltarSetor.textContent = "← Trocar setor";
    btnVoltarSetor.addEventListener("click", () => {
      estado.etapaEscolhaInicial = "setor";
      estado.avisoEscolhaGrupo = null;
      renderizarSeletorGrupoObrigatorio();
    });

    const spanEtapa = document.createElement("span");
    spanEtapa.className = "etapa-indicador";
    spanEtapa.textContent = setorAtual ? `Etapa 2 de 2 · ${setorAtual.nome}` : "Etapa 2 de 2";

    cabecalhoEtapa.append(btnVoltarSetor, spanEtapa);
  }

  const titulo = document.createElement("h2");
  titulo.className = "titulo-secao";
  titulo.textContent = HORARIOS_ATIVOS ? "Configure sua escala" : "Escolha seu grupo";

  const desc = document.createElement("p");
  desc.className = "texto-suave";
  desc.textContent = HORARIOS_ATIVOS
    ? "Escolha seu turno principal e seu grupo. Você poderá alterar tudo depois em Configurações."
    : "Selecione o grupo da sua escala para consultar seus dias de trabalho e folga. Você poderá alterar depois em Configurações.";

  if (HORARIOS_ATIVOS) {
    // Passo 1: Turno (Abertura ou Fechamento)
    const tituloTurno = document.createElement("h3");
    tituloTurno.className = "seletor-grupos-cat-titulo";
    tituloTurno.textContent = "1. Seu turno principal";

    const gradeTurno = document.createElement("div");
    gradeTurno.className = "seletor-turno-grade";
    gradeTurno.setAttribute("role", "group");
    gradeTurno.setAttribute("aria-label", "Escolha seu turno principal");

    const opcoesTurno = [
      { id: "abertura", nome: "Abertura", sub: "07:45–17:39 · Dom 08:45–18:19" },
      { id: "fechamento", nome: "Fechamento", sub: "11:00–20:54 · Dom em breve" },
    ];

    for (const op of opcoesTurno) {
      const ativo = estado.turnoInicial === op.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = ativo ? "grupo-opcao selecionado" : "grupo-opcao";
      btn.setAttribute("aria-pressed", ativo ? "true" : "false");

      const spanNome = document.createElement("span");
      spanNome.className = "grupo-opcao-nome";
      spanNome.textContent = op.nome;

      const spanSub = document.createElement("span");
      spanSub.className = "grupo-opcao-status";
      spanSub.textContent = op.sub;

      btn.append(spanNome, spanSub);
      btn.addEventListener("click", () => {
        estado.turnoInicial = op.id;
        renderizarSeletorGrupoObrigatorio();
      });
      gradeTurno.append(btn);
    }

    const blocoTurno = document.createElement("div");
    blocoTurno.className = "seletor-grupos-cat bloco-turno-inicial";
    blocoTurno.append(tituloTurno, gradeTurno);

    const tituloGrupo = document.createElement("h3");
    tituloGrupo.className = "seletor-grupos-cat-titulo bloco-turno-inicial";
    tituloGrupo.textContent = "2. Seu grupo";

    if (cabecalhoEtapa) card.append(cabecalhoEtapa);
    card.append(titulo, desc, blocoTurno, tituloGrupo);
  } else {
    if (cabecalhoEtapa) card.append(cabecalhoEtapa);
    card.append(titulo, desc);
  }

  if (estado.avisoEscolhaGrupo) {
    const aviso = document.createElement("div");
    aviso.className = "feedback-inline aviso";
    aviso.setAttribute("role", "status");
    aviso.setAttribute("aria-live", "polite");
    aviso.textContent = estado.avisoEscolhaGrupo;
    card.append(aviso);
  }

  const seletor = criarSeletorGrupos({
    gruposConfig: estado.gruposConfig,
    setorAtivoId: setorAtual ? setorAtual.id : null,
    grupoAtivoId: null,
    onSelecionarGrupo: (novoGrupoId) => {
      estado.avisoEscolhaGrupo = null;
      if (!estaEmModoStandalone()) {
        estado.mostrarConviteInstalacao = true;
      }
      trocarGrupo(novoGrupoId, HORARIOS_ATIVOS ? obterHorariosDoTurno(estado.turnoInicial) : null);
      renderizarBannerInstalacao();
    },
    onClicarEmBreve: (item) => {
      const disponiveis = estado.gruposConfig.grupos
        .filter(
          (g) => !SETORES_ATIVOS || !setorAtual || !Array.isArray(g.setores) || g.setores.includes(setorAtual.id),
        )
        .map((g) => g.nome)
        .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
      const listaDisp = disponiveis.join(", ");
      estado.avisoEscolhaGrupo = `O grupo ${item.nome} será cadastrado em breve. Disponíveis no momento: ${listaDisp}.`;
      renderizarSeletorGrupoObrigatorio();
    },
  });

  card.append(seletor);
  interno.append(card);
  wrapper.append(interno, criarRodapeApp());
  elConteudo.append(wrapper);
}

function trocarSetor(novoSetorId) {
  const encontrado = (estado.gruposConfig.setores || []).find(
    (s) => s.id === novoSetorId && s.disponivel,
  );
  if (!encontrado) return;

  estado.setorAtivo = encontrado;
  const gruposDoSetor = estado.gruposConfig.grupos.filter(
    (g) => !Array.isArray(g.setores) || g.setores.includes(encontrado.id),
  );

  let grupoSelecionado = estado.grupoAtivo;
  if (!grupoSelecionado || !gruposDoSetor.some((g) => g.id === grupoSelecionado.id)) {
    grupoSelecionado = gruposDoSetor[0] || estado.grupoAtivo;
  }

  if (grupoSelecionado) {
    trocarGrupo(grupoSelecionado.id);
  } else {
    atualizarCabecalhoGrupo();
    renderizarAbaAtiva();
  }
}

function trocarGrupo(novoGrupoId, horariosIniciais = null) {
  const encontrado = estado.gruposConfig.grupos.find((g) => g.id === novoGrupoId);
  if (!encontrado) return;

  if (!estado.setorAtivo) {
    estado.setorAtivo = resolverSetorAtivo(estado.gruposConfig, estado.dadosLocais.setorId);
  }
  estado.grupoAtivo = encontrado;
  estado.precisaEscolherGrupo = false;
  if (estado.calendario.grupoComparacaoId === novoGrupoId) {
    estado.calendario.grupoComparacaoId = null;
    salvarGrupoComparacao(null);
  }
  atualizarCabecalhoGrupo();

  let proximoDados = {
    ...estado.dadosLocais,
    setorId: estado.setorAtivo ? estado.setorAtivo.id : undefined,
    grupoId: novoGrupoId,
  };
  if (horariosIniciais) {
    proximoDados = {
      ...proximoDados,
      horariosPersonalizados: {
        ...(proximoDados.horariosPersonalizados || {}),
        [novoGrupoId]: horariosIniciais,
      },
    };
  }
  if (!estado.dadosBloqueados) {
    try {
      estado.dadosLocais = salvarDadosLocais(obterStorageSeguro(), proximoDados, {
        bloqueado: estado.dadosBloqueados,
      });
    } catch {
      estado.dadosLocais = proximoDados;
    }
  } else {
    estado.dadosLocais = proximoDados;
  }

  renderizarAbaAtiva();
}

function renderizarAbaAtiva(apenasAba = null) {
  atualizarNavegacao();

  if (estado.precisaEscolherGrupo || !estado.grupoAtivo) {
    renderizarSeletorGrupoObrigatorio();
    return;
  }

  garantirTrilhoAbas();

  const grupoId = estado.grupoAtivo.id;
  const excecoesGrupo = (estado.dadosLocais.excecoes && estado.dadosLocais.excecoes[grupoId]) || {};
  const horariosPersonalizados =
    (estado.dadosLocais.horariosPersonalizados && estado.dadosLocais.horariosPersonalizados[grupoId]) || null;

  const deveRenderizar = (aba) => !apenasAba || apenasAba === aba;

  if (deveRenderizar("inicio")) {
    renderInicio(paineisAbas.inicio.interno, {
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      excecoesGrupo,
      horariosPersonalizados,
      dataHojeISO: estado.dataHojeISO,
      dialogoDetalhes: elDialogoDetalhes,
      onIrParaCalendario: (dataISO = null) => {
        if (typeof dataISO === "string" && REGEX_DATA_ISO_SIMPLES.test(dataISO)) {
          const [ano, mes] = dataISO.split("-").map(Number);
          estado.calendario = {
            ...estado.calendario,
            modo: "mensal",
            ano,
            mes,
          };
          renderizarAbaAtiva("calendario");
        }
        navegarParaAba("calendario");
      },
    });
  }

  if (deveRenderizar("calendario")) {
    renderCalendario(paineisAbas.calendario.interno, {
      estadoCalendario: estado.calendario,
      gruposConfig: estado.gruposConfig,
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      excecoesGrupo,
      horariosPersonalizados,
      dataHojeISO: estado.dataHojeISO,
      dialogoDetalhes: elDialogoDetalhes,
      onAtualizarEstado: (parcial) => {
        if (Object.prototype.hasOwnProperty.call(parcial, "grupoComparacaoId")) {
          salvarGrupoComparacao(parcial.grupoComparacaoId);
        }
        estado.calendario = { ...estado.calendario, ...parcial };
        renderizarAbaAtiva("calendario");
      },
    });
  }

  if (deveRenderizar("excecoes")) {
    renderExcecoes(paineisAbas.excecoes.interno, {
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      estadoTela: estado.telaExcecoes,
      onAtualizarEstadoTela: (parcial) => {
        estado.telaExcecoes = { ...estado.telaExcecoes, ...parcial };
        renderizarAbaAtiva("excecoes");
      },
      onSalvarPeriodo: ({ inicioISO, fimISO, tipo, obs, confirmarSubstituicao }) => {
        try {
          estado.dadosLocais = salvarExcecaoPeriodo(obterStorageSeguro(), estado.dadosLocais, {
            grupoId,
            inicioISO,
            fimISO,
            tipo,
            obs,
            confirmarSubstituicao,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            obs: "",
            conflitoPendente: null,
            mensagem:
              inicioISO === fimISO
                ? "Exceção salva com sucesso."
                : "Período de exceções salvo com sucesso.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível salvar a exceção.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onCriarTroca: ({ dataFolga, dataTrabalho, obs }) => {
        try {
          estado.dadosLocais = criarTrocaFolga(obterStorageSeguro(), estado.dadosLocais, {
            grupo: estado.grupoAtivo,
            feriados: estado.feriados,
            dataFolga,
            dataTrabalho,
            obs,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            trocaDataTrabalho: "",
            trocaObs: "",
            mensagem: "Troca de folga registrada com sucesso.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível registrar a troca.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onEditarTroca: ({ trocaId, novaDataFolga, novaDataTrabalho, obs }) => {
        try {
          estado.dadosLocais = editarTrocaFolga(obterStorageSeguro(), estado.dadosLocais, {
            grupo: estado.grupoAtivo,
            feriados: estado.feriados,
            trocaId,
            novaDataFolga,
            novaDataTrabalho,
            obs,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            trocaEmEdicao: null,
            trocaDataTrabalho: "",
            trocaObs: "",
            mensagem: "Troca de folga atualizada com sucesso.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível atualizar a troca.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverExcecao: (dataISO) => {
        try {
          estado.dadosLocais = removerExcecao(obterStorageSeguro(), estado.dadosLocais, {
            grupoId,
            dataISO,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            remocaoPendente: null,
            mensagem: "Exceção removida com sucesso.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            remocaoPendente: null,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível remover a exceção.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverPeriodo: (datas) => {
        try {
          const proximo = JSON.parse(JSON.stringify(estado.dadosLocais));
          const excecoesAlvo = proximo.excecoes && proximo.excecoes[grupoId];
          if (excecoesAlvo) {
            for (const d of datas) {
              delete excecoesAlvo[d];
            }
          }
          estado.dadosLocais = salvarDadosLocais(obterStorageSeguro(), proximo, {
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            remocaoPendente: null,
            mensagem: `Período removido (${datas.length} ${datas.length === 1 ? "dia" : "dias"}).`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaExcecoes = {
            ...estado.telaExcecoes,
            remocaoPendente: null,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível remover o período.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
    });
  }

  if (deveRenderizar("config")) {
    renderConfig(paineisAbas.config.interno, {
      gruposConfig: estado.gruposConfig,
      setor: estado.setorAtivo,
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      versaoApp: VERSAO_APP,
      estadoConfig: estado.telaConfig,
      onAtualizarEstadoConfig: (parcial) => {
        estado.telaConfig = { ...estado.telaConfig, ...parcial };
        renderizarAbaAtiva("config");
      },
      onTrocarSetor: trocarSetor,
      onTrocarGrupo: trocarGrupo,
      temaAtual: estado.temaPreferencia,
      onAlterarTema: (novoTema) => {
        definirTema(novoTema);
      },
      onSalvarHorarios: ({ padrao, domingoFeriado }) => {
        try {
          estado.dadosLocais = salvarHorariosPersonalizados(
            obterStorageSeguro(),
            estado.dadosLocais,
            {
              grupoId,
              padrao,
              domingoFeriado,
              bloqueado: estado.dadosBloqueados,
            },
          );
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: "Horários personalizados salvos com sucesso.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível salvar os horários.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onRestaurarHorarios: () => {
        try {
          estado.dadosLocais = salvarHorariosPersonalizados(
            obterStorageSeguro(),
            estado.dadosLocais,
            {
              grupoId,
              padrao: null,
              domingoFeriado: null,
              bloqueado: estado.dadosBloqueados,
            },
          );
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: "Horários restaurados para o padrão do grupo.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível restaurar os horários.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onImportarBackup: (textoJSON) => {
        try {
          const gruposIds = estado.gruposConfig.grupos.map((g) => g.id);
          estado.dadosLocais = importarBackupAtomico(obterStorageSeguro(), textoJSON, gruposIds);
          estado.dadosBloqueados = false;
          limparAlerta();

          const resGrupo = resolverGrupoSelecionado(estado.gruposConfig, estado.dadosLocais.grupoId);
          estado.setorAtivo = resolverSetorAtivo(estado.gruposConfig, estado.dadosLocais.setorId);
          estado.grupoAtivo = resGrupo.grupo;
          estado.precisaEscolherGrupo = resGrupo.precisaEscolher;
          atualizarCabecalhoGrupo();

          estado.telaConfig = {
            ...estado.telaConfig,
            backupPendente: null,
            mensagem: "Backup importado com sucesso.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            backupPendente: null,
            mensagem: erro instanceof Error ? erro.message : "Falha ao importar backup.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onApagarDados: () => {
        try {
          const grupoPadrao = estado.gruposConfig.grupos[0].id;
          estado.dadosLocais = apagarDadosLocais(obterStorageSeguro(), grupoPadrao);
          salvarGrupoComparacao(null);
          estado.calendario.grupoComparacaoId = null;
          estado.dadosBloqueados = false;
          limparAlerta();

          estado.setorAtivo = resolverSetorAtivo(estado.gruposConfig, null);
          estado.grupoAtivo = estado.gruposConfig.grupos[0];
          estado.precisaEscolherGrupo = false;
          atualizarCabecalhoGrupo();

          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoLimpeza: false,
            backupPendente: null,
            mensagem: "Todos os dados locais foram apagados.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoLimpeza: false,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível apagar os dados.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      podeInstalarPWA: Boolean(estado.eventoInstalacaoPWA),
      appInstalado: estaEmModoStandalone() || lerAppJaInstalado(),
      emModoStandalone: estaEmModoStandalone(),
      onInstalarPWA: acionarInstalacaoPWA,
    });
  }
}

function verificarMudancaDeDia() {
  const antigoHoje = estado.dataHojeISO;
  const novoHoje = obterDataLocalHoje();
  if (novoHoje !== antigoHoje) {
    estado.dataHojeISO = novoHoje;
    if (estado.telaExcecoes.dataInicio === antigoHoje) {
      estado.telaExcecoes.dataInicio = novoHoje;
      if (!estado.telaExcecoes.usarPeriodo || estado.telaExcecoes.dataFim === antigoHoje) {
        estado.telaExcecoes.dataFim = novoHoje;
      }
    }
    if (estado.telaExcecoes.trocaDataFolga === antigoHoje) {
      estado.telaExcecoes.trocaDataFolga = novoHoje;
    }
    renderizarAbaAtiva();
  }
}

function agendarProximaMeiaNoite() {
  if (timerMeiaNoite !== null) {
    clearTimeout(timerMeiaNoite);
    timerMeiaNoite = null;
  }

  const agora = new Date();
  const proximaMeiaNoite = new Date(
    agora.getFullYear(),
    agora.getMonth(),
    agora.getDate() + 1,
    0,
    0,
    1,
    0,
  );
  const atrasoMs = Math.max(1000, proximaMeiaNoite.getTime() - agora.getTime());

  timerMeiaNoite = setTimeout(() => {
    verificarMudancaDeDia();
    agendarProximaMeiaNoite();
  }, atrasoMs);
}

function registrarObservadoresDeCiclo() {
  agendarProximaMeiaNoite();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      registrarAtividadeSessao();
      return;
    }
    if (document.visibilityState === "visible") {
      if (verificarNovaSessao()) {
        registrarAtividadeSessao();
        const encerrar = exibirSplashAnimada();
        encerrar();
      } else {
        registrarAtividadeSessao();
      }
      verificarMudancaDeDia();
      agendarProximaMeiaNoite();
      if (registroSW) {
        registroSW.update().catch(() => {});
      }
    }
  });

  window.addEventListener("pageshow", () => {
    verificarMudancaDeDia();
    agendarProximaMeiaNoite();
  });

  window.addEventListener("focus", () => {
    verificarMudancaDeDia();
  });
}

async function carregarDadosIniciais() {
  const [respGrupos, respFeriados] = await Promise.all([
    fetch("./data/grupos.json"),
    fetch("./data/feriados.json"),
  ]);

  if (!respGrupos.ok) {
    throw new Error("Não foi possível carregar os dados dos grupos.");
  }
  if (!respFeriados.ok) {
    throw new Error("Não foi possível carregar os dados de feriados.");
  }

  const gruposJson = await respGrupos.json();
  const feriadosJson = await respFeriados.json();

  validarGruposConfig(gruposJson);
  validarFeriadosConfig(feriadosJson);

  estado.gruposConfig = gruposJson;
  estado.feriados = feriadosJson;

  const storage = obterStorageSeguro();
  const grupoPadraoId = gruposJson.grupos[0].id;
  let temEscolhaSalva = false;
  try {
    temEscolhaSalva = Boolean(storage && storage.getItem(CHAVE_STORAGE));
  } catch {
    temEscolhaSalva = false;
  }

  const leitura = carregarDadosLocais(storage, grupoPadraoId);
  estado.dadosLocais = leitura.dados;
  estado.dadosBloqueados = leitura.bloqueado;

  if (!leitura.ok && leitura.erro) {
    mostrarAlerta(leitura.erro, "erro");
  }

  const resGrupo = resolverGrupoSelecionado(gruposJson, estado.dadosLocais.grupoId);
  if (!temEscolhaSalva && !leitura.bloqueado) {
    // Primeiro acesso: solicita que o usuário escolha setor e grupo em 2 etapas
    estado.setorAtivo = null;
    estado.grupoAtivo = null;
    estado.etapaEscolhaInicial = "setor";
    estado.precisaEscolherGrupo = true;
  } else {
    estado.setorAtivo = resolverSetorAtivo(gruposJson, estado.dadosLocais.setorId);
    estado.grupoAtivo = resGrupo.grupo;
    estado.precisaEscolherGrupo = resGrupo.precisaEscolher;
    if (resGrupo.aviso && !leitura.erro) {
      mostrarAlerta(resGrupo.aviso, "aviso");
    }
  }

  const compSalvo = lerGrupoComparacaoSalvo();
  if (
    compSalvo &&
    (!estado.grupoAtivo || compSalvo !== estado.grupoAtivo.id) &&
    gruposJson.grupos.some((g) => g.id === compSalvo)
  ) {
    estado.calendario.grupoComparacaoId = compSalvo;
  }

  atualizarCabecalhoGrupo();
  solicitarPersistenciaArmazenamento();
}

function estaEmModoStandalone() {
  return (
    (typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true
  );
}

function lerAppJaInstalado() {
  try {
    return window.localStorage.getItem(CHAVE_APP_INSTALADO) === "1";
  } catch {
    return false;
  }
}

function salvarAppJaInstalado(instalado) {
  try {
    if (instalado) {
      window.localStorage.setItem(CHAVE_APP_INSTALADO, "1");
    } else {
      window.localStorage.removeItem(CHAVE_APP_INSTALADO);
    }
  } catch {
    // Ignora indisponibilidade de localStorage
  }
}

function ehDispositivoIOS() {
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
}

function renderizarBannerInstalacao() {
  if (!elBannerInstalacao) return;

  if (
    !estado.mostrarConviteInstalacao ||
    estaEmModoStandalone() ||
    (lerAppJaInstalado() && !estado.eventoInstalacaoPWA)
  ) {
    elBannerInstalacao.replaceChildren();
    elBannerInstalacao.hidden = true;
    return;
  }

  elBannerInstalacao.replaceChildren();
  const wrapper = document.createElement("div");
  wrapper.className = "banner-instalacao-conteudo";

  const blocoTexto = document.createElement("div");
  blocoTexto.className = "banner-instalacao-texto";

  const titulo = document.createElement("strong");
  titulo.className = "banner-instalacao-titulo";
  titulo.textContent = "Instale o Escala FC no seu celular";

  const desc = document.createElement("p");
  desc.className = "banner-instalacao-desc";

  const acoes = document.createElement("div");
  acoes.className = "banner-instalacao-acoes";

  if (estado.eventoInstalacaoPWA) {
    desc.textContent =
      "Acesse sua escala direto da tela inicial e consulte mesmo sem internet.";
    const btnInstalar = document.createElement("button");
    btnInstalar.type = "button";
    btnInstalar.className = "btn btn-primario btn-compacto";
    btnInstalar.textContent = "Instalar app";
    btnInstalar.addEventListener("click", acionarInstalacaoPWA);
    acoes.append(btnInstalar);
  } else if (ehDispositivoIOS()) {
    desc.textContent =
      'No Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início" para usar como aplicativo.';
  } else {
    desc.textContent =
      'Abra o menu do navegador e toque em "Instalar app" ou "Adicionar à tela inicial" para acessar mais rápido.';
  }

  const btnFechar = document.createElement("button");
  btnFechar.type = "button";
  btnFechar.className = "btn btn-secundario btn-compacto";
  btnFechar.textContent = estado.eventoInstalacaoPWA ? "Agora não" : "Entendi";
  btnFechar.addEventListener("click", () => {
    estado.mostrarConviteInstalacao = false;
    renderizarBannerInstalacao();
  });
  acoes.append(btnFechar);

  blocoTexto.append(titulo, desc);
  wrapper.append(blocoTexto, acoes);
  elBannerInstalacao.append(wrapper);
  elBannerInstalacao.hidden = false;
}

async function acionarInstalacaoPWA() {
  const evento = estado.eventoInstalacaoPWA;
  if (!evento) return;
  try {
    evento.prompt();
    const escolha = await evento.userChoice;
    if (escolha && escolha.outcome === "accepted") {
      estado.mostrarConviteInstalacao = false;
    }
  } catch {
    // Usuário cancelou ou navegador bloqueou o prompt
  } finally {
    estado.eventoInstalacaoPWA = null;
    renderizarBannerInstalacao();
    if (!estado.precisaEscolherGrupo && estado.grupoAtivo) {
      renderizarAbaAtiva("config");
    }
  }
}

function configurarInstalacaoPWA() {
  if (estaEmModoStandalone()) {
    salvarAppJaInstalado(true);
  }

  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    salvarAppJaInstalado(false);
    estado.eventoInstalacaoPWA = evento;
    renderizarBannerInstalacao();
    if (!estado.precisaEscolherGrupo && estado.grupoAtivo) {
      renderizarAbaAtiva("config");
    }
  });

  window.addEventListener("appinstalled", () => {
    salvarAppJaInstalado(true);
    estado.eventoInstalacaoPWA = null;
    estado.mostrarConviteInstalacao = false;
    renderizarBannerInstalacao();
    if (!estado.precisaEscolherGrupo && estado.grupoAtivo) {
      estado.telaConfig = {
        ...estado.telaConfig,
        mensagem: "Aplicativo instalado com sucesso.",
        tipoMensagem: "sucesso",
      };
      renderizarAbaAtiva("config");
    }
  });
}

function exibirBannerAtualizacao(worker) {
  estado.swAguardando = worker;
  if (elBannerAtualizacao) {
    elBannerAtualizacao.hidden = false;
  }
}

function ativarAtualizacaoSW(worker) {
  if (!worker) return;
  atualizacaoSolicitada = true;
  if (elBtnAtualizarApp) {
    elBtnAtualizarApp.disabled = true;
    elBtnAtualizarApp.textContent = "Atualizando...";
  }
  worker.postMessage({ tipo: "ATIVAR_ATUALIZACAO" });
}

async function voltarAoInicioEAtualizar() {
  if (elBtnMarcaInicio) {
    elBtnMarcaInicio.classList.add("atualizando");
    setTimeout(() => {
      elBtnMarcaInicio.classList.remove("atualizando");
    }, 320);
  }

  // Se já houver nova versão aguardando, ativa e recarrega imediatamente
  if (estado.swAguardando) {
    ativarAtualizacaoSW(estado.swAguardando);
    return;
  }

  // Retorna para a aba Início (ou rola suavemente para o topo se já estiver nela)
  if (!estado.precisaEscolherGrupo && estado.grupoAtivo) {
    if (estado.abaAtiva !== "inicio") {
      navegarParaAba("inicio");
    } else if (paineisAbas && paineisAbas.inicio) {
      paineisAbas.inicio.painel.scrollTo({
        top: 0,
        behavior: prefereMovimentoReduzido() ? "auto" : "smooth",
      });
    }
  }

  // Atualiza a data atual e re-renderiza
  const hojeAtual = obterDataLocalHoje();
  if (hojeAtual !== estado.dataHojeISO) {
    estado.dataHojeISO = hojeAtual;
  }
  renderizarAbaAtiva();

  // Força verificação de atualização no Service Worker (e aplica na hora se houver versão nova)
  if (registroSW) {
    atualizarAoEncontrarSW = true;
    if (timerAtualizarMarca !== null) clearTimeout(timerAtualizarMarca);
    try {
      await registroSW.update();
      if (registroSW.waiting) {
        ativarAtualizacaoSW(registroSW.waiting);
        return;
      }
    } catch {
      // Offline ou indisponível: segue funcionando normalmente
    } finally {
      timerAtualizarMarca = setTimeout(() => {
        atualizarAoEncontrarSW = false;
        timerAtualizarMarca = null;
      }, 6000);
    }
  }
}

function registrarServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  if (elBtnAtualizarApp) {
    elBtnAtualizarApp.addEventListener("click", () => {
      ativarAtualizacaoSW(estado.swAguardando);
    });
  }

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (atualizacaoSolicitada && !recarregouPorAtualizacao) {
      recarregouPorAtualizacao = true;
      window.location.reload();
    }
  });

  window.addEventListener("load", async () => {
    try {
      const registro = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
      registroSW = registro;

      if (registro.waiting) {
        if (atualizarAoEncontrarSW) {
          ativarAtualizacaoSW(registro.waiting);
        } else {
          exibirBannerAtualizacao(registro.waiting);
        }
      }

      registro.addEventListener("updatefound", () => {
        const novoWorker = registro.installing;
        if (!novoWorker) return;
        novoWorker.addEventListener("statechange", () => {
          if (novoWorker.state === "installed" && navigator.serviceWorker.controller) {
            if (atualizarAoEncontrarSW) {
              ativarAtualizacaoSW(novoWorker);
            } else {
              exibirBannerAtualizacao(novoWorker);
            }
          }
        });
      });
    } catch {
      // Falha ao registrar Service Worker não deve impedir o uso online
    }
  });
}

function resolverTemaEfetivo(preferencia) {
  if (preferencia === "claro") return "claro";
  if (preferencia === "sistema") {
    const prefereClaro =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: light)").matches;
    return prefereClaro ? "claro" : "escuro";
  }
  return "escuro";
}

function aplicarTema(preferencia) {
  const efetivo = resolverTemaEfetivo(preferencia);
  document.documentElement.setAttribute("data-tema", efetivo);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", efetivo === "claro" ? "#f6f7f9" : "#090a0c");
  }
}

let timerTransicaoTema = null;

function definirTema(preferencia) {
  const valido = ["escuro", "claro", "sistema"].includes(preferencia) ? preferencia : "escuro";
  estado.temaPreferencia = valido;
  try {
    window.localStorage.setItem(CHAVE_TEMA, valido);
  } catch {
    // Ignora indisponibilidade de localStorage
  }

  if (!prefereMovimentoReduzido()) {
    document.documentElement.classList.add("tema-transicao");
    if (timerTransicaoTema !== null) clearTimeout(timerTransicaoTema);
    timerTransicaoTema = setTimeout(() => {
      document.documentElement.classList.remove("tema-transicao");
      timerTransicaoTema = null;
    }, 360);
  }

  aplicarTema(valido);
}

function configurarTema() {
  let salvo = "escuro";
  try {
    const lido = window.localStorage.getItem(CHAVE_TEMA);
    if (lido === "escuro" || lido === "claro" || lido === "sistema") {
      salvo = lido;
    }
  } catch {
    salvo = "escuro";
  }
  estado.temaPreferencia = salvo;
  aplicarTema(salvo);

  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const listener = () => {
      if (estado.temaPreferencia === "sistema") {
        aplicarTema("sistema");
      }
    };
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", listener);
    }
  }
}

function configurarRedimensionamentoTrilhos() {
  window.addEventListener("resize", () => {
    alinharTrilhoNaAbaAtiva(false);
    const calTrilho = elConteudo.querySelector(".cal-trilho");
    if (calTrilho) {
      const segundoSlide = calTrilho.children[1];
      if (segundoSlide && segundoSlide.offsetLeft > 0) {
        calTrilho.scrollLeft = segundoSlide.offsetLeft;
      } else if (calTrilho.clientWidth > 0) {
        calTrilho.scrollLeft = calTrilho.clientWidth;
      }
    }
  });
}

function registrarAtividadeSessao() {
  try {
    window.localStorage.setItem(CHAVE_ULTIMA_SESSAO, String(Date.now()));
  } catch {
    // Ignora indisponibilidade de localStorage
  }
}

function verificarNovaSessao() {
  try {
    const salvo = window.localStorage.getItem(CHAVE_ULTIMA_SESSAO);
    if (!salvo) return true;
    const ultimoTS = Number(salvo);
    if (!Number.isFinite(ultimoTS)) return true;
    return Date.now() - ultimoTS >= DURACAO_SESSAO_MS;
  } catch {
    return false;
  }
}

function exibirSplashAnimada() {
  if (!elSplashAbertura || prefereMovimentoReduzido()) {
    return () => {};
  }

  elSplashAbertura.classList.remove("saindo");
  elSplashAbertura.hidden = false;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", "#22c55e");
  }

  const inicioTS = Date.now();

  return () => {
    const decorrido = Date.now() - inicioTS;
    const restante = Math.max(0, DURACAO_SPLASH_MS - decorrido);

    setTimeout(() => {
      aplicarTema(estado.temaPreferencia);
      elSplashAbertura.classList.add("saindo");
      setTimeout(() => {
        elSplashAbertura.hidden = true;
        elSplashAbertura.classList.remove("saindo");
      }, 340);
    }, restante);
  };
}

function iniciarSplashSeNovaSessao() {
  const novaSessao = verificarNovaSessao();
  registrarAtividadeSessao();

  if (!novaSessao) {
    return () => {};
  }

  return exibirSplashAnimada();
}

async function iniciar() {
  configurarTema();
  const encerrarSplash = iniciarSplashSeNovaSessao();
  configurarAvisoPrimeiraAbertura();
  configurarDialogoBackdrop(elDialogoDetalhes);
  configurarAnimacaoAcordeoes();
  configurarRedimensionamentoTrilhos();
  configurarInstalacaoPWA();
  registrarServiceWorker();

  for (const botao of botoesNav) {
    botao.addEventListener("click", () => {
      navegarParaAba(botao.dataset.aba);
    });
  }

  if (elBtnMarcaInicio) {
    elBtnMarcaInicio.addEventListener("click", () => {
      voltarAoInicioEAtualizar();
    });
  }

  try {
    limparAlerta();
    await carregarDadosIniciais();
    registrarObservadoresDeCiclo();
    renderizarAbaAtiva();
    renderizarBannerNovidade();
    encerrarSplash();
  } catch (erro) {
    encerrarSplash();
    elSubtituloGrupo.textContent = "Erro ao carregar";
    mostrarAlerta(
      erro instanceof Error ? erro.message : "Erro inesperado ao carregar o app.",
      "erro",
    );
    elTrilhoAbas = null;
    paineisAbas = null;
    elConteudo.replaceChildren();
    const wrapper = document.createElement("div");
    wrapper.className = "conteudo-simples";
    const interno = document.createElement("div");
    interno.className = "conteudo-simples-interno";
    const cardErro = document.createElement("section");
    cardErro.className = "card";
    const p = document.createElement("p");
    p.className = "texto-suave";
    p.textContent =
      "Não foi possível inicializar a escala. Recarregue a página para tentar novamente.";
    cardErro.append(p);
    interno.append(cardErro);
    wrapper.append(interno, criarRodapeApp());
    elConteudo.append(wrapper);
  }
}

iniciar();
