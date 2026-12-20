/**
 * Motor de cálculo puro da Escala FC.
 * Sem acesso ao DOM, armazenamento ou rede.
 * Todas as datas usam formato estrito AAAA-MM-DD e aritmética UTC normalizada.
 */

export const MS_POR_DIA = 86400000;
export const VERSAO_SCHEMA_GRUPOS = 1;

export const STATUS_FERIADO_VALIDOS = Object.freeze(["trabalhado", "loja_fechada"]);

export const TIPOS_EXCECAO_VALIDOS = Object.freeze([
  "folga_banco_horas",
  "folga_feriado",
  "folga_extra",
  "trabalho_extra",
  "ferias",
  "afastamento",
]);

const MAPA_SITUACAO_EXCECAO = Object.freeze({
  folga_banco_horas: "folga",
  folga_feriado: "folga",
  folga_extra: "folga",
  trabalho_extra: "trabalho",
  ferias: "ferias",
  afastamento: "afastamento",
});

const REGEX_DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const REGEX_HORARIO_HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const REGEX_ID_GRUPO = /^[a-z0-9][a-z0-9_-]*$/;

const MAX_CACHE_TIMESTAMPS = 4096;
const cacheTimestampsISO = new Map();

function ehObjetoSimples(valor) {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor);
}

function pad2(numero) {
  return String(numero).padStart(2, "0");
}

function pad4(numero) {
  return String(numero).padStart(4, "0");
}

/**
 * Converte uma string AAAA-MM-DD válida para timestamp UTC (00:00:00Z).
 * Rejeita formatos inválidos, anos fora de 1000..9999 e datas inexistentes.
 */
export function paraTimestampUTC(dataISO) {
  if (typeof dataISO !== "string") {
    throw new Error("Data inválida: esperado texto no formato AAAA-MM-DD");
  }

  const emCache = cacheTimestampsISO.get(dataISO);
  if (emCache !== undefined) {
    return emCache;
  }

  const match = REGEX_DATA_ISO.exec(dataISO);
  if (!match) {
    throw new Error(`Data inválida: "${dataISO}"`);
  }

  const ano = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);

  if (ano < 1000 || ano > 9999) {
    throw new Error(`Ano fora do intervalo aceito: "${dataISO}"`);
  }

  const timestamp = Date.UTC(ano, mes - 1, dia);
  const verificada = new Date(timestamp);

  if (
    verificada.getUTCFullYear() !== ano ||
    verificada.getUTCMonth() !== mes - 1 ||
    verificada.getUTCDate() !== dia
  ) {
    throw new Error(`Data inexistente: "${dataISO}"`);
  }

  if (cacheTimestampsISO.size >= MAX_CACHE_TIMESTAMPS) {
    cacheTimestampsISO.clear();
  }
  cacheTimestampsISO.set(dataISO, timestamp);

  return timestamp;
}

/**
 * Verifica se a string é uma data válida no formato AAAA-MM-DD.
 */
export function validarDataISO(dataISO) {
  try {
    paraTimestampUTC(dataISO);
    return true;
  } catch {
    return false;
  }
}

/**
 * Formata um timestamp UTC (múltiplo de dia) para AAAA-MM-DD.
 */
export function deTimestampUTC(timestamp) {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
    throw new Error("Timestamp UTC inválido");
  }
  const data = new Date(timestamp);
  const ano = data.getUTCFullYear();
  if (ano < 1000 || ano > 9999) {
    throw new Error("Ano fora do intervalo aceito");
  }
  return `${pad4(ano)}-${pad2(data.getUTCMonth() + 1)}-${pad2(data.getUTCDate())}`;
}

/**
 * Soma (ou subtrai) dias inteiros a uma data AAAA-MM-DD usando aritmética UTC.
 */
export function somarDias(dataISO, dias) {
  if (!Number.isInteger(dias)) {
    throw new Error("Quantidade de dias deve ser um número inteiro");
  }
  const ts = paraTimestampUTC(dataISO);
  return deTimestampUTC(ts + dias * MS_POR_DIA);
}

