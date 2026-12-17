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
import { criarSeletorGrupos, obterHorariosDoTurno, renderConfig } from "./views/config.js";

const VERSAO_APP = "1.1.7";
const CHAVE_TEMA = "escala-fc:tema";
const ORDEM_ABAS = ["inicio", "calendario", "excecoes", "config"];

const estado = {
  abaAtiva: "inicio",
  temaPreferencia: "escuro",
  dataHojeISO: obterDataLocalHoje(),
  gruposConfig: null,
  feriados: {},
  grupoAtivo: null,
  precisaEscolherGrupo: false,
  turnoInicial: "abertura",
  avisoEscolhaGrupo: null,
  dadosLocais: criarDadosVazios("d4"),
  dadosBloqueados: false,
  calendario: {
    modo: "mensal",
    ano: Number(obterDataLocalHoje().slice(0, 4)),
    mes: Number(obterDataLocalHoje().slice(5, 7)),
  },
  telaExcecoes: {
    modo: "excecao",
    dataInicio: obterDataLocalHoje(),
    usarPeriodo: false,
    dataFim: obterDataLocalHoje(),
    tipo: "folga_extra",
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
const elSubtituloGrupo = document.getElementById("subtitulo-grupo");
const elBannerAlerta = document.getElementById("banner-alerta");
const elBannerPrimeiraAbertura = document.getElementById("banner-primeira-abertura");
const elBtnFecharAviso = document.getElementById("btn-fechar-aviso");
const elBannerAtualizacao = document.getElementById("banner-atualizacao");
const elBtnAtualizarApp = document.getElementById("btn-atualizar-app");
const elBannerInstalacao = document.getElementById("banner-instalacao");
const elDialogoDetalhes = document.getElementById("modal-detalhes-dia");
const botoesNav = Array.from(document.querySelectorAll(".nav-item[data-aba]"));

let timerMeiaNoite = null;
let atualizacaoSolicitada = false;
let recarregouPorAtualizacao = false;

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

function atualizarCabecalhoGrupo() {
  if (estado.grupoAtivo) {
    elSubtituloGrupo.textContent = `Grupo ${estado.grupoAtivo.nome} · Prevenção de Perdas`;
  } else {
    elSubtituloGrupo.textContent = "Selecione seu grupo";
  }
}

function navegarParaAba(novaAba) {
  if (novaAba === estado.abaAtiva) return;
  const idxAtual = ORDEM_ABAS.indexOf(estado.abaAtiva);
  const idxNovo = ORDEM_ABAS.indexOf(novaAba);
  const classeAnim = idxNovo > idxAtual ? "aba-animar-avancar" : "aba-animar-voltar";

  estado.abaAtiva = novaAba;
  elConteudo.classList.remove("aba-animar-avancar", "aba-animar-voltar");
  renderizarAbaAtiva();
  // Força reinício da animação de transição de aba
  void elConteudo.offsetWidth;
  elConteudo.classList.add(classeAnim);

  if (typeof window.scrollTo === "function") {
    window.scrollTo({ top: 0, behavior: "instant" });
  }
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
      tipo: existente ? existente.tipo : "folga_extra",
      obs: existente ? existente.obs || "" : "",
      trocaEmEdicao: null,
      conflitoPendente: null,
      remocaoPendente: null,
      mensagem: null,
    };
  }

  navegarParaAba("excecoes");
}

function renderizarSeletorGrupoObrigatorio() {
  elConteudo.replaceChildren();
  const card = document.createElement("section");
  card.className = "card";

  const titulo = document.createElement("h2");
  titulo.className = "titulo-secao";
  titulo.textContent = "Configure sua escala";

  const desc = document.createElement("p");
  desc.className = "texto-suave";
  desc.textContent =
    "Escolha seu turno principal e seu grupo. Você poderá alterar tudo depois em Configurações.";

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

  card.append(titulo, desc, blocoTurno, tituloGrupo);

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
    grupoAtivoId: null,
    onSelecionarGrupo: (novoGrupoId) => {
      estado.avisoEscolhaGrupo = null;
      if (!estaEmModoStandalone()) {
        estado.mostrarConviteInstalacao = true;
      }
      trocarGrupo(novoGrupoId, obterHorariosDoTurno(estado.turnoInicial));
      renderizarBannerInstalacao();
    },
    onClicarEmBreve: (item) => {
      estado.avisoEscolhaGrupo = `O grupo ${item.nome} (${item.categoria}) será cadastrado em breve. Por enquanto, apenas o grupo D4 está disponível.`;
      renderizarSeletorGrupoObrigatorio();
    },
  });

  card.append(seletor);
  elConteudo.append(card);
}

