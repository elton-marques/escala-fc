/**
 * Armazenamento local, gerenciamento atômico de exceções, trocas de folga,
 * horários personalizados e backup JSON da Escala FC.
 */

import {
  TIPOS_EXCECAO_VALIDOS,
  listarDatasNoPeriodo,
  paraTimestampUTC,
  resolverDia,
  validarHorarioJornada,
} from "./motor.js";

export const CHAVE_STORAGE = "escala-fc:dados";
export const VERSAO_STORAGE = 1;
export const MAX_OBS_LENGTH = 140;

const REGEX_ID_GRUPO = /^[a-z0-9][a-z0-9_-]*$/;

function ehObjetoSimples(valor) {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor);
}

function clonar(objeto) {
  return JSON.parse(JSON.stringify(objeto));
}

export function criarDadosVazios(grupoPadraoId = "d4") {
  return {
    versao: VERSAO_STORAGE,
    grupoId: grupoPadraoId,
    excecoes: {},
    horariosPersonalizados: {},
  };
}

export function gerarTrocaId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `troca-${crypto.randomUUID()}`;
  }
  return `troca-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Valida integralmente a estrutura de dados locais ou backup JSON (seção 8).
 * Lança Error descritivo se qualquer regra falhar.
 */
export function validarDadosArmazenados(dados, gruposValidosIds = null) {
  if (!ehObjetoSimples(dados)) {
    throw new Error("Dados inválidos: esperado objeto JSON.");
  }
  if (dados.versao !== VERSAO_STORAGE) {
    throw new Error(`Versão de dados não suportada: ${String(dados.versao)}.`);
  }
  if (typeof dados.grupoId !== "string" || !REGEX_ID_GRUPO.test(dados.grupoId)) {
    throw new Error(`Grupo selecionado inválido: "${String(dados.grupoId)}".`);
  }
  if (
    dados.setorId !== undefined &&
    dados.setorId !== null &&
    (typeof dados.setorId !== "string" || !REGEX_ID_GRUPO.test(dados.setorId))
  ) {
    throw new Error(`Setor selecionado inválido: "${String(dados.setorId)}".`);
  }
  if (Array.isArray(gruposValidosIds) && !gruposValidosIds.includes(dados.grupoId)) {
    throw new Error(`Grupo "${dados.grupoId}" não existe na configuração atual.`);
  }
  if (!ehObjetoSimples(dados.excecoes)) {
    throw new Error("Campo \"excecoes\" inválido.");
  }

  const trocasGlobais = new Map();

  for (const [grupoId, mapaDatas] of Object.entries(dados.excecoes)) {
    if (!REGEX_ID_GRUPO.test(grupoId)) {
      throw new Error(`Identificador de grupo inválido nas exceções: "${grupoId}".`);
    }
    if (!ehObjetoSimples(mapaDatas)) {
      throw new Error(`Mapa de exceções inválido para o grupo "${grupoId}".`);
    }

    for (const [dataISO, registro] of Object.entries(mapaDatas)) {
      paraTimestampUTC(dataISO);

      if (!ehObjetoSimples(registro)) {
        throw new Error(`Registro de exceção inválido em ${dataISO}.`);
      }
      if (!TIPOS_EXCECAO_VALIDOS.includes(registro.tipo)) {
        throw new Error(`Tipo de exceção inválido em ${dataISO}: "${String(registro.tipo)}".`);
      }
      if (typeof registro.obs !== "string") {
        throw new Error(`Observação inválida em ${dataISO}: esperado texto.`);
      }
      if (registro.obs.length > MAX_OBS_LENGTH) {
        throw new Error(`Observação em ${dataISO} excede o limite de ${MAX_OBS_LENGTH} caracteres.`);
      }
      if (registro.trocaId !== null) {
        if (typeof registro.trocaId !== "string" || registro.trocaId.trim().length === 0) {
          throw new Error(`trocaId inválido em ${dataISO}.`);
        }
        if (!trocasGlobais.has(registro.trocaId)) {
          trocasGlobais.set(registro.trocaId, []);
        }
        trocasGlobais.get(registro.trocaId).push({
          grupoId,
          dataISO,
          tipo: registro.tipo,
        });
      }
    }
  }

  // Integridade dos pares trocaId: exatamente 2 registros, mesmo grupo, datas diferentes, tipos complementares
  for (const [trocaId, registros] of trocasGlobais.entries()) {
    if (registros.length !== 2) {
      throw new Error(
        `Troca "${trocaId}" inconsistente: esperada exatamente uma dupla de registros (encontrado: ${registros.length}).`,
      );
    }
    const [a, b] = registros;
    if (a.grupoId !== b.grupoId) {
      throw new Error(`Troca "${trocaId}" referencia grupos diferentes.`);
    }
    if (a.dataISO === b.dataISO) {
      throw new Error(`Troca "${trocaId}" referencia a mesma data.`);
    }
    const tipos = new Set([a.tipo, b.tipo]);
    if (!(tipos.has("trabalho_extra") && tipos.has("folga_extra"))) {
      throw new Error(
        `Troca "${trocaId}" deve conter os tipos complementares trabalho_extra e folga_extra.`,
      );
    }
  }

  // Validação opcional de horariosPersonalizados
  if (dados.horariosPersonalizados !== undefined) {
    if (!ehObjetoSimples(dados.horariosPersonalizados)) {
      throw new Error("Campo \"horariosPersonalizados\" inválido.");
    }
    for (const [grupoId, conf] of Object.entries(dados.horariosPersonalizados)) {
      if (!REGEX_ID_GRUPO.test(grupoId)) {
        throw new Error(`Grupo inválido em horariosPersonalizados: "${grupoId}".`);
      }
      if (!ehObjetoSimples(conf)) {
        throw new Error(`Configuração de horários inválida para o grupo "${grupoId}".`);
      }
      if (conf.padrao !== undefined && conf.padrao !== null) {
        validarHorarioJornada(conf.padrao, `Horário padrão personalizado (${grupoId})`);
      }
      if (conf.domingoFeriado !== undefined && conf.domingoFeriado !== null) {
        validarHorarioJornada(
          conf.domingoFeriado,
          `Horário de domingos/feriados personalizado (${grupoId})`,
        );
      }
    }
  }

  return true;
}

function normalizarDados(dados) {
  const copia = clonar(dados);
  if (!copia.horariosPersonalizados) {
    copia.horariosPersonalizados = {};
  }
  return copia;
}

/**
 * Carrega dados do armazenamento local.
 * Se corrompido ou versão desconhecida, retorna bloqueado=true SEM sobrescrever o conteúdo existente.
 */
export function carregarDadosLocais(storage, grupoPadraoId = "d4") {
  if (!storage || typeof storage.getItem !== "function") {
    return {
      ok: false,
      bloqueado: false,
      dados: criarDadosVazios(grupoPadraoId),
      erro: "Armazenamento local indisponível neste navegador.",
    };
  }

  let bruto = null;
  try {
    bruto = storage.getItem(CHAVE_STORAGE);
  } catch {
    return {
      ok: false,
      bloqueado: false,
      dados: criarDadosVazios(grupoPadraoId),
      erro: "Não foi possível ler o armazenamento local.",
    };
  }

  if (bruto === null || bruto === "") {
    return {
      ok: true,
      bloqueado: false,
      dados: criarDadosVazios(grupoPadraoId),
      erro: null,
    };
  }

  try {
    const analisado = JSON.parse(bruto);
    validarDadosArmazenados(analisado);
    return {
      ok: true,
      bloqueado: false,
      dados: normalizarDados(analisado),
      erro: null,
    };
  } catch (erro) {
    return {
      ok: false,
      bloqueado: true,
      dados: criarDadosVazios(grupoPadraoId),
      erro: `Os dados locais salvos estão corrompidos ou em versão incompatível (${erro instanceof Error ? erro.message : "erro desconhecido"}). Nada foi sobrescrito automaticamente.`,
    };
  }
}

/**
 * Grava um snapshot validado no armazenamento local de forma atômica.
 * Se storage.setItem falhar, lança erro sem corromper dados anteriores.
 */
export function salvarDadosLocais(storage, dados, opcoes = {}) {
  const { bloqueado = false, permitirSobrescreverBloqueado = false } = opcoes;

  if (bloqueado && !permitirSobrescreverBloqueado) {
    throw new Error(
      "Gravação bloqueada porque existem dados locais corrompidos ou incompatíveis. Use Configurações para apagar os dados ou importar um backup válido.",
    );
  }

  validarDadosArmazenados(dados);
  const normalizado = normalizarDados(dados);
  const serializado = JSON.stringify(normalizado);

  if (!storage || typeof storage.setItem !== "function") {
    throw new Error("Armazenamento local indisponível para gravação.");
  }

  try {
    storage.setItem(CHAVE_STORAGE, serializado);
  } catch {
    throw new Error(
      "Não foi possível salvar no armazenamento local (espaço cheio ou bloqueado pelo navegador).",
    );
  }

  return normalizado;
}

/**
 * Remove a chave de dados locais (usado em "Apagar meus dados").
 */
export function apagarDadosLocais(storage, grupoPadraoId = "d4") {
  if (storage && typeof storage.removeItem === "function") {
    try {
      storage.removeItem(CHAVE_STORAGE);
    } catch {
      throw new Error("Não foi possível apagar os dados do armazenamento local.");
    }
  }
  return criarDadosVazios(grupoPadraoId);
}

/**
 * Resolve o grupo selecionado conforme seção 6:
 * preserva registros de grupos ausentes sem apagar dados antigos.
 */
export function resolverGrupoSelecionado(gruposConfig, grupoIdSalvo) {
  const grupos = gruposConfig.grupos;
  const encontrado = grupos.find((g) => g.id === grupoIdSalvo);
  if (encontrado) {
    return { grupo: encontrado, aviso: null, precisaEscolher: false };
  }

  if (grupos.length === 1) {
    return {
      grupo: grupos[0],
      aviso: `O grupo salvo anteriormente ("${grupoIdSalvo}") não está mais na configuração. O grupo ${grupos[0].nome} foi selecionado automaticamente e os registros anteriores foram preservados.`,
      precisaEscolher: false,
    };
  }

  return {
    grupo: null,
    aviso: `O grupo salvo anteriormente ("${grupoIdSalvo}") não está mais disponível. Escolha um grupo válido. Seus registros anteriores foram preservados.`,
    precisaEscolher: true,
  };
}

/**
 * Encontra a data parceira de uma exceção vinculada por trocaId no mesmo grupo.
 */
export function encontrarParceiroTroca(excecoesGrupo, dataISO, trocaId) {
  if (!trocaId || !excecoesGrupo) return null;
  for (const [outraData, reg] of Object.entries(excecoesGrupo)) {
    if (outraData !== dataISO && reg && reg.trocaId === trocaId) {
      return { data: outraData, excecao: reg };
    }
  }
  return null;
}

/**
 * Verifica conflitos antes de salvar uma data ou período.
 * Informa inclusive quando substituir uma data afetará o par de uma troca.
 */
export function detectarConflitosPeriodo(dados, grupoId, inicioISO, fimISO = inicioISO) {
  const datas = listarDatasNoPeriodo(inicioISO, fimISO);
  const excecoesGrupo = (dados.excecoes && dados.excecoes[grupoId]) || {};
  const conflitos = [];

  for (const data of datas) {
    if (Object.prototype.hasOwnProperty.call(excecoesGrupo, data)) {
      const excecao = excecoesGrupo[data];
      const parceiro = excecao.trocaId
        ? encontrarParceiroTroca(excecoesGrupo, data, excecao.trocaId)
        : null;
      conflitos.push({
        data,
        excecao: { ...excecao },
        parceiroTrocaData: parceiro ? parceiro.data : null,
      });
    }
  }

  return { datas, conflitos };
}

/**
 * Salva uma exceção em data única ou período (um registro individual por data, trocaId=null).
 * Se alguma data pertencer a uma troca e a substituição for confirmada, remove também o par da troca.
 */
export function salvarExcecaoPeriodo(
  storage,
  dadosAtuais,
  { grupoId, inicioISO, fimISO = inicioISO, tipo, obs = "", confirmarSubstituicao = false, bloqueado = false },
) {
  if (!TIPOS_EXCECAO_VALIDOS.includes(tipo)) {
    throw new Error(`Tipo de exceção inválido: "${String(tipo)}".`);
  }
  const obsLimpa = String(obs).trim();
  if (obsLimpa.length > MAX_OBS_LENGTH) {
    throw new Error(`Observação deve ter no máximo ${MAX_OBS_LENGTH} caracteres.`);
  }

  const { datas, conflitos } = detectarConflitosPeriodo(dadosAtuais, grupoId, inicioISO, fimISO);
  if (conflitos.length > 0 && !confirmarSubstituicao) {
    throw new Error("Existem conflitos com exceções já cadastradas. Confirme a substituição antes de salvar.");
  }

  const proximo = clonar(dadosAtuais);
  if (!proximo.excecoes[grupoId]) {
    proximo.excecoes[grupoId] = {};
  }

  // Remove parceiros de eventuais trocas que estão sendo substituídas
  for (const conflito of conflitos) {
    if (conflito.parceiroTrocaData) {
      delete proximo.excecoes[grupoId][conflito.parceiroTrocaData];
    }
  }

  for (const data of datas) {
    proximo.excecoes[grupoId][data] = {
      tipo,
      obs: obsLimpa,
      trocaId: null,
    };
  }

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

/**
 * Cria uma troca de folga atômica (dois registros vinculados pelo mesmo trocaId).
 */
export function criarTrocaFolga(
  storage,
  dadosAtuais,
  { grupo, feriados = {}, dataFolga, dataTrabalho, obs = "", bloqueado = false },
) {
  paraTimestampUTC(dataFolga);
  paraTimestampUTC(dataTrabalho);

  if (dataFolga === dataTrabalho) {
    throw new Error("As duas datas da troca precisam ser diferentes.");
  }

  const obsLimpa = String(obs).trim();
  if (obsLimpa.length > MAX_OBS_LENGTH) {
    throw new Error(`Observação deve ter no máximo ${MAX_OBS_LENGTH} caracteres.`);
  }

  const excecoesGrupo = (dadosAtuais.excecoes && dadosAtuais.excecoes[grupo.id]) || {};
  if (Object.prototype.hasOwnProperty.call(excecoesGrupo, dataFolga)) {
    throw new Error(
      `A data ${dataFolga} já possui uma exceção cadastrada. Remova ou resolva o conflito antes de trocar.`,
    );
  }
  if (Object.prototype.hasOwnProperty.call(excecoesGrupo, dataTrabalho)) {
    throw new Error(
      `A data ${dataTrabalho} já possui uma exceção cadastrada. Remova ou resolva o conflito antes de trocar.`,
    );
  }

  const infoFolga = resolverDia(dataFolga, grupo, feriados, excecoesGrupo);
  if (infoFolga.situacao !== "folga") {
    throw new Error("A primeira data deve ter situação final de folga.");
  }

  const infoTrabalho = resolverDia(dataTrabalho, grupo, feriados, excecoesGrupo);
  if (infoTrabalho.situacao !== "trabalho") {
    throw new Error("A segunda data deve ter situação final de trabalho.");
  }

  const trocaId = gerarTrocaId();
  const proximo = clonar(dadosAtuais);
  if (!proximo.excecoes[grupo.id]) {
    proximo.excecoes[grupo.id] = {};
  }

  proximo.excecoes[grupo.id][dataFolga] = {
    tipo: "trabalho_extra",
    obs: obsLimpa,
    trocaId,
  };
  proximo.excecoes[grupo.id][dataTrabalho] = {
    tipo: "folga_extra",
    obs: obsLimpa,
    trocaId,
  };

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

/**
 * Edita uma troca de folga existente como uma operação única e atômica, preservando trocaId.
 */
export function editarTrocaFolga(
  storage,
  dadosAtuais,
  { grupo, feriados = {}, trocaId, novaDataFolga, novaDataTrabalho, obs = "", bloqueado = false },
) {
  paraTimestampUTC(novaDataFolga);
  paraTimestampUTC(novaDataTrabalho);

  if (!trocaId) {
    throw new Error("trocaId obrigatório para editar troca.");
  }
  if (novaDataFolga === novaDataTrabalho) {
    throw new Error("As duas datas da troca precisam ser diferentes.");
  }

  const obsLimpa = String(obs).trim();
  if (obsLimpa.length > MAX_OBS_LENGTH) {
    throw new Error(`Observação deve ter no máximo ${MAX_OBS_LENGTH} caracteres.`);
  }

  const proximo = clonar(dadosAtuais);
  const excecoesGrupo = proximo.excecoes[grupo.id] || {};
  const datasAntigas = Object.entries(excecoesGrupo)
    .filter(([, reg]) => reg && reg.trocaId === trocaId)
    .map(([data]) => data);

  if (datasAntigas.length !== 2) {
    throw new Error("Troca original não encontrada ou inconsistente.");
  }

  // Remove o par antigo do snapshot temporário para validar as novas datas contra o estado limpo
  for (const d of datasAntigas) {
    delete excecoesGrupo[d];
  }

  if (Object.prototype.hasOwnProperty.call(excecoesGrupo, novaDataFolga)) {
    throw new Error(`A data ${novaDataFolga} já possui outra exceção cadastrada.`);
  }
  if (Object.prototype.hasOwnProperty.call(excecoesGrupo, novaDataTrabalho)) {
    throw new Error(`A data ${novaDataTrabalho} já possui outra exceção cadastrada.`);
  }

  const infoFolga = resolverDia(novaDataFolga, grupo, feriados, excecoesGrupo);
  if (infoFolga.situacao !== "folga") {
    throw new Error("A primeira data deve ter situação final de folga.");
  }

  const infoTrabalho = resolverDia(novaDataTrabalho, grupo, feriados, excecoesGrupo);
  if (infoTrabalho.situacao !== "trabalho") {
    throw new Error("A segunda data deve ter situação final de trabalho.");
  }

  excecoesGrupo[novaDataFolga] = {
    tipo: "trabalho_extra",
    obs: obsLimpa,
    trocaId,
  };
  excecoesGrupo[novaDataTrabalho] = {
    tipo: "folga_extra",
    obs: obsLimpa,
    trocaId,
  };
  proximo.excecoes[grupo.id] = excecoesGrupo;

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

/**
 * Remove uma exceção. Se fizer parte de uma troca, remove os dois lados atomicamente.
 */
export function removerExcecao(storage, dadosAtuais, { grupoId, dataISO, bloqueado = false }) {
  paraTimestampUTC(dataISO);
  const proximo = clonar(dadosAtuais);
  const excecoesGrupo = proximo.excecoes[grupoId];
  if (!excecoesGrupo || !Object.prototype.hasOwnProperty.call(excecoesGrupo, dataISO)) {
    return dadosAtuais;
  }

  const alvo = excecoesGrupo[dataISO];
  delete excecoesGrupo[dataISO];

  if (alvo.trocaId) {
    for (const [outraData, reg] of Object.entries(excecoesGrupo)) {
      if (reg && reg.trocaId === alvo.trocaId) {
        delete excecoesGrupo[outraData];
      }
    }
  }

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

/**
 * Salva horários personalizados (padrão e/ou domingos e feriados) para o grupo.
 */
export function salvarHorariosPersonalizados(
  storage,
  dadosAtuais,
  { grupoId, padrao = null, domingoFeriado = null, bloqueado = false },
) {
  if (padrao !== null) {
    validarHorarioJornada(padrao, "Horário padrão");
  }
  if (domingoFeriado !== null) {
    validarHorarioJornada(domingoFeriado, "Horário de domingos e feriados");
  }

  const proximo = clonar(dadosAtuais);
  if (!proximo.horariosPersonalizados) {
    proximo.horariosPersonalizados = {};
  }

  if (padrao === null && domingoFeriado === null) {
    delete proximo.horariosPersonalizados[grupoId];
  } else {
    proximo.horariosPersonalizados[grupoId] = {
      padrao: padrao ? clonar(padrao) : null,
      domingoFeriado: domingoFeriado ? clonar(domingoFeriado) : null,
    };
  }

  return salvarDadosLocais(storage, proximo, { bloqueado });
}

/**
 * Gera a string JSON formatada para exportação de backup.
 */
export function exportarBackupJSON(dados) {
  validarDadosArmazenados(dados);
  return JSON.stringify(normalizarDados(dados), null, 2);
}

/**
 * Analisa e valida um backup JSON sem alterar o armazenamento, retornando uma prévia.
 */
export function analisarBackupJSON(textoJSON, gruposValidosIds = null) {
  let analisado;
  try {
    analisado = JSON.parse(textoJSON);
  } catch {
    return { ok: false, erro: "Arquivo inválido: não é um JSON válido." };
  }

  try {
    validarDadosArmazenados(analisado, gruposValidosIds);
  } catch (erro) {
    return {
      ok: false,
      erro: erro instanceof Error ? erro.message : "Backup inválido.",
    };
  }

  const normalizado = normalizarDados(analisado);
  let totalExcecoes = 0;
  for (const mapa of Object.values(normalizado.excecoes)) {
    totalExcecoes += Object.keys(mapa).length;
  }
  const excecoesNoGrupo = normalizado.excecoes[normalizado.grupoId]
    ? Object.keys(normalizado.excecoes[normalizado.grupoId]).length
    : 0;
  const confHorarios = normalizado.horariosPersonalizados[normalizado.grupoId];
  const temHorariosPersonalizados = Boolean(
    confHorarios && (confHorarios.padrao || confHorarios.domingoFeriado),
  );

  return {
    ok: true,
    dados: normalizado,
    previa: {
      grupoId: normalizado.grupoId,
      totalExcecoes,
      excecoesNoGrupo,
      temHorariosPersonalizados,
    },
  };
}

/**
 * Importa um backup de forma atômica: se inválido, não altera nada no storage.
 */
export function importarBackupAtomico(storage, textoJSON, gruposValidosIds = null) {
  const analise = analisarBackupJSON(textoJSON, gruposValidosIds);
  if (!analise.ok) {
    throw new Error(analise.erro);
  }
  return salvarDadosLocais(storage, analise.dados, {
    bloqueado: false,
    permitirSobrescreverBloqueado: true,
  });
}

/**
 * Solicita persistência de armazenamento quando suportado pelo navegador (seção 8).
 */
export async function solicitarPersistenciaArmazenamento() {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persist !== "function"
  ) {
    return { suportado: false, persistido: false };
  }
  try {
    const persistido = await navigator.storage.persist();
    return { suportado: true, persistido: Boolean(persistido) };
  } catch {
    return { suportado: true, persistido: false };
  }
}
