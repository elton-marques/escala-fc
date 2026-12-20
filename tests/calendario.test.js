import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { resolverDia } from "../public/js/motor.js";
import {
  construirGradeAnual,
  construirGradeMensal,
  descreverVisualDia,
  encontrarProximaFolgaEmComum,
  formatarDataBR,
  formatarDataExtenso,
  formatarTextoFolgasMes,
  formatarTextoResumoPeriodo,
} from "../public/js/views/calendario.js";
import { agruparExcecoesPorPeriodo, listarExcecoesOrdenadas } from "../public/js/views/excecoes.js";
import { descreverCicloGrupo } from "../public/js/views/config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raizProjeto = path.resolve(__dirname, "..");

const gruposConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "grupos.json"), "utf8"),
);
const feriadosConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "feriados.json"), "utf8"),
);
const grupoD4 = gruposConfig.grupos[0];

test("grade mensal inicia na segunda-feira e alinha corretamente meses diferentes", () => {
  // Dezembro/2026 começa na terça-feira (diaSemana 2) -> 1 célula vazia antes do dia 1
  const dez2026 = construirGradeMensal(2026, 12, grupoD4, feriadosConfig, {}, "2026-12-16");
  assert.equal(dez2026.titulo, "Dezembro de 2026");
  assert.equal(dez2026.celulas[0], null);
  assert.equal(dez2026.celulas[1].dia, 1);
  assert.equal(dez2026.celulas.filter(Boolean).length, 31);
  assert.equal(dez2026.feriadosDoMes.length, 1);
  assert.equal(dez2026.feriadosDoMes[0].data, "2026-12-25");

  // Janeiro/2027 começa na sexta-feira (diaSemana 5) -> 4 células vazias antes do dia 1
  const jan2027 = construirGradeMensal(2027, 1, grupoD4, feriadosConfig, {}, "2026-12-16");
  assert.equal(jan2027.celulas.slice(0, 4).every((c) => c === null), true);
  assert.equal(jan2027.celulas[4].dia, 1);
  assert.equal(jan2027.celulas.filter(Boolean).length, 31);

  // Fevereiro/2028 (bissexto) tem 29 dias
  const fev2028 = construirGradeMensal(2028, 2, grupoD4, feriadosConfig, {}, "2026-12-16");
  assert.equal(fev2028.celulas.filter(Boolean).length, 29);
});

test("marcadores visuais seguem legenda acessível da seção 7.2", () => {
  // Folga + Hoje (16/12/2026)
  const folgaHoje = descreverVisualDia(
    resolverDia("2026-12-16", grupoD4, feriadosConfig, {}),
    "2026-12-16",
  );
  assert.equal(folgaHoje.ehHoje, true);
  assert.equal(folgaHoje.classeSituacao, "situacao-folga");
  assert.ok(folgaHoje.marcadores.some((m) => m.codigo === "F"));
  assert.match(folgaHoje.ariaLabel, /Hoje/);

  // Antes da vigência (13/12/2026)
  const semEscala = descreverVisualDia(
    resolverDia("2026-12-13", grupoD4, feriadosConfig, {}),
    "2026-12-16",
  );
  assert.equal(semEscala.classeSituacao, "situacao-sem_escala");
  assert.equal(semEscala.marcadores.length, 0);

  // Domingo trabalhado (03/01/2027)
  const domTrab = descreverVisualDia(
    resolverDia("2027-01-03", grupoD4, feriadosConfig, {}),
    "2026-12-16",
  );
  assert.equal(domTrab.classeSituacao, "situacao-domingo-trabalhado");
  assert.ok(domTrab.marcadores.some((m) => m.codigo === "D"));

  // Feriado trabalhado previsto (21/04/2027) -> badge T com estilo tracejado (previsto), sem asterisco
  const tiradentes = descreverVisualDia(
    resolverDia("2027-04-21", grupoD4, feriadosConfig, {}),
    "2026-12-16",
  );
  assert.equal(tiradentes.comFeriado, true);
  assert.equal(tiradentes.comBordaFeriado, true);
  assert.ok(tiradentes.marcadores.some((m) => m.codigo === "T" && m.classe === "cal-badge-t-previsto"));
  assert.match(tiradentes.ariaLabel, /Feriado trabalhado \(previsto\)/);

  // Feriado trabalhado previsto em dia de folga (07/09/2027) -> mantém F e marcador informativo, sem T
  const independencia = descreverVisualDia(
    resolverDia("2027-09-07", grupoD4, feriadosConfig, {}),
    "2026-12-16",
  );
  assert.equal(independencia.classeSituacao, "situacao-folga");
  assert.equal(independencia.comFeriado, true);
  assert.equal(independencia.comBordaFeriado, false);
  assert.ok(independencia.marcadores.some((m) => m.codigo === "F"));
  assert.ok(independencia.marcadores.some((m) => m.codigo === "Fer" && m.classe.includes("previsto")));
  assert.equal(independencia.marcadores.some((m) => m.codigo.startsWith("T")), false);

  // Feriado previsto de loja fechada (25/12/2027) -> mantém trabalho (não fica verde), apenas marcador
  const natalPrevisto = descreverVisualDia(
    resolverDia("2027-12-25", grupoD4, feriadosConfig, {}),
    "2026-12-16",
  );
  assert.equal(natalPrevisto.classeSituacao, "situacao-trabalho");
  assert.equal(natalPrevisto.situacaoTexto, "Trabalha");
  assert.equal(natalPrevisto.comFeriado, true);
  assert.equal(natalPrevisto.marcadores.some((m) => m.codigo === "F"), false);
  assert.ok(natalPrevisto.marcadores.some((m) => m.codigo === "Fer" && m.classe.includes("previsto")));
});