function trocarGrupo(novoGrupoId, horariosIniciais = null) {
  const encontrado = estado.gruposConfig.grupos.find((g) => g.id === novoGrupoId);
  if (!encontrado) return;

  estado.grupoAtivo = encontrado;
  estado.precisaEscolherGrupo = false;
  atualizarCabecalhoGrupo();

  let proximoDados = { ...estado.dadosLocais, grupoId: novoGrupoId };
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

function renderizarAbaAtiva() {
  atualizarNavegacao();

  if (estado.precisaEscolherGrupo || !estado.grupoAtivo) {
    renderizarSeletorGrupoObrigatorio();
    return;
  }

  const grupoId = estado.grupoAtivo.id;
  const excecoesGrupo = (estado.dadosLocais.excecoes && estado.dadosLocais.excecoes[grupoId]) || {};
  const horariosPersonalizados =
    (estado.dadosLocais.horariosPersonalizados && estado.dadosLocais.horariosPersonalizados[grupoId]) || null;

  if (estado.abaAtiva === "calendario") {
    renderCalendario(elConteudo, {
      estadoCalendario: estado.calendario,
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      excecoesGrupo,
      horariosPersonalizados,
      dataHojeISO: estado.dataHojeISO,
      dialogoDetalhes: elDialogoDetalhes,
      onAtualizarEstado: (parcial) => {
        estado.calendario = { ...estado.calendario, ...parcial };
        renderizarAbaAtiva();
        estado.calendario.direcaoAnimacao = null;
      },
      onAbrirExcecao: abrirTelaExcecaoNaData,
    });
  } else if (estado.abaAtiva === "inicio") {
    renderInicio(elConteudo, {
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      excecoesGrupo,
      horariosPersonalizados,
      dataHojeISO: estado.dataHojeISO,
      dialogoDetalhes: elDialogoDetalhes,
      onAbrirExcecao: abrirTelaExcecaoNaData,
      onIrParaCalendario: () => {
        navegarParaAba("calendario");
      },
    });
  } else if (estado.abaAtiva === "excecoes") {
    renderExcecoes(elConteudo, {
      grupo: estado.grupoAtivo,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      estadoTela: estado.telaExcecoes,
      onAtualizarEstadoTela: (parcial) => {
        estado.telaExcecoes = { ...estado.telaExcecoes, ...parcial };
        renderizarAbaAtiva();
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
    });
  } else if (estado.abaAtiva === "config") {
    renderConfig(elConteudo, {
      gruposConfig: estado.gruposConfig,
      grupo: estado.grupoAtivo,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      versaoApp: VERSAO_APP,
      estadoConfig: estado.telaConfig,
      onAtualizarEstadoConfig: (parcial) => {
        estado.telaConfig = { ...estado.telaConfig, ...parcial };
        renderizarAbaAtiva();
      },
      onTrocarGrupo: trocarGrupo,
      temaAtual: estado.temaPreferencia,
      onAlterarTema: (novoTema) => {
        definirTema(novoTema);
        renderizarAbaAtiva();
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
          estado.dadosBloqueados = false;
          limparAlerta();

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
      onInstalarPWA: acionarInstalacaoPWA,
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
    // Primeiro acesso: solicita que o usuário escolha seu grupo
    estado.grupoAtivo = null;
    estado.precisaEscolherGrupo = true;
  } else {
    estado.grupoAtivo = resGrupo.grupo;
    estado.precisaEscolherGrupo = resGrupo.precisaEscolher;
    if (resGrupo.aviso && !leitura.erro) {
      mostrarAlerta(resGrupo.aviso, "aviso");
    }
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

function ehDispositivoIOS() {
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
}

function renderizarBannerInstalacao() {
  if (!elBannerInstalacao) return;

  if (!estado.mostrarConviteInstalacao || estaEmModoStandalone()) {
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
    if (estado.abaAtiva === "config") {
      renderizarAbaAtiva();
    }
  }
}

function configurarInstalacaoPWA() {
  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    estado.eventoInstalacaoPWA = evento;
    renderizarBannerInstalacao();
    if (estado.abaAtiva === "config") {
      renderizarAbaAtiva();
    }
  });

  window.addEventListener("appinstalled", () => {
    estado.eventoInstalacaoPWA = null;
    estado.mostrarConviteInstalacao = false;
    renderizarBannerInstalacao();
    if (estado.abaAtiva === "config") {
      estado.telaConfig = {
        ...estado.telaConfig,
        mensagem: "Aplicativo instalado com sucesso.",
        tipoMensagem: "sucesso",
      };
      renderizarAbaAtiva();
    }
  });
}

function exibirBannerAtualizacao(worker) {
  estado.swAguardando = worker;
  if (elBannerAtualizacao) {
    elBannerAtualizacao.hidden = false;
  }
}

function registrarServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  if (elBtnAtualizarApp) {
    elBtnAtualizarApp.addEventListener("click", () => {
      if (!estado.swAguardando) return;
      atualizacaoSolicitada = true;
      elBtnAtualizarApp.disabled = true;
      elBtnAtualizarApp.textContent = "Atualizando...";
      estado.swAguardando.postMessage({ tipo: "ATIVAR_ATUALIZACAO" });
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

      if (registro.waiting) {
        exibirBannerAtualizacao(registro.waiting);
      }

      registro.addEventListener("updatefound", () => {
        const novoWorker = registro.installing;
        if (!novoWorker) return;
        novoWorker.addEventListener("statechange", () => {
          if (novoWorker.state === "installed" && navigator.serviceWorker.controller) {
            exibirBannerAtualizacao(novoWorker);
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

function definirTema(preferencia) {
  const valido = ["escuro", "claro", "sistema"].includes(preferencia) ? preferencia : "escuro";
  estado.temaPreferencia = valido;
  try {
    window.localStorage.setItem(CHAVE_TEMA, valido);
  } catch {
    // Ignora indisponibilidade de localStorage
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

function configurarSwipeEntreAbas() {
  let inicioX = null;
  let inicioY = null;
  let alvoIgnorado = false;

  elConteudo.addEventListener(
    "touchstart",
    (evento) => {
      if (evento.touches.length !== 1 || estado.precisaEscolherGrupo || !estado.grupoAtivo) {
        inicioX = null;
        return;
      }
      const alvo = evento.target;
      // Não conflita com swipe da grade do calendário nem com campos de formulário
      alvoIgnorado = Boolean(
        alvo &&
          typeof alvo.closest === "function" &&
          alvo.closest(".cal-controles, input, textarea, select"),
      );
      if (alvoIgnorado) {
        inicioX = null;
        return;
      }
      inicioX = evento.touches[0].clientX;
      inicioY = evento.touches[0].clientY;
    },
    { passive: true },
  );

  elConteudo.addEventListener(
    "touchend",
    (evento) => {
      if (
        alvoIgnorado ||
        inicioX === null ||
        inicioY === null ||
        evento.changedTouches.length !== 1
      ) {
        inicioX = null;
        inicioY = null;
        alvoIgnorado = false;
        return;
      }

      const dx = evento.changedTouches[0].clientX - inicioX;
      const dy = evento.changedTouches[0].clientY - inicioY;
      inicioX = null;
      inicioY = null;

      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.5) {
        return;
      }

      const idxAtual = ORDEM_ABAS.indexOf(estado.abaAtiva);
      if (idxAtual === -1) return;

      if (dx < 0 && idxAtual < ORDEM_ABAS.length - 1) {
        navegarParaAba(ORDEM_ABAS[idxAtual + 1]);
      } else if (dx > 0 && idxAtual > 0) {
        navegarParaAba(ORDEM_ABAS[idxAtual - 1]);
      }
    },
    { passive: true },
  );
}

async function iniciar() {
  configurarTema();
  configurarAvisoPrimeiraAbertura();
  configurarDialogoBackdrop(elDialogoDetalhes);
  configurarSwipeEntreAbas();
  configurarInstalacaoPWA();
  registrarServiceWorker();

  elConteudo.addEventListener("animationend", () => {
    elConteudo.classList.remove("aba-animar-avancar", "aba-animar-voltar");
  });

  for (const botao of botoesNav) {
    botao.addEventListener("click", () => {
      navegarParaAba(botao.dataset.aba);
    });
  }

  try {
    limparAlerta();
    await carregarDadosIniciais();
    registrarObservadoresDeDia();
    renderizarAbaAtiva();
  } catch (erro) {
    elSubtituloGrupo.textContent = "Erro ao carregar";
    mostrarAlerta(
      erro instanceof Error ? erro.message : "Erro inesperado ao carregar o app.",
      "erro",
    );
    elConteudo.replaceChildren();
    const cardErro = document.createElement("section");
    cardErro.className = "card";
    const p = document.createElement("p");
    p.className = "texto-suave";
    p.textContent =
      "Não foi possível inicializar a escala. Recarregue a página para tentar novamente.";
    cardErro.append(p);
    elConteudo.append(cardErro);
  }
}

iniciar();
