/**
 * Geração de arquivo iCalendar (.ics) com as próximas folgas (e domingos trabalhados opcionais).
 * Módulo puro (sem DOM, armazenamento ou rede), compatível com RFC 5545 (incluindo line folding).
 */

import { paraTimestampUTC, resolverDia, somarDias } from "./motor.js";

const ROTULOS_EXCECAO_FOLGA = Object.freeze({
  folga_banco_horas: "Folga de banco de horas",
  folga_feriado: "Folga de feriado",
  folga_extra: "Folga extra",
});

const EPOCA_SEQUENCE_MS = Date.UTC(2026, 0, 1, 0, 0, 0);
const encoderUTF8 = new TextEncoder();

function escaparTextoICS(texto) {
  return String(texto)
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Dobra uma linha RFC 5545 para no máximo 75 octetos UTF-8 por linha física,
 * sem cortar caracteres multibyte ao meio.
 */
export function dobrarLinhaICS(linha, maxBytes = 75) {
  if (encoderUTF8.encode(linha).length <= maxBytes) {
    return linha;
  }

  const partes = [];
  let atual = "";
  let bytesAtual = 0;
  let limite = maxBytes;

  for (const char of linha) {
    const bytesChar = encoderUTF8.encode(char).length;
    if (bytesAtual + bytesChar > limite && atual.length > 0) {
      partes.push(atual);
      atual = char;
      bytesAtual = bytesChar;
      limite = maxBytes - 1; // espaço de continuação ocupa 1 octeto
    } else {
      atual += char;
      bytesAtual += bytesChar;
    }
  }
  if (atual.length > 0) {
    partes.push(atual);
  }

  return partes.join("\r\n ");
}

function isoParaCompacto(dataISO) {
  return dataISO.replace(/-/g, "");
}

function isoParaBR(dataISO) {
  const [ano, mes, dia] = dataISO.split("-");
  return `${dia}/${mes}/${ano}`;
}

function formatarCarimboUTC(dataRef = new Date()) {
  const iso = dataRef.toISOString();
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
}

function calcularTriggerVespera(horaLembrete) {
  if (horaLembrete === null || horaLembrete === "" || horaLembrete === false) {
    return null;
  }
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(horaLembrete));
  if (!match) {
    throw new Error(`Horário de lembrete inválido: "${String(horaLembrete)}" (use HH:mm).`);
  }
  const minutosDesdeZero = Number(match[1]) * 60 + Number(match[2]);
  const minutosAntes = 24 * 60 - minutosDesdeZero;
  if (minutosAntes <= 0) {
    return "PT0S";
  }
  const h = Math.floor(minutosAntes / 60);
  const m = minutosAntes % 60;
  return m === 0 ? `-PT${h}H` : `-PT${h}H${m}M`;
}

/**
 * Gera um texto RFC 5545 (.ics) contendo as folgas do período informado
 * (e opcionalmente domingos trabalhados), com alarme configurável na véspera.
 */