test("domingo trabalhado + feriado trabalhado simultâneos exibem D e T sem ocultar um ao outro", () => {
  // 03/01/2027 é domingo trabalhado para D4; simulamos um feriado trabalhado confirmado nessa data
  const feriadosSimulados = {
    "2027-01-03": { nome: "Feriado teste", status: "trabalhado", previsto: false },
  };
  const info = resolverDia("2027-01-03", grupoD4, feriadosSimulados, {});
  const visual = descreverVisualDia(info, "2026-12-16");

  assert.equal(visual.classeSituacao, "situacao-domingo-trabalhado");
  assert.equal(visual.comBordaFeriado, true);
  assert.ok(visual.marcadores.some((m) => m.codigo === "D"), "Deve mostrar marcador D");
  assert.ok(visual.marcadores.some((m) => m.codigo === "T"), "Deve mostrar marcador T");
});

test("exceção pessoal adiciona indicador próprio sem perder acessibilidade", () => {
  const excecoes = {
    "2026-12-14": { tipo: "folga_extra", obs: "Troca combinada", trocaId: null },
  };
  const info = resolverDia("2026-12-14", grupoD4, feriadosConfig, excecoes);
  const visual = descreverVisualDia(info, "2026-12-16");

  assert.equal(visual.comExcecao, true);
  assert.equal(visual.classeSituacao, "situacao-folga");
  assert.match(visual.ariaLabel, /Exceção pessoal: Folga extra/);
});

test("visão anual monta os 12 meses com totais consistentes", () => {
  const anual2027 = construirGradeAnual(2027, grupoD4, feriadosConfig, {}, "2026-12-16");
  assert.equal(anual2027.ano, 2027);
  assert.equal(anual2027.meses.length, 12);
  assert.equal(anual2027.meses[0].nome, "Janeiro");
  assert.equal(anual2027.meses[11].nome, "Dezembro");

  // Em janeiro/2027, 03/01 e 10/01 são domingos trabalhados (17/01 e 24/01 são folgas; 31/01 é semana 3 -> trabalho)
  // Portanto janeiro/2027 tem 3 domingos trabalhados
  assert.equal(anual2027.meses[0].totalDomingosTrabalhados, 3);
});

test("formatação de datas em português do Brasil", () => {
  assert.equal(formatarDataBR("2026-12-25"), "25/12/2026");
  assert.equal(formatarDataExtenso("2026-12-25"), "sexta-feira, 25 de dezembro de 2026");
});

