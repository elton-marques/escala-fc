import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  paraTimestampUTC,
  validarDataISO,
  somarDias,
  diferencaDias,
  obterDiaSemanaISO,
  obterDataLocalHoje,
  validarGruposConfig,
  validarFeriadosConfig,
  selecionarEscalaVigente,
  calcularEscala,
  resolverDia,
  encontrarProximaFolga,
  calcularProximosDias,
  calcularResumoMensal,
} from "../public/js/motor.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raizProjeto = path.resolve(__dirname, "..");

const gruposConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "grupos.json"), "utf8"),
);
const feriadosConfig = JSON.parse(
  await readFile(path.join(raizProjeto, "public", "data", "feriados.json"), "utf8"),
);
const grupoD4 = gruposConfig.grupos.find((g) => g.id === "d4");

test("arquivos reais grupos.json e feriados.json passam na validação", () => {
  assert.equal(validarGruposConfig(gruposConfig), true);
  assert.equal(validarFeriadosConfig(feriadosConfig), true);
  assert.ok(grupoD4, "Grupo D4 deve existir em grupos.json");
  assert.equal(gruposConfig.grupos.length, 30, "Deve conter os 30 grupos cadastrados");
  assert.equal(gruposConfig.gruposEmBreve.length, 0);
  assert.equal(Object.keys(feriadosConfig).length, 18, "1 feriado de 2026 + 17 de 2027");
});

test("validarGruposConfig rejeita duplicidade entre grupos ativos e gruposEmBreve", () => {
  const duplicado = structuredClone(gruposConfig);
  duplicado.gruposEmBreve.push({ id: "d4", nome: "D4", categoria: "Masculino" });
  assert.throws(() => validarGruposConfig(duplicado));
});

test("datas de referência D4 (seção 13)", () => {
  const casos = [
    {
      data: "2026-12-13",
      situacao: "sem_escala",
      semanaCiclo: null,
      domingoTrabalhado: false,
    },
    {
      data: "2026-12-14",
      situacao: "trabalho",
      semanaCiclo: 1,
      domingoTrabalhado: false,
    },
    {
      data: "2026-12-16",
      situacao: "folga",
      semanaCiclo: 1,
      domingoTrabalhado: false,
    },
    {
      data: "2026-12-20",
      situacao: "folga",
      semanaCiclo: 1,
      ehDomingo: true,
      domingoTrabalhado: false,
    },
    {
      data: "2027-01-03",
      situacao: "trabalho",
      semanaCiclo: 3,
      ehDomingo: true,
      domingoTrabalhado: true,
    },
    {
      data: "2027-01-10",
      situacao: "trabalho",
      semanaCiclo: 4,
      ehDomingo: true,
      domingoTrabalhado: true,
    },
    {
      data: "2027-01-11",
      situacao: "trabalho",
      semanaCiclo: 1,
      domingoTrabalhado: false,
    },
    {
      data: "2027-01-13",
      situacao: "folga",
      semanaCiclo: 1,
      domingoTrabalhado: false,
    },
    {
      data: "2027-12-31",
      situacao: "trabalho",
      domingoTrabalhado: false,
    },
    {
      data: "2028-02-29",
      situacao: "folga",
      domingoTrabalhado: false,
    },
  ];

  for (const caso of casos) {
    const res = resolverDia(caso.data, grupoD4, feriadosConfig);
    assert.equal(res.situacao, caso.situacao, `situacao incorreta em ${caso.data}`);
    if (caso.semanaCiclo !== undefined) {
      assert.equal(res.semanaCiclo, caso.semanaCiclo, `semanaCiclo incorreta em ${caso.data}`);
    }
    if (caso.ehDomingo !== undefined) {
      assert.equal(res.ehDomingo, caso.ehDomingo, `ehDomingo incorreto em ${caso.data}`);
    }
    assert.equal(
      res.domingoTrabalhado,
      caso.domingoTrabalhado,
      `domingoTrabalhado incorreto em ${caso.data}`,
    );
  }
});