export function gerarCalendarioICS({
  grupo,
  feriados = {},
  excecoesGrupo = {},
  dataInicioISO,
  dias = 30,
  agora = new Date(),
  incluirDomingosTrabalhados = false,
  horaLembrete = "19:00",
}) {
  if (!grupo || !grupo.id || !grupo.nome) {
    throw new Error("Grupo inválido para exportação da agenda.");
  }
  paraTimestampUTC(dataInicioISO);
  if (!Number.isInteger(dias) || dias < 1 || dias > 366) {
    throw new Error("Período inválido para exportação da agenda (use entre 1 e 366 dias).");
  }

  const trigger = calcularTriggerVespera(horaLembrete);
  const dataFimISO = somarDias(dataInicioISO, dias - 1);
  const dtstamp = formatarCarimboUTC(agora);
  const sequence = Math.max(0, Math.floor((agora.getTime() - EPOCA_SEQUENCE_MS) / 60000));

  const nomeCalendario = incluirDomingosTrabalhados
    ? `Escala (Folgas e Domingos) - Grupo ${grupo.nome}`
    : `Folgas - Grupo ${grupo.nome}`;

  const linhas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Escala FC//Folgas//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escaparTextoICS(nomeCalendario)}`,
  ];

  let totalFolgas = 0;
  let totalDomingosTrabalhados = 0;
  let totalSemEscala = 0;
  let ultimaDataComEscala = null;

  for (let i = 0; i < dias; i += 1) {
    const dataISO = somarDias(dataInicioISO, i);
    const info = resolverDia(dataISO, grupo, feriados, excecoesGrupo);

    if (info.situacao === "sem_escala") {
      totalSemEscala += 1;
      continue;
    }
    ultimaDataComEscala = dataISO;

    const ehFolga = info.situacao === "folga";
    const ehDomingoTrab = Boolean(incluirDomingosTrabalhados && info.domingoTrabalhado);
    if (!ehFolga && !ehDomingoTrab) {
      continue;
    }

    const diaSeguinteISO = somarDias(dataISO, 1);
    const dataBR = isoParaBR(dataISO);

    let uid;
    let titulo;
    let descricao;
    let textoLembrete;

    if (ehFolga) {
      totalFolgas += 1;
      uid = `escala-fc-${grupo.id}-${dataISO}@escala.eltonmarques.com`;
      titulo = `Folga - Grupo ${grupo.nome}`;
      descricao = `Hoje (${dataBR}) é seu dia de folga! Aproveite para descansar.`;

      if (info.excecao && ROTULOS_EXCECAO_FOLGA[info.excecao.tipo]) {
        const rotulo = ROTULOS_EXCECAO_FOLGA[info.excecao.tipo];
        titulo = `${rotulo} - Grupo ${grupo.nome}`;
        descricao = info.excecao.obs
          ? `${rotulo} (${dataBR}). Observação: ${info.excecao.obs}`
          : `${rotulo} (${dataBR}). Aproveite bem o seu descanso!`;
      } else if (info.origem === "feriado_loja_fechada" && info.feriado) {
        titulo = `Folga (${info.feriado.nome}) - Grupo ${grupo.nome}`;
        descricao = `Folga por feriado de loja fechada (${info.feriado.nome}) em ${dataBR}. Bom descanso!`;
      } else if (info.feriado) {
        descricao = `Dia de folga (${dataBR}) - ${info.feriado.nome}. Aproveite bem o seu descanso!`;
      }

      textoLembrete = `Amanhã (${dataBR}) é sua folga! Já pode deixar tudo preparado para descansar bem e aproveitar o seu dia.`;
    } else {
      totalDomingosTrabalhados += 1;
      uid = `escala-fc-${grupo.id}-dom-${dataISO}@escala.eltonmarques.com`;
      titulo = info.feriado
        ? `Domingo trabalhado (${info.feriado.nome}) - Grupo ${grupo.nome}`
        : `Domingo trabalhado - Grupo ${grupo.nome}`;
      descricao = `Domingo trabalhado (${dataBR}) conforme escala do grupo ${grupo.nome}.`;
      if (info.excecao && info.excecao.obs) {
        descricao += ` Observação: ${info.excecao.obs}`;
      }
      textoLembrete = `Amanhã (${dataBR}) é domingo trabalhado na sua escala (Grupo ${grupo.nome}).`;
    }

    linhas.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${dtstamp}`,
      `LAST-MODIFIED:${dtstamp}`,
      `SEQUENCE:${sequence}`,
      `DTSTART;VALUE=DATE:${isoParaCompacto(dataISO)}`,
      `DTEND;VALUE=DATE:${isoParaCompacto(diaSeguinteISO)}`,
      `SUMMARY:${escaparTextoICS(titulo)}`,
      `DESCRIPTION:${escaparTextoICS(descricao)}`,
      "TRANSP:TRANSPARENT",
    );

    if (trigger) {
      linhas.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `TRIGGER:${trigger}`,
        `DESCRIPTION:${escaparTextoICS(textoLembrete)}`,
        "END:VALARM",
      );
    }

    linhas.push("END:VEVENT");
  }

  linhas.push("END:VCALENDAR");

  const conteudo = `${linhas.map((linha) => dobrarLinhaICS(linha)).join("\r\n")}\r\n`;

  return {
    conteudo,
    totalFolgas,
    totalDomingosTrabalhados,
    totalEventos: totalFolgas + totalDomingosTrabalhados,
    dataInicio: dataInicioISO,
    dataFim: dataFimISO,
    ultimaDataComEscala,
    limitadoPorVigencia: totalSemEscala > 0,
  };
}
