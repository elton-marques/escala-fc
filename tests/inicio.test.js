import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { construirDadosInicio } from "../public/js/views/inicio.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raizProjeto = path.resolve(__dirname, "..");

const gruposConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "grupos.json"), "utf8"),
);
const feriadosConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "feriados.json"), "utf8"),
);
const grupoD4 = gruposConfig.grupos[0];

test("Início em dia de trabalho exibe horário, semana do ciclo, próxima folga e próximos 7 dias", () => {
  const dados = construirDadosInicio("2026-12-14", grupoD4, feriadosConfig, {});

  assert.equal(dados.hoje.situacaoTexto, "Trabalha");
  assert.equal(dados.hoje.dataAmigavel, "Segunda-feira, 14 de dezembro");
  assert.equal(dados.hoje.semanaTexto, "Semana 1 de 4");
  assert.equal(dados.hoje.horarioTexto, "07:45 às 17:39");
  assert.equal(dados.hoje.intervaloTexto, "Intervalo: 11:30 às 13:00");

  assert.equal(dados.proximaFolga?.info.data, "2026-12-16");
  assert.equal(dados.proximaFolga?.diasRestantes, 2);
  assert.equal(dados.proximaFolga?.diasConsecutivos, 1);
  assert.equal(dados.proximaFolga?.textoRelativo, "Em 2 dias");
  assert.equal(dados.proximaFolga?.textoAmigavel, "Quarta-feira, 16 de dezembro");
  assert.equal(dados.proximaFolga?.textoSequencia, null);

  assert.equal(dados.proximos7.length, 7);
  assert.equal(dados.proximos7[0].ehHoje, true);
  assert.equal(dados.proximos7[0].situacaoTexto, "Trabalha");
  assert.equal(dados.proximos7[0].info.data, "2026-12-14");
  assert.equal(dados.proximos7[6].info.data, "2026-12-20");

  assert.equal(dados.resumoMes.nomeMes, "Dezembro de 2026");
  assert.equal(dados.resumoMes.totalFolgas, 7);
  assert.equal(dados.resumoMes.totalDomingosTrabalhados, 0);
  assert.equal(dados.resumoMes.notaParcial, "Desde 14/12 (início da escala)");
});

test("Início em dia de folga não mostra horário e identifica próxima folga posterior", () => {
  const dados = construirDadosInicio("2026-12-16", grupoD4, feriadosConfig, {});

  assert.equal(dados.hoje.situacaoTexto, "Folga");
  assert.equal(dados.hoje.horarioTexto, null);
  assert.equal(dados.proximaFolga?.info.data, "2026-12-20");
  assert.equal(dados.proximaFolga?.diasConsecutivos, 2);
  assert.equal(dados.proximaFolga?.textoSequencia, "2 dias seguidos");
});

test("Início exibe feriado quando cair hoje ou nos próximos 7 dias", () => {
  // Em 21/12/2026, o Natal (25/12/2026) está dentro dos próximos 7 dias
  const dadosAntesNatal = construirDadosInicio("2026-12-21", grupoD4, feriadosConfig, {});
  const itemNatal = dadosAntesNatal.proximos7.find((item) => item.info.data === "2026-12-25");
  assert.ok(itemNatal);
  assert.match(itemNatal.feriadoTexto, /Natal/);
  assert.equal(itemNatal.info.situacao, "folga");

  // No próprio dia 25/12/2026, aparece em hoje.feriadoTexto
  const dadosNatal = construirDadosInicio("2026-12-25", grupoD4, feriadosConfig, {});
  assert.equal(dadosNatal.hoje.situacaoTexto, "Folga");
  assert.match(dadosNatal.hoje.feriadoTexto, /Natal/);
});

test("Início antes da vigência sem próxima folga calculável mostra mensagem neutra", () => {
  const dados = construirDadosInicio("2025-01-01", grupoD4, feriadosConfig, {});
  assert.equal(dados.hoje.info.situacao, "sem_escala");
  assert.equal(dados.hoje.semanaTexto, null);
  assert.equal(dados.proximaFolga, null);
  assert.ok(dados.mensagemSemProximaFolga);
  assert.equal(dados.resumoMes.totalFolgas, 0);
  assert.equal(dados.resumoMes.totalDomingosTrabalhados, 0);
});

test("Início considera exceções nas métricas mensais e na próxima folga", () => {
  const excecoes = {
    "2026-12-16": { tipo: "ferias", obs: "", trocaId: null },
    "2026-12-20": { tipo: "trabalho_extra", obs: "Cobertura", trocaId: null },
  };
  const dados = construirDadosInicio("2026-12-15", grupoD4, feriadosConfig, excecoes);

  // 16/12 é férias (não conta como folga), 20/12 é trabalho_extra -> próxima folga é 21/12
  assert.equal(dados.proximaFolga?.info.data, "2026-12-21");
  // Dez/2026: 7 folgas originais - 2 (16/12 férias e 20/12 trabalho_extra) = 5 folgas; 1 domingo trabalhado
  assert.equal(dados.resumoMes.totalFolgas, 5);
  assert.equal(dados.resumoMes.totalDomingosTrabalhados, 1);
});

test("Início identifica mês parcial no fim do mês para grupos com vigenteAte", () => {
  const grupoD2 = gruposConfig.grupos.find((g) => g.id === "d2");
  const dados = construirDadosInicio("2027-01-01", grupoD2, feriadosConfig, {});

  assert.equal(dados.resumoMes.parcial, true);
  assert.equal(dados.resumoMes.primeiroDiaComEscala, 1);
  assert.equal(dados.resumoMes.ultimoDiaComEscala, 3);
  assert.equal(dados.resumoMes.notaParcial, "Até 03/01 (escala confirmada)");
});