test("resumo mensal e comparação de folga em comum entre grupos", () => {
  const grupoD1 = gruposConfig.grupos.find((g) => g.id === "d1");
  // Em dez/2026, D4 e D1 começam em 14/12 -> mês parcial, e ambos folgam no Natal (25/12, loja fechada)
  const dez2026 = construirGradeMensal(2026, 12, grupoD4, feriadosConfig, {}, "2026-12-16", null, grupoD1);
  assert.equal(dez2026.resumo.totalFolgas, 7);
  assert.equal(dez2026.resumo.totalDomingosTrabalhados, 0);
  assert.ok(dez2026.resumo.totalSemEscala > 0);
  assert.ok(dez2026.resumo.diasFolgaEmComum.some((d) => d.data === "2026-12-25"));
  assert.match(
    formatarTextoResumoPeriodo(dez2026.resumo, grupoD1.nome),
    /7 folgas · 0 domingos trabalhados \(parcial\) · \d+ em comum/,
  );

  // Sem escala (ex.: D2 em fev/2027)
  const grupoD2 = gruposConfig.grupos.find((g) => g.id === "d2");
  const fev2027 = construirGradeMensal(2027, 2, grupoD2, feriadosConfig, {}, "2026-12-16");
  assert.equal(formatarTextoResumoPeriodo(fev2027.resumo), "Sem escala cadastrada");

  // D4 e D1 têm ciclos deslocados (só coincidem no Natal 2026 de loja fechada)
  const anualD1 = construirGradeAnual(2027, grupoD4, feriadosConfig, {}, "2026-12-16", grupoD1);
  assert.ok(anualD1.resumo.totalFolgas > 90);
  assert.equal(anualD1.resumo.totalFolgasEmComum, 0);

  // D4 e S (folga fixa sáb/dom) coincidem em vários domingos ao longo de 2027
  const grupoS = gruposConfig.grupos.find((g) => g.id === "s");
  const anualS = construirGradeAnual(2027, grupoD4, feriadosConfig, {}, "2026-12-16", grupoS);
  assert.ok(anualS.resumo.totalFolgasEmComum >= 20);
});

test("helpers de próxima folga em comum, texto de folgas, ciclo e agrupamento de exceções", () => {
  const grupoS = gruposConfig.grupos.find((g) => g.id === "s");
  const proxComum = encontrarProximaFolgaEmComum("2026-12-14", grupoD4, grupoS, feriadosConfig, {});
  assert.ok(proxComum);
  assert.equal(proxComum.data, "2026-12-20");
  assert.equal(proxComum.diasAte, 6);

  const dez2026 = construirGradeMensal(2026, 12, grupoD4, feriadosConfig, {}, "2026-12-16");
  const textoFolgas = formatarTextoFolgasMes(dez2026, grupoD4);
  assert.match(textoFolgas, /^Folgas de Dezembro de 2026 \(Grupo D4\) \(parcial\): .* e 31\.$/);

  const cicloD4 = descreverCicloGrupo(grupoD4);
  assert.equal(cicloD4.totalSemanas, 4);
  assert.equal(cicloD4.ehFixa, false);
  assert.equal(cicloD4.semanas[0].folgasTexto, "Qua, Dom");

  const cicloS = descreverCicloGrupo(grupoS);
  assert.equal(cicloS.ehFixa, true);
  assert.equal(cicloS.semanas[0].folgasTexto, "Sáb, Dom");

  const ordenadas = listarExcecoesOrdenadas({
    "2027-02-01": { tipo: "ferias", obs: "Férias anuais", trocaId: null },
    "2027-02-02": { tipo: "ferias", obs: "Férias anuais", trocaId: null },
    "2027-02-03": { tipo: "ferias", obs: "Férias anuais", trocaId: null },
    "2027-02-05": { tipo: "folga_extra", obs: "", trocaId: null },
  });
  const agrupadas = agruparExcecoesPorPeriodo(ordenadas);
  assert.equal(agrupadas.length, 2);
  assert.equal(agrupadas[0].dataInicio, "2027-02-01");
  assert.equal(agrupadas[0].dataFim, "2027-02-03");
  assert.equal(agrupadas[0].datas.length, 3);
  assert.equal(agrupadas[1].datas.length, 1);
});
