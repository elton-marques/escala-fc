import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { gerarCalendarioICS } from "../public/js/ics.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raizProjeto = path.resolve(__dirname, "..");

const gruposConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "grupos.json"), "utf8"),
);
const feriadosConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "feriados.json"), "utf8"),
);
const grupoD4 = gruposConfig.grupos.find((g) => g.id === "d4");

test("gerarCalendarioICS gera arquivo RFC 5545 válido com lembrete na véspera às 19:00", () => {
  const res = gerarCalendarioICS({
    grupo: grupoD4,
    feriados: feriadosConfig,
    excecoesGrupo: {},
    dataInicioISO: "2026-12-14",
    dias: 30,
    agora: new Date("2026-12-14T12:00:00Z"),
  });

  assert.ok(res.totalFolgas >= 8, "30 dias devem conter ao menos 8 folgas");
  assert.match(res.conteudo, /^BEGIN:VCALENDAR\r\n/);
  assert.match(res.conteudo, /\r\nEND:VCALENDAR\r\n$/);
  assert.match(res.conteudo, /UID:escala-fc-d4-2026-12-16@escala\.eltonmarques\.com\r\n/);
  assert.match(res.conteudo, /DTSTART;VALUE=DATE:20261216\r\n/);
  assert.match(res.conteudo, /DTEND;VALUE=DATE:20261217\r\n/);
  assert.match(res.conteudo, /TRIGGER:-PT5H\r\n/);
  assert.match(res.conteudo, /Amanhã \(16\/12\/2026\) é sua folga!/);
  // Feriado confirmado de loja fechada (Natal 25/12) entra como folga com nome do feriado
  assert.match(res.conteudo, /SUMMARY:Folga \(Natal\) - Grupo D4\r\n/);
});

test("gerarCalendarioICS respeita exceções pessoais e período de 90 dias", () => {
  const excecoes = {
    "2026-12-15": { tipo: "folga_banco_horas", obs: "BH aprovado", trocaId: null },
    "2026-12-16": { tipo: "trabalho_extra", obs: "Cobertura", trocaId: null },
  };
  const res = gerarCalendarioICS({
    grupo: grupoD4,
    feriados: feriadosConfig,
    excecoesGrupo: excecoes,
    dataInicioISO: "2026-12-14",
    dias: 90,
  });

  assert.match(res.conteudo, /SUMMARY:Folga de banco de horas - Grupo D4\r\n/);
  assert.equal(res.conteudo.includes("UID:escala-fc-d4-2026-12-16@"), false);
  assert.ok(res.totalFolgas >= 24, "90 dias devem conter ao menos 24 folgas");
});

test("gerarCalendarioICS respeita limite vigenteAte e retorna 0 folgas sem escala", () => {
  const grupoD2 = gruposConfig.grupos.find((g) => g.id === "d2");
  const res = gerarCalendarioICS({
    grupo: grupoD2,
    feriados: feriadosConfig,
    excecoesGrupo: {},
    dataInicioISO: "2027-01-04",
    dias: 30,
  });
  assert.equal(res.totalFolgas, 0);
  assert.equal(res.conteudo.includes("BEGIN:VEVENT"), false);
});