test("testes de feriados D4 (seção 13)", () => {
  // 25/12/2026: feriado confirmado de loja fechada -> vira folga mesmo com escala-base trabalho
  const natal2026 = resolverDia("2026-12-25", grupoD4, feriadosConfig);
  assert.equal(natal2026.situacaoBase, "trabalho");
  assert.equal(natal2026.situacao, "folga");
  assert.equal(natal2026.origem, "feriado_loja_fechada");
  assert.equal(natal2026.feriado?.nome, "Natal");
  assert.equal(natal2026.feriadoLojaFechadaConfirmado, true);
  assert.equal(natal2026.horario, null);

  // 21/04/2027: feriado trabalhado previsto, escala-base trabalho -> "Feriado trabalhado (previsto)"
  const tiradentes2027 = resolverDia("2027-04-21", grupoD4, feriadosConfig);
  assert.equal(tiradentes2027.situacaoBase, "trabalho");
  assert.equal(tiradentes2027.situacao, "trabalho");
  assert.equal(tiradentes2027.feriadoTrabalhado, true);
  assert.equal(tiradentes2027.feriadoTrabalhadoPrevisto, true);
  assert.equal(tiradentes2027.rotuloFeriado, "Feriado trabalhado (previsto)");

  // 07/09/2027: feriado trabalhado previsto, escala-base folga -> mantém folga com marcador
  const independencia2027 = resolverDia("2027-09-07", grupoD4, feriadosConfig);
  assert.equal(independencia2027.situacaoBase, "folga");
  assert.equal(independencia2027.situacao, "folga");
  assert.equal(independencia2027.feriadoTrabalhado, false);
  assert.equal(independencia2027.feriado?.nome, "Independência");
  assert.equal(independencia2027.rotuloFeriado, "Feriado (previsto)");

  // 25/12/2027: loja fechada prevista, escala-base trabalho -> mantém trabalho enquanto previsto = true
  const natal2027 = resolverDia("2027-12-25", grupoD4, feriadosConfig);
  assert.equal(natal2027.situacaoBase, "trabalho");
  assert.equal(natal2027.situacao, "trabalho");
  assert.equal(natal2027.origem, "escala");
  assert.equal(natal2027.feriadoLojaFechadaPrevisto, true);
  assert.equal(natal2027.feriadoLojaFechadaConfirmado, false);
  assert.equal(natal2027.feriado?.nome, "Natal");
});

test("ciclo completo D4 tem 20 dias de trabalho, 8 folgas e 2 domingos trabalhados", () => {
  let trabalho = 0;
  let folgas = 0;
  let domingosTrabalhados = 0;

  for (let i = 0; i < 28; i += 1) {
    const data = somarDias("2026-12-14", i);
    const res = resolverDia(data, grupoD4, {});
    if (res.situacao === "trabalho") trabalho += 1;
    if (res.situacao === "folga") folgas += 1;
    if (res.domingoTrabalhado) domingosTrabalhados += 1;
  }

  assert.equal(trabalho, 20);
  assert.equal(folgas, 8);
  assert.equal(domingosTrabalhados, 2);
});

test("maior sequência de trabalho D4 é de 6 dias, inclusive atravessando a virada do ciclo", () => {
  let sequenciaAtual = 0;
  let maiorSequencia = 0;
  let inicioMaior = null;
  let fimMaior = null;
  let inicioAtual = null;

  // Avalia 3 ciclos completos (84 dias) sem feriados/exceções
  for (let i = 0; i < 84; i += 1) {
    const data = somarDias("2026-12-14", i);
    const res = resolverDia(data, grupoD4, {});
    if (res.situacao === "trabalho") {
      if (sequenciaAtual === 0) inicioAtual = data;
      sequenciaAtual += 1;
      if (sequenciaAtual > maiorSequencia) {
        maiorSequencia = sequenciaAtual;
        inicioMaior = inicioAtual;
        fimMaior = data;
      }
    } else {
      sequenciaAtual = 0;
    }
  }

  assert.equal(maiorSequencia, 6);
  // 07/01 (qui, sem 4) até 12/01 (ter, sem 1 do 2º ciclo) atravessa a virada do ciclo em 11/01
  assert.equal(inicioMaior, "2027-01-07");
  assert.equal(fimMaior, "2027-01-12");
});