/**
 * Diferença em dias inteiros entre dataISOA e dataISOB (dataISOA - dataISOB).
 */
export function diferencaDias(dataISOA, dataISOB) {
  return (paraTimestampUTC(dataISOA) - paraTimestampUTC(dataISOB)) / MS_POR_DIA;
}

/**
 * Retorna o dia da semana ISO: 1 = segunda-feira ... 7 = domingo.
 */
export function obterDiaSemanaISO(dataISO) {
  const ts = paraTimestampUTC(dataISO);
  const dia = new Date(ts).getUTCDay(); // 0 = domingo, 1 = segunda ... 6 = sábado
  return dia === 0 ? 7 : dia;
}

/**
 * Retorna a data local de hoje no formato AAAA-MM-DD, sem usar toISOString().
 */
export function obterDataLocalHoje(data = new Date()) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) {
    throw new Error("Objeto Date inválido");
  }
  return `${pad4(data.getFullYear())}-${pad2(data.getMonth() + 1)}-${pad2(data.getDate())}`;
}

/**
 * Retorna a quantidade de dias de um mês (mes: 1..12).
 */
export function diasNoMes(ano, mes) {
  if (!Number.isInteger(ano) || ano < 1000 || ano > 9999) {
    throw new Error("Ano inválido");
  }
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    throw new Error("Mês inválido");
  }
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/**
 * Formata ano, mês (1..12) e dia para AAAA-MM-DD e valida se existe.
 */
export function formatarDataISO(ano, mes, dia) {
  if (!Number.isInteger(ano) || !Number.isInteger(mes) || !Number.isInteger(dia)) {
    throw new Error("Componentes de data devem ser inteiros");
  }
  const iso = `${pad4(ano)}-${pad2(mes)}-${pad2(dia)}`;
  paraTimestampUTC(iso);
  return iso;
}

/**
 * Retorna todas as datas AAAA-MM-DD de inicioISO até fimISO (inclusive).
 */
export function listarDatasNoPeriodo(inicioISO, fimISO) {
  const tsInicio = paraTimestampUTC(inicioISO);
  const tsFim = paraTimestampUTC(fimISO);
  if (tsFim < tsInicio) {
    throw new Error("Data final não pode ser anterior à data inicial");
  }
  const total = (tsFim - tsInicio) / MS_POR_DIA + 1;
  const datas = [];
  for (let i = 0; i < total; i += 1) {
    datas.push(deTimestampUTC(tsInicio + i * MS_POR_DIA));
  }
  return datas;
}

/**
 * Converte horário estrito HH:mm para minutos a partir de 00:00.
 */
