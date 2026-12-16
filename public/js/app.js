import {
  obterDataLocalHoje,
  validarFeriadosConfig,
  validarGruposConfig,
} from "./motor.js";
import { renderCalendario } from "./views/calendario.js";
import { renderInicio } from "./views/inicio.js";
import { renderExcecoes } from "./views/excecoes.js";
import { renderConfig } from "./views/config.js";

const estado = {
  abaAtiva: "inicio",
  dataHojeISO: obterDataLocalHoje(),
  gruposConfig: null,
  feriados: {},
  grupoAtivo: null,
  excecoesPorGrupo: {},
  dataExcecaoPendente: null,
  calendario: {
    modo: "mensal",
    ano: Number(obterDataLocalHoje().slice(0, 4)),
    mes: Number(obterDataLocalHoje().slice(5, 7)),
  },
};

const elConteudo = document.getElementById("conteudo-principal");
const elSubtituloGrupo = document.getElementById("subtitulo-grupo");
const elBannerAlerta = document.getElementById("banner-alerta");
const elBannerPrimeiraAbertura = document.getElementById("banner-primeira-abertura");
const elBtnFecharAviso = document.getElementById("btn-fechar-aviso");
const elDialogoDetalhes = document.getElementById("modal-detalhes-dia");
const botoesNav = Array.from(document.querySelectorAll(".nav-item[data-aba]"));

let timerMeiaNoite = null;

function mostrarAlerta(mensagem, tipo = "aviso") {
  elBannerAlerta.textContent = mensagem;
  elBannerAlerta.className = tipo === "erro" ? "banner-alerta erro" : "banner-alerta";
  elBannerAlerta.hidden = false;
}

function limparAlerta() {
  elBannerAlerta.textContent = "";
  elBannerAlerta.hidden = true;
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

function atualizarNavegacao() {
  for (const botao of botoesNav) {
    const ativo = botao.dataset.aba === estado.abaAtiva;
    botao.setAttribute("aria-current", ativo ? "page" : "false");
  }
}

function renderizarAbaAtiva() {
  atualizarNavegacao();

  if (!estado.grupoAtivo) {
    return;
  }

  const excecoesGrupo = estado.excecoesPorGrupo[estado.grupoAtivo.id] || {};

  if (estado.abaAtiva === "calendario") {
    renderCalendario(elConteudo, {
      estadoCalendario: estado.calendario,
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      excecoesGrupo,
      dataHojeISO: estado.dataHojeISO,
      dialogoDetalhes: elDialogoDetalhes,
      onAtualizarEstado: (parcial) => {
        estado.calendario = { ...estado.calendario, ...parcial };
        renderizarAbaAtiva();
      },
      onAbrirExcecao: (dataISO) => {
        estado.dataExcecaoPendente = dataISO;
        estado.abaAtiva = "excecoes";
        renderizarAbaAtiva();
      },
    });
  } else if (estado.abaAtiva === "inicio") {
    renderInicio(elConteudo, {
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      excecoesGrupo,
      dataHojeISO: estado.dataHojeISO,
      dialogoDetalhes: elDialogoDetalhes,
      onAbrirExcecao: (dataISO) => {
        estado.dataExcecaoPendente = dataISO;
        estado.abaAtiva = "excecoes";
        renderizarAbaAtiva();
      },
      onIrParaCalendario: () => {
        estado.abaAtiva = "calendario";
        renderizarAbaAtiva();
      },
    });
  } else if (estado.abaAtiva === "excecoes") {
    renderExcecoes(elConteudo, {
      grupo: estado.grupoAtivo,
      dataSelecionada: estado.dataExcecaoPendente,
    });
  } else if (estado.abaAtiva === "config") {
    renderConfig(elConteudo, {
      grupo: estado.grupoAtivo,
    });
  }
}

function verificarMudancaDeDia() {
  const novoHoje = obterDataLocalHoje();
  if (novoHoje !== estado.dataHojeISO) {
    estado.dataHojeISO = novoHoje;
    renderizarAbaAtiva();
  }
}

/**
 * Agenda atualização na próxima meia-noite local, recalculando a cada virada
 * sem presumir duração fixa de 24h (seção 5).
 */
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

function registrarObservadoresDeDia() {
  agendarProximaMeiaNoite();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      verificarMudancaDeDia();
      agendarProximaMeiaNoite();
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
  estado.grupoAtivo = gruposJson.grupos[0];

  elSubtituloGrupo.textContent = `Grupo ${estado.grupoAtivo.nome} · Prevenção de Perdas`;
}

async function iniciar() {
  configurarAvisoPrimeiraAbertura();
  configurarDialogoBackdrop(elDialogoDetalhes);

  for (const botao of botoesNav) {
    botao.addEventListener("click", () => {
      estado.abaAtiva = botao.dataset.aba;
      renderizarAbaAtiva();
    });
  }

  try {
    limparAlerta();
    await carregarDadosIniciais();
    registrarObservadoresDeDia();
    renderizarAbaAtiva();
  } catch (erro) {
    elSubtituloGrupo.textContent = "Erro ao carregar";
    mostrarAlerta(erro instanceof Error ? erro.message : "Erro inesperado ao carregar o app.", "erro");
    elConteudo.replaceChildren();
    const cardErro = document.createElement("section");
    cardErro.className = "card";
    const p = document.createElement("p");
    p.className = "texto-suave";
    p.textContent = "Não foi possível inicializar a escala. Recarregue a página para tentar novamente.";
    cardErro.append(p);
    elConteudo.append(cardErro);
  }
}

iniciar();