test("cálculo continua correto em anos bissextos", () => {
  assert.equal(diferencaDias("2028-03-01", "2028-02-28"), 2);
  assert.equal(validarDataISO("2028-02-29"), true);
  assert.equal(validarDataISO("2027-02-29"), false);

  const dia28 = resolverDia("2028-02-28", grupoD4, {});
  const dia29 = resolverDia("2028-02-29", grupoD4, {});
  const dia01 = resolverDia("2028-03-01", grupoD4, {});

  assert.equal(dia28.diaSemana, 1); // segunda
  assert.equal(dia29.diaSemana, 2); // terça (folga em D4 semanas 3 e 4)
  assert.equal(dia01.diaSemana, 3); // quarta
  assert.equal(dia29.situacao, "folga");

  // Verifica que exatamente 28 dias depois o estado do ciclo se repete
  const mesmoDiaCicloDepois = resolverDia(somarDias("2028-02-29", 28), grupoD4, {});
  assert.equal(mesmoDiaCicloDepois.semanaCiclo, dia29.semanaCiclo);
  assert.equal(mesmoDiaCicloDepois.diaSemana, dia29.diaSemana);
  assert.equal(mesmoDiaCicloDepois.situacao, dia29.situacao);
});

test("datas inválidas são rejeitadas", () => {
  const invalidas = [
    "2027-02-30",
    "2027-02-29",
    "2026-13-01",
    "2026-00-10",
    "2026-12-00",
    "2026-1-1",
    "14/12/2026",
    "0999-12-31",
    "",
    "2026-12-14T00:00:00Z",
    null,
    undefined,
    20261214,
  ];

  for (const data of invalidas) {
    assert.throws(() => paraTimestampUTC(data), `Deveria rejeitar: ${String(data)}`);
    assert.equal(validarDataISO(data), false);
  }
});

test("datas antes da primeira vigência retornam sem_escala e não são alteradas por feriado", () => {
  const antes = resolverDia("2026-12-13", grupoD4, {
    "2026-12-13": { nome: "Feriado teste", status: "loja_fechada", previsto: false },
  });
  assert.equal(antes.situacao, "sem_escala");
  assert.equal(antes.situacaoBase, "sem_escala");
  assert.equal(antes.origem, "sem_escala");
  assert.equal(antes.semanaCiclo, null);
  assert.equal(antes.horario, null);

  // Mas exceção pessoal numa data sem escala vigente prevalece
  const comExcecao = resolverDia("2026-12-13", grupoD4, {}, {
    "2026-12-13": { tipo: "folga_extra", obs: "Registro manual", trocaId: null },
  });
  assert.equal(comExcecao.situacao, "folga");
  assert.equal(comExcecao.origem, "excecao");
});

