/**
 * Geração de arquivo iCalendar (.ics) com as próximas folgas e lembrete na véspera.
 * Módulo puro (sem DOM, armazenamento ou rede), compatível com RFC 5545.
 */

import { paraTimestampUTC, resolverDia, somarDias } from "./motor.js";

const ROTULOS_EXCECAO_FOLGA = Object.freeze({
  folga_banco_horas: "Folga de banco de horas",
  folga_feriado: "Folga de feriado",
  folga_extra: "Folga extra",
});

function escaparTextoICS(texto) {
  return String(texto)
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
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

/**
 * Gera um texto RFC 5545 (.ics) contendo as folgas do período informado
 * com alarme nativo na véspera às 19:00 (-PT5H em relação às 00:00 do dia da folga).
 */
export function gerarCalendarioICS({
  grupo,
  feriados = {},
  excecoesGrupo = {},
  dataInicioISO,
  dias = 30,
  agora = new Date(),
}) {
  if (!grupo || !grupo.id || !grupo.nome) {
    throw new Error("Grupo inválido para exportação da agenda.");
  }
  paraTimestampUTC(dataInicioISO);
  if (!Number.isInteger(dias) || dias < 1 || dias > 366) {
    throw new Error("Período inválido para exportação da agenda (use entre 1 e 366 dias).");
  }

  const dataFimISO = somarDias(dataInicioISO, dias - 1);
  const dtstamp = formatarCarimboUTC(agora);
  const linhas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Escala FC//Folgas//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escaparTextoICS(`Folgas - Grupo ${grupo.nome}`)}`,
  ];

  let totalFolgas = 0;

  for (let i = 0; i < dias; i += 1) {
    const dataISO = somarDias(dataInicioISO, i);
    const info = resolverDia(dataISO, grupo, feriados, excecoesGrupo);
    if (info.situacao !== "folga") {
      continue;
    }

    totalFolgas += 1;
    const diaSeguinteISO = somarDias(dataISO, 1);
    const dataBR = isoParaBR(dataISO);

    let titulo = `Folga - Grupo ${grupo.nome}`;
    let descricao = `Hoje (${dataBR}) é seu dia de folga! Aproveite para descansar.`;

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

    const textoLembrete = `Amanhã (${dataBR}) é sua folga! Já pode deixar tudo preparado para descansar bem e aproveitar o seu dia.`;

    linhas.push(
      "BEGIN:VEVENT",
      `UID:escala-fc-${grupo.id}-${dataISO}@escala.eltonmarques.com`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${isoParaCompacto(dataISO)}`,
      `DTEND;VALUE=DATE:${isoParaCompacto(diaSeguinteISO)}`,
      `SUMMARY:${escaparTextoICS(titulo)}`,
      `DESCRIPTION:${escaparTextoICS(descricao)}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT5H",
      `DESCRIPTION:${escaparTextoICS(textoLembrete)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }

  linhas.push("END:VCALENDAR");

  return {
    conteudo: `${linhas.join("\r\n")}\r\n`,
    totalFolgas,
    dataInicio: dataInicioISO,
    dataFim: dataFimISO,
  };
}