export function horarioParaMinutos(horario) {
  if (typeof horario !== "string") {
    throw new Error("Horário inválido: esperado texto HH:mm");
  }
  const match = REGEX_HORARIO_HHMM.exec(horario);
  if (!match) {
    throw new Error(`Horário inválido: "${horario}"`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Valida um objeto de horário de jornada { entrada, saida, intervalo: [inicio, fim] }.
 */
export function validarHorarioJornada(horario, contexto = "Horário") {
  if (!ehObjetoSimples(horario)) {
    throw new Error(`${contexto} inválido: esperado objeto com entrada, saida e intervalo`);
  }
  const entradaMin = horarioParaMinutos(horario.entrada);
  const saidaMin = horarioParaMinutos(horario.saida);

  if (!Array.isArray(horario.intervalo) || horario.intervalo.length !== 2) {
    throw new Error(`${contexto}: intervalo deve conter dois horários`);
  }

  const inicioIntMin = horarioParaMinutos(horario.intervalo[0]);
  const fimIntMin = horarioParaMinutos(horario.intervalo[1]);

  if (!(entradaMin < inicioIntMin && inicioIntMin < fimIntMin && fimIntMin < saidaMin)) {
    throw new Error(`${contexto}: horários incoerentes (entrada < início do intervalo < fim do intervalo < saída)`);
  }

  return true;
}

/**
 * Valida a estrutura completa de public/data/grupos.json conforme seção 6.
 */
export function validarGruposConfig(config) {
  if (!ehObjetoSimples(config)) {
    throw new Error("Configuração de grupos inválida: esperado objeto JSON");
  }
  if (config.versaoSchema !== VERSAO_SCHEMA_GRUPOS) {
    throw new Error(`versaoSchema não suportada: ${String(config.versaoSchema)}`);
  }
  if (!Array.isArray(config.grupos) || config.grupos.length === 0) {
    throw new Error("Configuração de grupos deve conter ao menos um grupo");
  }

  const setoresValidos = new Set();
  if (config.setores !== undefined) {
    if (!Array.isArray(config.setores) || config.setores.length === 0) {
      throw new Error('Campo "setores" deve ser uma lista não vazia');
    }
    let algumSetorDisponivel = false;
    for (const setor of config.setores) {
      if (!ehObjetoSimples(setor)) {
        throw new Error("Setor inválido na configuração");
      }
      if (typeof setor.id !== "string" || !REGEX_ID_GRUPO.test(setor.id)) {
        throw new Error(`Identificador de setor inválido: "${String(setor.id)}"`);
      }
      if (setoresValidos.has(setor.id)) {
        throw new Error(`Identificador de setor duplicado: "${setor.id}"`);
      }
      setoresValidos.add(setor.id);
      if (typeof setor.nome !== "string" || setor.nome.trim().length === 0) {
        throw new Error(`Nome inválido para o setor "${setor.id}"`);
      }
      if (typeof setor.disponivel !== "boolean") {
        throw new Error(`Campo "disponivel" obrigatório e booleano no setor "${setor.id}"`);
      }
      if (setor.disponivel) {
        algumSetorDisponivel = true;
      }
    }
    if (!algumSetorDisponivel) {
      throw new Error("Deve haver ao menos um setor disponível na configuração");
    }
  }

  const idsVistos = new Set();

  for (const grupo of config.grupos) {
    if (!ehObjetoSimples(grupo)) {
      throw new Error("Grupo inválido na configuração");
    }
    if (typeof grupo.id !== "string" || !REGEX_ID_GRUPO.test(grupo.id)) {
      throw new Error(`Identificador de grupo inválido: "${String(grupo.id)}"`);
    }
    if (idsVistos.has(grupo.id)) {
      throw new Error(`Identificador de grupo duplicado: "${grupo.id}"`);
    }
    idsVistos.add(grupo.id);

    if (typeof grupo.nome !== "string" || grupo.nome.trim().length === 0) {
      throw new Error(`Nome inválido para o grupo "${grupo.id}"`);
    }
    if (grupo.setores !== undefined) {
      if (!Array.isArray(grupo.setores) || grupo.setores.length === 0) {
        throw new Error(`Campo "setores" inválido no grupo "${grupo.id}"`);
      }
      for (const sId of grupo.setores) {
        if (typeof sId !== "string" || !REGEX_ID_GRUPO.test(sId)) {
          throw new Error(`Setor inválido "${String(sId)}" no grupo "${grupo.id}"`);
        }
        if (setoresValidos.size > 0 && !setoresValidos.has(sId)) {
          throw new Error(`Setor desconhecido "${sId}" no grupo "${grupo.id}"`);
        }
      }
    }
    if (!Array.isArray(grupo.escalas) || grupo.escalas.length === 0) {
      throw new Error(`Grupo "${grupo.id}" deve conter ao menos uma versão de escala`);
    }

    let vigenciaAnteriorTS = null;

    for (const escala of grupo.escalas) {
      if (!ehObjetoSimples(escala)) {
        throw new Error(`Versão de escala inválida no grupo "${grupo.id}"`);
      }

      const vigenciaTS = paraTimestampUTC(escala.vigenteDesde);
      const ancoraTS = paraTimestampUTC(escala.ancora);

      if (escala.vigenteAte !== undefined && escala.vigenteAte !== null) {
        const ateTS = paraTimestampUTC(escala.vigenteAte);
        if (ateTS < vigenciaTS) {
          throw new Error(
            `vigenteAte "${escala.vigenteAte}" não pode ser anterior a vigenteDesde "${escala.vigenteDesde}" no grupo "${grupo.id}"`,
          );
        }
      }

      if (obterDiaSemanaISO(escala.ancora) !== 1) {
        throw new Error(
          `Âncora "${escala.ancora}" no grupo "${grupo.id}" deve ser uma segunda-feira`,
        );
      }
      if (ancoraTS > vigenciaTS) {
        throw new Error(
          `Âncora "${escala.ancora}" não pode ser posterior a vigenteDesde "${escala.vigenteDesde}" no grupo "${grupo.id}"`,
        );
      }
      if (vigenciaAnteriorTS !== null) {
        if (vigenciaTS === vigenciaAnteriorTS) {
          throw new Error(
            `vigenteDesde duplicada "${escala.vigenteDesde}" no grupo "${grupo.id}"`,
          );
        }
        if (vigenciaTS < vigenciaAnteriorTS) {
          throw new Error(
            `Versões de escala no grupo "${grupo.id}" devem estar ordenadas por vigenteDesde crescente`,
          );
        }
      }
      vigenciaAnteriorTS = vigenciaTS;

      if (!Array.isArray(escala.semanas) || escala.semanas.length < 1 || escala.semanas.length > 12) {
        throw new Error(
          `Escala vigente em "${escala.vigenteDesde}" do grupo "${grupo.id}" deve conter entre 1 e 12 semanas`,
        );
      }

      for (let i = 0; i < escala.semanas.length; i += 1) {
        const diasFolga = escala.semanas[i];
        if (!Array.isArray(diasFolga)) {
          throw new Error(
            `Semana ${i + 1} da escala "${escala.vigenteDesde}" no grupo "${grupo.id}" deve ser uma lista`,
          );
        }
        const vistos = new Set();
        for (const dia of diasFolga) {
          if (!Number.isInteger(dia) || dia < 1 || dia > 7) {
            throw new Error(
              `Dia de folga inválido (${String(dia)}) na semana ${i + 1} do grupo "${grupo.id}"`,
            );
          }
          if (vistos.has(dia)) {
            throw new Error(
              `Dia de folga duplicado (${dia}) na semana ${i + 1} do grupo "${grupo.id}"`,
            );
          }
          vistos.add(dia);
        }
      }

      validarHorarioJornada(
        escala,
        `Escala "${escala.vigenteDesde}" do grupo "${grupo.id}"`,
      );
    }
  }

  if (config.gruposEmBreve !== undefined) {
    if (!Array.isArray(config.gruposEmBreve)) {
      throw new Error('Campo "gruposEmBreve" deve ser uma lista');
    }
    for (const item of config.gruposEmBreve) {
      if (!ehObjetoSimples(item)) {
        throw new Error("Item inválido em gruposEmBreve");
      }
      if (typeof item.id !== "string" || !REGEX_ID_GRUPO.test(item.id)) {
        throw new Error(`Identificador inválido em gruposEmBreve: "${String(item.id)}"`);
      }
      if (idsVistos.has(item.id)) {
        throw new Error(`Identificador de grupo duplicado em gruposEmBreve: "${item.id}"`);
      }
      idsVistos.add(item.id);
      if (typeof item.nome !== "string" || item.nome.trim().length === 0) {
        throw new Error(`Nome inválido em gruposEmBreve para "${item.id}"`);
      }
      if (
        item.categoria !== undefined &&
        (typeof item.categoria !== "string" || item.categoria.trim().length === 0)
      ) {
        throw new Error(`Categoria inválida em gruposEmBreve para "${item.id}"`);
      }
      if (item.setores !== undefined) {
        if (!Array.isArray(item.setores) || item.setores.length === 0) {
          throw new Error(`Campo "setores" inválido em gruposEmBreve para "${item.id}"`);
        }
        for (const sId of item.setores) {
          if (typeof sId !== "string" || !REGEX_ID_GRUPO.test(sId)) {
            throw new Error(`Setor inválido "${String(sId)}" em gruposEmBreve para "${item.id}"`);
          }
          if (setoresValidos.size > 0 && !setoresValidos.has(sId)) {
            throw new Error(`Setor desconhecido "${sId}" em gruposEmBreve para "${item.id}"`);
          }
        }
      }
    }
  }

  return true;
}

/**
 * Valida a estrutura completa de public/data/feriados.json conforme seção 4.1.
 */
export function validarFeriadosConfig(feriados) {
  if (!ehObjetoSimples(feriados)) {
    throw new Error("Configuração de feriados inválida: esperado objeto JSON");
  }

  for (const [dataISO, registro] of Object.entries(feriados)) {
    paraTimestampUTC(dataISO);

    if (!ehObjetoSimples(registro)) {
      throw new Error(`Registro de feriado inválido em "${dataISO}"`);
    }
    if (typeof registro.nome !== "string" || registro.nome.trim().length === 0) {
      throw new Error(`Nome de feriado inválido em "${dataISO}"`);
    }
    if (!STATUS_FERIADO_VALIDOS.includes(registro.status)) {
      throw new Error(`Status de feriado inválido em "${dataISO}": "${String(registro.status)}"`);
    }
    if (typeof registro.previsto !== "boolean") {
      throw new Error(`Campo "previsto" obrigatório e booleano em "${dataISO}"`);
    }
  }

  return true;
}

/**
 * Seleciona a versão de escala vigente para dataISO (mais recente com vigenteDesde <= dataISO).
 * Retorna null se nenhuma versão tiver entrado em vigor.
 */
export function selecionarEscalaVigente(dataISO, grupo) {
  const dataTS = paraTimestampUTC(dataISO);
  if (!grupo || !Array.isArray(grupo.escalas) || grupo.escalas.length === 0) {
    return null;
  }

  let selecionada = null;
  let selecionadaTS = -Infinity;

  for (const escala of grupo.escalas) {
    const vigenciaTS = paraTimestampUTC(escala.vigenteDesde);
    if (escala.vigenteAte !== undefined && escala.vigenteAte !== null) {
      const ateTS = paraTimestampUTC(escala.vigenteAte);
      if (dataTS > ateTS) {
        continue;
      }
    }
    if (vigenciaTS <= dataTS && vigenciaTS > selecionadaTS) {
      selecionada = escala;
      selecionadaTS = vigenciaTS;
    }
  }

  return selecionada;
}

/**
 * Calcula o estado do ciclo para uma dataISO e uma versão de escala específica.
 * Retorna { folga, semana (1..N), diaSemana (1..7) }.
 */
export function calcularEscala(dataISO, escala) {
  const diff = (paraTimestampUTC(dataISO) - paraTimestampUTC(escala.ancora)) / MS_POR_DIA;
  const duracao = escala.semanas.length * 7;
  const indice = ((diff % duracao) + duracao) % duracao;
  const semana = Math.floor(indice / 7);
  const diaSemana = (indice % 7) + 1; // 1 = segunda; 7 = domingo
  const folga = escala.semanas[semana].includes(diaSemana);

  return { folga, semana: semana + 1, diaSemana };
}

/**
 * Resolve a situação final de um dia considerando a ordem de prioridade:
 * 1. Exceção pessoal
 * 2. Feriado confirmado com status "loja_fechada" (quando há escala vigente)
 * 3. Escala-base do grupo (ou "sem_escala" antes da primeira vigência)
 */
export function resolverDia(
  dataISO,
  grupo,
  feriados = {},
  excecoesGrupo = {},
  horariosPersonalizados = null,
) {
  paraTimestampUTC(dataISO);

  const diaSemana = obterDiaSemanaISO(dataISO);
  const ehDomingo = diaSemana === 7;
  const escala = selecionarEscalaVigente(dataISO, grupo);
  const calculoBase = escala ? calcularEscala(dataISO, escala) : null;
  const situacaoBase = calculoBase ? (calculoBase.folga ? "folga" : "trabalho") : "sem_escala";

  const feriado =
    feriados && Object.prototype.hasOwnProperty.call(feriados, dataISO) ? feriados[dataISO] : null;
  const excecao =
    excecoesGrupo && Object.prototype.hasOwnProperty.call(excecoesGrupo, dataISO)
      ? excecoesGrupo[dataISO]
      : null;

  let situacao = situacaoBase;
  let origem = escala ? "escala" : "sem_escala";

  if (excecao) {
    const situacaoExcecao = MAPA_SITUACAO_EXCECAO[excecao.tipo];
    if (!situacaoExcecao) {
      throw new Error(`Tipo de exceção inválido em "${dataISO}": "${String(excecao.tipo)}"`);
    }
    situacao = situacaoExcecao;
    origem = "excecao";
  } else if (escala && feriado && feriado.previsto === false && feriado.status === "loja_fechada") {
    situacao = "folga";
    origem = "feriado_loja_fechada";
  }

  const domingoTrabalhado = ehDomingo && situacao === "trabalho";
  const feriadoTrabalhado = Boolean(
    feriado && feriado.status === "trabalhado" && situacao === "trabalho",
  );
  const feriadoTrabalhadoPrevisto = Boolean(feriadoTrabalhado && feriado.previsto);
  const feriadoLojaFechadaConfirmado = Boolean(
    feriado && feriado.status === "loja_fechada" && !feriado.previsto,
  );
  const feriadoLojaFechadaPrevisto = Boolean(
    feriado && feriado.status === "loja_fechada" && feriado.previsto,
  );

  const conflitoExcecaoLojaFechada = Boolean(
    excecao && excecao.tipo === "trabalho_extra" && feriado && feriado.status === "loja_fechada",
  );

  let rotuloFeriado = null;
  if (feriado) {
    if (feriadoTrabalhado) {
      rotuloFeriado = feriado.previsto ? "Feriado trabalhado (previsto)" : "Feriado trabalhado";
    } else if (feriado.status === "loja_fechada") {
      rotuloFeriado = feriado.previsto ? "Loja fechada (previsto)" : "Loja fechada";
    } else {
      rotuloFeriado = feriado.previsto ? "Feriado (previsto)" : "Feriado";
    }
  }

  let horario = null;
  let origemHorario = null;
  if (situacao === "trabalho") {
    const ehDiaEspecial = ehDomingo || feriadoTrabalhado;
    if (ehDiaEspecial && horariosPersonalizados?.domingoFeriado) {
      horario = {
        entrada: horariosPersonalizados.domingoFeriado.entrada,
        saida: horariosPersonalizados.domingoFeriado.saida,
        intervalo: [
          horariosPersonalizados.domingoFeriado.intervalo[0],
          horariosPersonalizados.domingoFeriado.intervalo[1],
        ],
      };
      origemHorario = "personalizado_domingo_feriado";
    } else if (horariosPersonalizados?.padrao) {
      horario = {
        entrada: horariosPersonalizados.padrao.entrada,
        saida: horariosPersonalizados.padrao.saida,
        intervalo: [
          horariosPersonalizados.padrao.intervalo[0],
          horariosPersonalizados.padrao.intervalo[1],
        ],
      };
      origemHorario = "personalizado_padrao";
    } else if (escala) {
      horario = {
        entrada: escala.entrada,
        saida: escala.saida,
        intervalo: [escala.intervalo[0], escala.intervalo[1]],
      };
      origemHorario = "grupo";
    }
  }

  return {
    data: dataISO,
    diaSemana,
    ehDomingo,
    situacao,
    situacaoBase,
    origem,
    semanaCiclo: calculoBase ? calculoBase.semana : null,
    horario,
    origemHorario,
    escalaVigente: escala,
    domingoTrabalhado,
    feriado: feriado ? { ...feriado } : null,
    feriadoTrabalhado,
    feriadoTrabalhadoPrevisto,
    feriadoLojaFechadaConfirmado,
    feriadoLojaFechadaPrevisto,
    rotuloFeriado,
    excecao: excecao ? { ...excecao } : null,
    conflitoExcecaoLojaFechada,
  };
}

/**
 * Encontra a primeira data estritamente posterior a dataReferenciaISO cuja situação final seja "folga".
 * Férias e afastamento não contam como folga.
 * Retorna o objeto resolvido do dia ou null se nenhuma folga for encontrada no limite.
 */
export function encontrarProximaFolga(
  dataReferenciaISO,
  grupo,
  feriados = {},
  excecoesGrupo = {},
  limiteDias = 366,
) {
  paraTimestampUTC(dataReferenciaISO);
  if (!Number.isInteger(limiteDias) || limiteDias < 1) {
    throw new Error("limiteDias deve ser um inteiro positivo");
  }

  // Se ainda estamos antes da primeira vigência e não há escala vigente hoje,
  // verificamos se existe folga dentro do limite sem inventar datas fora da vigência.
  for (let offset = 1; offset <= limiteDias; offset += 1) {
    const candidata = somarDias(dataReferenciaISO, offset);
    const resolvida = resolverDia(candidata, grupo, feriados, excecoesGrupo);
    if (resolvida.situacao === "folga") {
      return resolvida;
    }
  }

  return null;
}

/**
 * Resolve uma sequência de dias começando em dataInicioISO (inclusive).
 * Para "Próximos 7 dias" (hoje + 6 dias), passar quantidade = 7.
 */
export function calcularProximosDias(
  dataInicioISO,
  quantidade,
  grupo,
  feriados = {},
  excecoesGrupo = {},
  horariosPersonalizados = null,
) {
  paraTimestampUTC(dataInicioISO);
  if (!Number.isInteger(quantidade) || quantidade < 1) {
    throw new Error("quantidade deve ser um inteiro positivo");
  }
  const resultado = [];
  for (let i = 0; i < quantidade; i += 1) {
    resultado.push(
      resolverDia(
        somarDias(dataInicioISO, i),
        grupo,
        feriados,
        excecoesGrupo,
        horariosPersonalizados,
      ),
    );
  }
  return resultado;
}

/**
 * Calcula indicadores do mês (mes: 1..12) considerando situação final de cada dia.
 * Férias, afastamento e sem_escala não entram na contagem de folgas.
 */
export function calcularResumoMensal(ano, mes, grupo, feriados = {}, excecoesGrupo = {}) {
  const totalDias = diasNoMes(ano, mes);
  let totalFolgas = 0;
  let totalDomingosTrabalhados = 0;
  let totalTrabalho = 0;
  let totalFerias = 0;
  let totalAfastamento = 0;
  let totalSemEscala = 0;
  let primeiroDiaComEscala = null;
  let ultimoDiaComEscala = null;

  for (let dia = 1; dia <= totalDias; dia += 1) {
    const dataISO = formatarDataISO(ano, mes, dia);
    const info = resolverDia(dataISO, grupo, feriados, excecoesGrupo);
    if (info.situacao === "folga") totalFolgas += 1;
    else if (info.situacao === "trabalho") totalTrabalho += 1;
    else if (info.situacao === "ferias") totalFerias += 1;
    else if (info.situacao === "afastamento") totalAfastamento += 1;
    else if (info.situacao === "sem_escala") totalSemEscala += 1;

    if (info.situacao !== "sem_escala") {
      if (primeiroDiaComEscala === null) primeiroDiaComEscala = dia;
      ultimoDiaComEscala = dia;
    }

    if (info.domingoTrabalhado) {
      totalDomingosTrabalhados += 1;
    }
  }

  return {
    ano,
    mes,
    totalDias,
    totalFolgas,
    totalDomingosTrabalhados,
    totalTrabalho,
    totalFerias,
    totalAfastamento,
    totalSemEscala,
    primeiroDiaComEscala,
    ultimoDiaComEscala,
  };
}