test("nova versão de escala não altera histórico anterior à sua vigenteDesde", () => {
  const grupoMultiVersao = {
    id: "d4",
    nome: "D4",
    escalas: [
      {
        vigenteDesde: "2026-12-14",
        ancora: "2026-12-14",
        semanas: [
          [3, 7],
          [1, 7],
          [2, 4],
          [2, 3],
        ],
        entrada: "07:45",
        saida: "17:39",
        intervalo: ["11:30", "13:00"],
      },
      {
        vigenteDesde: "2027-02-01",
        ancora: "2026-12-14", // preserva fase do ciclo anterior
        semanas: [
          [1, 6],
          [2, 7],
          [3, 7],
          [4, 5],
        ],
        entrada: "08:00",
        saida: "18:00",
        intervalo: ["12:00", "13:30"],
      },
    ],
  };

  assert.equal(validarGruposConfig({ versaoSchema: 1, grupos: [grupoMultiVersao] }), true);

  // Antes de 2027-02-01 usa a versão 1
  const antes = resolverDia("2027-01-31", grupoMultiVersao, {});
  const originalAntes = resolverDia("2027-01-31", grupoD4, {});
  assert.equal(antes.situacao, originalAntes.situacao);
  assert.equal(antes.escalaVigente.vigenteDesde, "2026-12-14");

  // A partir de 2027-02-01 usa a versão 2
  const depois = resolverDia("2027-02-01", grupoMultiVersao, {});
  assert.equal(depois.escalaVigente.vigenteDesde, "2027-02-01");
  // 2027-02-01 é diff 49 dias de 2026-12-14 => 49 % 28 = 21 => semana 4 (índice 3), segunda (1)
  assert.equal(depois.semanaCiclo, 4);
  assert.equal(depois.situacao, "trabalho");
  assert.equal(depois.horario.entrada, "08:00");
});

test("feriado previsto nunca altera escala-base; confirmado loja_fechada altera para folga", () => {
  const feriadosTeste = {
    "2026-12-14": { nome: "Feriado loja fechada previsto", status: "loja_fechada", previsto: true },
    "2026-12-15": { nome: "Feriado loja fechada confirmado", status: "loja_fechada", previsto: false },
    "2026-12-16": { nome: "Feriado trabalhado confirmado em folga", status: "trabalhado", previsto: false },
    "2026-12-17": { nome: "Feriado trabalhado confirmado em trabalho", status: "trabalhado", previsto: false },
  };

  const d14 = resolverDia("2026-12-14", grupoD4, feriadosTeste);
  assert.equal(d14.situacaoBase, "trabalho");
  assert.equal(d14.situacao, "trabalho");

  const d15 = resolverDia("2026-12-15", grupoD4, feriadosTeste);
  assert.equal(d15.situacaoBase, "trabalho");
  assert.equal(d15.situacao, "folga");
  assert.equal(d15.origem, "feriado_loja_fechada");

  const d16 = resolverDia("2026-12-16", grupoD4, feriadosTeste);
  assert.equal(d16.situacaoBase, "folga");
  assert.equal(d16.situacao, "folga");
  assert.equal(d16.feriadoTrabalhado, false);
  assert.equal(d16.feriado?.nome, "Feriado trabalhado confirmado em folga");

  const d17 = resolverDia("2026-12-17", grupoD4, feriadosTeste);
  assert.equal(d17.situacaoBase, "trabalho");
  assert.equal(d17.situacao, "trabalho");
  assert.equal(d17.feriadoTrabalhado, true);
  assert.equal(d17.rotuloFeriado, "Feriado trabalhado");
});

test("exceções pessoais prevalecem sobre escala-base e feriado confirmado", () => {
  const excecoes = {
    "2026-12-25": { tipo: "trabalho_extra", obs: "Plantão inventário", trocaId: null },
    "2026-12-14": { tipo: "folga_extra", obs: "Compensação", trocaId: null },
    "2026-12-15": { tipo: "ferias", obs: "", trocaId: null },
    "2026-12-16": { tipo: "afastamento", obs: "Atestado", trocaId: null },
  };

  const natalComTrabalho = resolverDia("2026-12-25", grupoD4, feriadosConfig, excecoes);
  assert.equal(natalComTrabalho.situacao, "trabalho");
  assert.equal(natalComTrabalho.origem, "excecao");
  assert.equal(natalComTrabalho.conflitoExcecaoLojaFechada, true);
  assert.equal(natalComTrabalho.horario?.entrada, "07:45");

  assert.equal(resolverDia("2026-12-14", grupoD4, feriadosConfig, excecoes).situacao, "folga");
  assert.equal(resolverDia("2026-12-15", grupoD4, feriadosConfig, excecoes).situacao, "ferias");
  assert.equal(resolverDia("2026-12-16", grupoD4, feriadosConfig, excecoes).situacao, "afastamento");
});

