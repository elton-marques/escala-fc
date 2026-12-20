/**
 * Utilitários compartilhados de interface, formatação de datas e rótulos da Escala FC.
 */

export const REGEX_DATA_ISO_SIMPLES = /^\d{4}-\d{2}-\d{2}$/;

export const NOMES_MESES = Object.freeze([
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
]);

export const NOMES_MESES_CURTOS = Object.freeze([
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
]);

export const NOMES_DIAS_SEMANA_CURTOS = Object.freeze([
  "Seg",
  "Ter",
  "Qua",
  "Qui",
  "Sex",
  "Sáb",
  "Dom",
]);

export const NOMES_DIAS_SEMANA = Object.freeze([
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
  "domingo",
]);

export const ROTULOS_SITUACAO = Object.freeze({
  trabalho: "Trabalha",
  folga: "Folga",
  ferias: "Férias",
  afastamento: "Afastamento",
  sem_escala: "Sem escala cadastrada",
});

export const ROTULOS_EXCECAO = Object.freeze({
  folga_banco_horas: "Folga de banco de horas",
  folga_feriado: "Folga de feriado",
  folga_extra: "Folga extra",
  trabalho_extra: "Trabalho extra",
  ferias: "Férias",
  afastamento: "Afastamento",
});

export function criarEl(tag, opcoes = {}, filhos = []) {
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

export function capitalizarPrimeira(texto) {
  if (!texto) return "";
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Dia da semana ISO (1=segunda .. 7=domingo) sem depender de import circular com motor.js.
 */
function diaSemanaISO(dataISO) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
  return d === 0 ? 7 : d;
}

/**
 * Formata AAAA-MM-DD para DD/MM/AAAA.
 */
export function formatarDataBR(dataISO) {
  const [ano, mes, dia] = dataISO.split("-");
  return `${dia}/${mes}/${ano}`;
}

/**
 * Formata AAAA-MM-DD por extenso em português (ex.: "sexta-feira, 25 de dezembro de 2026").
 */
export function formatarDataExtenso(dataISO) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const diaSemana = NOMES_DIAS_SEMANA[diaSemanaISO(dataISO) - 1];
  return `${diaSemana}, ${dia} de ${NOMES_MESES[mes - 1].toLowerCase()} de ${ano}`;
}

/**
 * Formata data de forma natural em português (sem "De" maiúsculo e omitindo o ano quando igual à referência).
 */
export function formatarDataAmigavel(dataISO, anoReferencia = null) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const diaSemana = capitalizarPrimeira(NOMES_DIAS_SEMANA[diaSemanaISO(dataISO) - 1]);
  const mesNome = NOMES_MESES[mes - 1].toLowerCase();
  if (anoReferencia !== null && ano === anoReferencia) {
    return `${diaSemana}, ${dia} de ${mesNome}`;
  }
  return `${diaSemana}, ${dia} de ${mesNome} de ${ano}`;
}

/**
 * Compartilha conteúdo via Web Share API ou copia para a área de transferência como fallback.
 */
export async function compartilharOuCopiar({ title, text, url }) {
  const dadosShare = {};
  if (title) dadosShare.title = title;
  if (text) dadosShare.text = text;
  if (url) dadosShare.url = url;

  const textoFallback = [text, url].filter(Boolean).join("\n");

  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share(dadosShare);
      return { ok: true, metodo: "share", cancelado: false };
    }
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(textoFallback);
      return { ok: true, metodo: "clipboard", cancelado: false };
    }
    return { ok: false, metodo: "indisponivel", cancelado: false, texto: textoFallback };
  } catch (erro) {
    if (erro && erro.name === "AbortError") {
      return { ok: false, metodo: "share", cancelado: true };
    }
    return { ok: false, metodo: "erro", cancelado: false, texto: textoFallback };
  }
}