test("indicadores: próxima folga, próximos 7 dias e resumo mensal", () => {
  // Férias e afastamento não contam como próxima folga
  const excecoes = {
    "2026-12-16": { tipo: "ferias", obs: "", trocaId: null },
    "2026-12-20": { tipo: "afastamento", obs: "", trocaId: null },
  };
  const proxima = encontrarProximaFolga("2026-12-14", grupoD4, feriadosConfig, excecoes);
  assert.equal(proxima?.data, "2026-12-21");

  // Muito antes da vigência -> retorna null sem inventar data
  const muitoAntes = encontrarProximaFolga("2025-01-01", grupoD4, feriadosConfig, {});
  assert.equal(muitoAntes, null);

  // Próximos 7 dias inclui hoje + 6 dias
  const proximos7 = calcularProximosDias("2026-12-14", 7, grupoD4, feriadosConfig, {});
  assert.equal(proximos7.length, 7);
  assert.equal(proximos7[0].data, "2026-12-14");
  assert.equal(proximos7[6].data, "2026-12-20");

  // Resumo mensal de dezembro/2026 para D4:
  // 01..13 = 13 dias sem_escala
  // 14..31 = 18 dias vigentes:
  // Folgas base: 16, 20, 21, 27, 29, 31 (6) + Natal 25/12 confirmado loja_fechada (1) = 7 folgas
  // Domingos vigentes em dez/2026: 20 e 27 (ambos folga) -> 0 domingos trabalhados
  const resumoDez = calcularResumoMensal(2026, 12, grupoD4, feriadosConfig, {});
  assert.equal(resumoDez.totalSemEscala, 13);
  assert.equal(resumoDez.totalFolgas, 7);
  assert.equal(resumoDez.totalDomingosTrabalhados, 0);

  // Domingo com trabalho_extra conta como domingo trabalhado; férias não conta como folga
  const resumoDezComExcecoes = calcularResumoMensal(2026, 12, grupoD4, feriadosConfig, {
    "2026-12-20": { tipo: "trabalho_extra", obs: "", trocaId: null },
    "2026-12-21": { tipo: "ferias", obs: "", trocaId: null },
  });
  assert.equal(resumoDezComExcecoes.totalDomingosTrabalhados, 1);
  assert.equal(resumoDezComExcecoes.totalFolgas, 5);
  assert.equal(resumoDezComExcecoes.totalFerias, 1);
});

test("validações de grupos.json e feriados.json rejeitam entradas inválidas", () => {
  assert.throws(() => validarGruposConfig({ versaoSchema: 2, grupos: [] }));
  assert.throws(() => validarGruposConfig({ versaoSchema: 1, grupos: [] }));

  const clonarD4 = () => structuredClone(gruposConfig);

  // Âncora não é segunda-feira (2026-12-15 é terça)
  const ancoraTerca = clonarD4();
  ancoraTerca.grupos[0].escalas[0].ancora = "2026-12-15";
  ancoraTerca.grupos[0].escalas[0].vigenteDesde = "2026-12-15";
  assert.throws(() => validarGruposConfig(ancoraTerca));

  // Âncora posterior a vigenteDesde
  const ancoraFutura = clonarD4();
  ancoraFutura.grupos[0].escalas[0].ancora = "2026-12-21";
  assert.throws(() => validarGruposConfig(ancoraFutura));

  // Dia duplicado na semana
  const diaDuplicado = clonarD4();
  diaDuplicado.grupos[0].escalas[0].semanas[0] = [3, 3];
  assert.throws(() => validarGruposConfig(diaDuplicado));

  // Horário incoerente (intervalo fora da jornada)
  const horarioRuim = clonarD4();
  horarioRuim.grupos[0].escalas[0].intervalo = ["18:00", "19:00"];
  assert.throws(() => validarGruposConfig(horarioRuim));

  // Feriado sem campo booleano previsto
  assert.throws(() =>
    validarFeriadosConfig({
      "2026-12-25": { nome: "Natal", status: "loja_fechada" },
    }),
  );

  // Feriado com status inválido
  assert.throws(() =>
    validarFeriadosConfig({
      "2026-12-25": { nome: "Natal", status: "opcional", previsto: false },
    }),
  );
});

test("obterDataLocalHoje usa componentes locais da data e escala é igual sob TZ=America/Recife e TZ=UTC", () => {
  const dataSimulada = new Date(2026, 11, 14, 23, 30, 0); // 14/12/2026 23:30 local
  assert.equal(obterDataLocalHoje(dataSimulada), "2026-12-14");

  const scriptInline = `
    import { readFileSync } from "node:fs";
    import { resolverDia } from "./public/js/motor.js";
    const grupos = JSON.parse(readFileSync("./public/data/grupos.json", "utf8"));
    const feriados = JSON.parse(readFileSync("./public/data/feriados.json", "utf8"));
    const d4 = grupos.grupos[0];
    const datas = [
      "2026-12-13", "2026-12-14", "2026-12-16", "2026-12-20",
      "2026-12-25", "2027-01-03", "2027-01-10", "2027-01-11",
      "2027-04-21", "2027-09-07", "2027-12-25", "2027-12-31", "2028-02-29"
    ];
    console.log(JSON.stringify(datas.map((d) => {
      const r = resolverDia(d, d4, feriados);
      return [d, r.situacao, r.semanaCiclo, r.domingoTrabalhado, r.rotuloFeriado];
    })));
  `;

  const saidaRecife = execFileSync(process.execPath, ["--input-type=module", "-e", scriptInline], {
    cwd: raizProjeto,
    env: { ...process.env, TZ: "America/Recife" },
    encoding: "utf8",
  }).trim();

  const saidaUTC = execFileSync(process.execPath, ["--input-type=module", "-e", scriptInline], {
    cwd: raizProjeto,
    env: { ...process.env, TZ: "UTC" },
    encoding: "utf8",
  }).trim();

  assert.equal(saidaRecife, saidaUTC);
});

test("funções auxiliares de ciclo e dia da semana", () => {
  assert.equal(obterDiaSemanaISO("2026-12-14"), 1);
  assert.equal(obterDiaSemanaISO("2026-12-20"), 7);
  assert.equal(selecionarEscalaVigente("2026-12-13", grupoD4), null);
  assert.ok(selecionarEscalaVigente("2026-12-14", grupoD4));
  const calc = calcularEscala("2026-12-16", grupoD4.escalas[0]);
  assert.deepEqual(calc, { folga: true, semana: 1, diaSemana: 3 });
});

test("ciclos completos dos grupos D1 e HP1 atendem às folgas definidas a partir de 14/12/2026", () => {
  const grupoD1 = gruposConfig.grupos.find((g) => g.id === "d1");
  const grupoHP1 = gruposConfig.grupos.find((g) => g.id === "hp1");
  assert.ok(grupoD1, "Grupo D1 deve estar cadastrado");
  assert.ok(grupoHP1, "Grupo HP1 deve estar cadastrado");

  // D1: Sem1 Seg/Ter (14,15/12), Sem2 Ter/Qua (22,23/12), Sem3 Qua/Dom (30/12, 03/01), Sem4 Seg/Dom (04/01, 10/01)
  const folgasD1 = [
    "2026-12-14",
    "2026-12-15",
    "2026-12-22",
    "2026-12-23",
    "2026-12-30",
    "2027-01-03",
    "2027-01-04",
    "2027-01-10",
  ];
  for (const data of folgasD1) {
    assert.equal(resolverDia(data, grupoD1, {}).situacao, "folga", `D1 deveria folgar em ${data}`);
  }
  assert.equal(resolverDia("2026-12-20", grupoD1, {}).domingoTrabalhado, true);
  assert.equal(resolverDia("2026-12-27", grupoD1, {}).domingoTrabalhado, true);

  // HP1: Sem1 Seg/Sáb (14,19/12), Sem2 Qui/Dom (24,27/12), Sem3 Seg/Sáb (28/12, 02/01), Sem4 Qui/Dom (07/01, 10/01)
  const folgasHP1 = [
    "2026-12-14",
    "2026-12-19",
    "2026-12-24",
    "2026-12-27",
    "2026-12-28",
    "2027-01-02",
    "2027-01-07",
    "2027-01-10",
  ];
  for (const data of folgasHP1) {
    assert.equal(resolverDia(data, grupoHP1, {}).situacao, "folga", `HP1 deveria folgar em ${data}`);
  }
  assert.equal(resolverDia("2026-12-20", grupoHP1, {}).domingoTrabalhado, true);
  assert.equal(resolverDia("2027-01-03", grupoHP1, {}).domingoTrabalhado, true);
});

test("ciclos fixos (S, N7), 3 semanas (X, Y, Z), 6 semanas (N1-N6) e grupos parciais (vigenteAte)", () => {
  const porId = (id) => gruposConfig.grupos.find((g) => g.id === id);

  // S: folga fixa Sáb/Dom
  assert.equal(resolverDia("2026-12-19", porId("s"), {}).situacao, "folga");
  assert.equal(resolverDia("2026-12-20", porId("s"), {}).situacao, "folga");
  assert.equal(resolverDia("2027-02-01", porId("s"), {}).situacao, "trabalho");

  // N7: folga fixa Seg/Dom
  assert.equal(resolverDia("2026-12-14", porId("n7"), {}).situacao, "folga");
  assert.equal(resolverDia("2026-12-20", porId("n7"), {}).situacao, "folga");
  assert.equal(resolverDia("2026-12-19", porId("n7"), {}).situacao, "trabalho");

  // X: ciclo de 3 semanas (Sem 1 Ter/Sex, Sem 2 Qua/Dom, Sem 3 Seg/Qui -> Sem 4 repete Ter/Sex em 05/01/2027)
  assert.equal(resolverDia("2026-12-15", porId("x"), {}).situacao, "folga");
  assert.equal(resolverDia("2026-12-27", porId("x"), {}).situacao, "folga");
  assert.equal(resolverDia("2026-12-31", porId("x"), {}).situacao, "folga");
  assert.equal(resolverDia("2027-01-05", porId("x"), {}).situacao, "folga");

  // N5: ciclo de 6 semanas (Sem 1 Sex/Dom, Sem 2 Sáb/Dom, Sem 3 Seg/Dom, Sem 4 Ter/Dom)
  assert.equal(resolverDia("2026-12-18", porId("n5"), {}).situacao, "folga");
  assert.equal(resolverDia("2026-12-26", porId("n5"), {}).situacao, "folga");
  assert.equal(resolverDia("2026-12-28", porId("n5"), {}).situacao, "folga");
  assert.equal(resolverDia("2027-01-05", porId("n5"), {}).situacao, "folga");

  // Grupos parciais (vigenteAte: 2027-01-03) -> funcionam até 03/01/2027 e retornam sem_escala em 04/01/2027
  for (const idParcial of ["d2", "d3", "hp2", "i1", "q1", "qe1", "w1"]) {
    const g = porId(idParcial);
    assert.notEqual(resolverDia("2027-01-03", g, {}).situacao, "sem_escala", `${idParcial} ativo em 03/01`);
    assert.equal(resolverDia("2027-01-04", g, {}).situacao, "sem_escala", `${idParcial} sem_escala em 04/01`);
  }
});
